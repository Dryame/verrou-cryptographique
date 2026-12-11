import {
  calculerEmpreinteEtSas,
  creerCarteContact,
  creerCodeRecuperation,
  genererIdentite,
  type ProfilLocal
} from './cryptoService';
import {
  importRestoredIdentityV2,
  rotateIdentityRecordV2,
  type UnlockedIdentityResult
} from './identityStore';
import {
  deriveBackupKeysFromMnemonic,
  generateRecoveryKit,
  readNonSecretBackupProfileMeta,
  storeNonSecretBackupProfileMeta,
  wipeBackupSubkeys,
  type BackupSubkeys,
  type GeneratedRecoveryKit
} from './recoveryKit';
import { enregistrerIdentite, revoquerIdentite } from './recoveryRegistry';
import { getActiveSubkeys, type SousClesSession } from './sessionMemory';
import { getSodium } from './sodium';
import {
  assertValidFingerprint,
  decryptRawWithKey,
  encryptRawWithKey,
  openVaultV2Db
} from './vaultDatabaseV2';
import {
  exportVaultSnapshotWithoutBlobs,
  migrateVaultOnIdentityRotation,
  readDecryptedVaultChunk,
  restoreVaultFromSnapshot,
  unwrapFileKeyForBackup,
  type VaultBackupSnapshot,
  type VaultEntry
} from './vaultStore';
import {
  loadWorkspaceSettings,
  saveWorkspaceSettings,
  type WorkspaceUserSettings
} from '../data/settingsStore';

const VLKBACKUP_MAGIC = new Uint8Array([0x56, 0x4c, 0x4b, 0x42]); // "VLKB"
const VLKBACKUP_VERSION = 1;
const END_CHUNKS_SENTINEL = 0xffffffff;
const MAX_META_FRAME_BYTES = 32 * 1024 * 1024;
const MAX_CHUNK_FRAME_BYTES = 16 * 1024 * 1024;
const PROFILE_PHOTO_KEY_PREFIX = 'fasolock_profile_photo_';
const ANCHOR_PENDING_RESET_META_KEY = 'anchorPendingReset';

export interface VlkBackupHeader {
  format: 'VLKBACKUP-V1';
  backupId: string;
  empreinte: string;
  bkSignPubHex: string;
  seq: number;
  createdAt: string;
  chunkCount: number;
}

export interface SerializedIdentityPayload {
  prenom: string;
  empreinte: string;
  clePubChiffrementHex: string;
  clePriveeChiffrementHex: string;
  clePubSignatureHex: string;
  clePriveeSignatureHex: string;
  clePubRevoquationHex: string;
  clePriveeRevoquationSeedHex: string;
  cleRacineHex: string;
  settings: WorkspaceUserSettings;
  profilePhoto: string | null;
}

export interface FullBackupPlainBundle {
  version: 1;
  createdAt: string;
  seq: number;
  identity: SerializedIdentityPayload;
  snapshot: VaultBackupSnapshot;
}

export interface BackupProgressInfo {
  stage: string;
  percent: number;
}

export interface CreatedBackupFileResult {
  blob: Blob;
  fileName: string;
  header: VlkBackupHeader;
  bundleByteSize: number;
}

export interface RestoredBackupResult {
  unlocked: UnlockedIdentityResult;
  publicCard: string;
  settings: WorkspaceUserSettings;
  profilePhoto: string | null;
  backupHeader: VlkBackupHeader;
  restoredContactsCount: number;
  restoredMessagesCount: number;
  restoredFilesCount: number;
}

export interface IdentityRotationResult {
  unlocked: UnlockedIdentityResult;
  newKit: GeneratedRecoveryKit;
  newPublicCard: string;
  revocationStatus: 'revoked' | 'offline_pending';
  registrationStatus: 'registered' | 'offline_pending';
  migratedFilesCount: number;
  copiedBlocksCount: number;
  rotationNoticeText: string;
}

function uint32ToBe(value: number): Uint8Array {
  const buf = new Uint8Array(4);
  const view = new DataView(buf.buffer);
  view.setUint32(0, value >>> 0, false);
  return buf;
}

function readUint32Be(bytes: Uint8Array, offset: number): number {
  if (offset + 4 > bytes.byteLength) {
    throw new Error('Archive .vlkbackup tronquée ou corrompue.');
  }
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, false);
}

export function buildFullBackupBundleObject(options: {
  profil: ProfilLocal;
  cleRacine: Uint8Array;
  snapshot: VaultBackupSnapshot;
  settings: WorkspaceUserSettings;
  profilePhoto: string | null;
  seq: number;
  createdAt: string;
  sodium: Awaited<ReturnType<typeof getSodium>>;
}): FullBackupPlainBundle {
  const { profil, cleRacine, snapshot, settings, profilePhoto, seq, createdAt, sodium } = options;
  if (cleRacine.length !== 32) {
    throw new Error('Clé racine invalide lors de la création de la sauvegarde.');
  }
  return {
    version: 1,
    createdAt,
    seq,
    identity: {
      prenom: profil.prenom,
      empreinte: profil.empreinte.toLowerCase(),
      clePubChiffrementHex: sodium.to_hex(profil.clePubChiffrement),
      clePriveeChiffrementHex: sodium.to_hex(profil.clePriveeChiffrement),
      clePubSignatureHex: sodium.to_hex(profil.clePubSignature),
      clePriveeSignatureHex: sodium.to_hex(profil.clePriveeSignature),
      clePubRevoquationHex: sodium.to_hex(profil.clePubRevoquation),
      clePriveeRevoquationSeedHex: sodium.to_hex(profil.clePriveeRevoquationSeed),
      cleRacineHex: sodium.to_hex(cleRacine),
      settings,
      profilePhoto
    },
    snapshot
  };
}

export function hydrateRestoredIdentityFromPayload(
  identity: SerializedIdentityPayload,
  sodium: Awaited<ReturnType<typeof getSodium>>
): { profil: ProfilLocal; cleRacine: Uint8Array } {
  const clePubChiffrement = sodium.from_hex(identity.clePubChiffrementHex);
  const clePriveeChiffrement = sodium.from_hex(identity.clePriveeChiffrementHex);
  const clePubSignature = sodium.from_hex(identity.clePubSignatureHex);
  const clePriveeSignature = sodium.from_hex(identity.clePriveeSignatureHex);
  const clePubRevoquation = sodium.from_hex(identity.clePubRevoquationHex);
  const clePriveeRevoquationSeed = sodium.from_hex(identity.clePriveeRevoquationSeedHex);
  const cleRacine = sodium.from_hex(identity.cleRacineHex);

  const { empreinte, sasCode } = calculerEmpreinteEtSas(
    clePubChiffrement,
    clePubSignature,
    sodium
  );
  if (empreinte.toLowerCase() !== identity.empreinte.trim().toLowerCase()) {
    throw new Error('Empreinte incohérente dans l’identité sauvegardée.');
  }

  return {
    profil: {
      prenom: identity.prenom,
      clePubChiffrement,
      clePriveeChiffrement,
      clePubSignature,
      clePriveeSignature,
      clePubRevoquation,
      clePriveeRevoquationSeed,
      empreinte,
      sasCode
    },
    cleRacine
  };
}

export async function createVlkBackupBlob(options: {
  profil: ProfilLocal;
  mnemonic: string;
  subkeys?: SousClesSession;
  settings?: WorkspaceUserSettings;
  profilePhoto?: string | null;
  onProgress?: (progress: BackupProgressInfo) => void;
}): Promise<CreatedBackupFileResult> {
  const sodium = await getSodium();
  const activeSubkeys = options.subkeys ?? getActiveSubkeys();
  if (!activeSubkeys) {
    throw new Error('Session verrouillée : impossible de créer une sauvegarde.');
  }

  const backupSubkeys: BackupSubkeys = await deriveBackupKeysFromMnemonic(options.mnemonic);
  try {
    options.onProgress?.({ stage: 'Préparation de l’identité et du coffre…', percent: 10 });
    const existingMeta = await readNonSecretBackupProfileMeta(options.profil.empreinte);
    if (existingMeta && existingMeta.backupId !== backupSubkeys.backupId) {
      throw new Error(
        'La phrase de 24 mots saisie ne correspond pas au kit de récupération actif de ce compte.'
      );
    }

    const seq = (existingMeta?.lastBackupSeq ?? 0) + 1;
    const createdAt = new Date().toISOString();
    const snapshot = await exportVaultSnapshotWithoutBlobs(
      options.profil.empreinte,
      activeSubkeys.cleVault
    );

    const chunkFiles = snapshot.fichiers.filter(
      entry => entry.chunked && typeof entry.chunkCount === 'number' && entry.chunkCount > 0
    );
    const totalChunks = chunkFiles.reduce((acc, entry) => acc + (entry.chunkCount ?? 0), 0);

    const header: VlkBackupHeader = {
      format: 'VLKBACKUP-V1',
      backupId: backupSubkeys.backupId,
      empreinte: options.profil.empreinte.toLowerCase(),
      bkSignPubHex: backupSubkeys.bkSignPubHex,
      seq,
      createdAt,
      chunkCount: totalChunks
    };

    const settings = options.settings ?? loadWorkspaceSettings(options.profil.empreinte);
    let profilePhoto: string | null = options.profilePhoto ?? null;
    if (profilePhoto === null && typeof window !== 'undefined') {
      try {
        profilePhoto =
          window.localStorage.getItem(`${PROFILE_PHOTO_KEY_PREFIX}${options.profil.empreinte}`) ||
          null;
      } catch {
        profilePhoto = null;
      }
    }

    const bundle = buildFullBackupBundleObject({
      profil: options.profil,
      cleRacine: activeSubkeys.cleRacine,
      snapshot,
      settings,
      profilePhoto,
      seq,
      createdAt,
      sodium
    });

    const bundleJsonBytes = sodium.from_string(JSON.stringify(bundle));
    let encryptedMeta: { nonce: Uint8Array; ciphertext: Uint8Array };
    try {
      encryptedMeta = await encryptRawWithKey(
        backupSubkeys.vlkbkenc,
        `VERROU-BACKUP-META-V1|${header.backupId}|${header.empreinte}|${header.seq}`,
        bundleJsonBytes
      );
    } finally {
      sodium.memzero(bundleJsonBytes);
    }

    const headerBytes = sodium.from_string(JSON.stringify(header));
    const versionByte = new Uint8Array([VLKBACKUP_VERSION]);
    const headerLenBytes = uint32ToBe(headerBytes.byteLength);
    const metaPayload = new Uint8Array(
      encryptedMeta.nonce.byteLength + encryptedMeta.ciphertext.byteLength
    );
    metaPayload.set(encryptedMeta.nonce, 0);
    metaPayload.set(encryptedMeta.ciphertext, encryptedMeta.nonce.byteLength);
    const metaLenBytes = uint32ToBe(metaPayload.byteLength);

    const hasher = sodium.crypto_generichash_init(null, 64);
    const bodyParts: Uint8Array[] = [
      VLKBACKUP_MAGIC,
      versionByte,
      headerLenBytes,
      headerBytes,
      metaLenBytes,
      metaPayload
    ];
    for (const part of bodyParts) {
      sodium.crypto_generichash_update(hasher, part);
    }

    options.onProgress?.({ stage: 'Chiffrement des métadonnées et clés…', percent: 35 });

    let processedChunks = 0;
    for (const fileEntry of chunkFiles) {
      const cleFichier = await unwrapFileKeyForBackup(
        options.profil.empreinte,
        fileEntry,
        activeSubkeys.cleFiles
      );
      try {
        const chunkCount = fileEntry.chunkCount ?? 0;
        for (let i = 0; i < chunkCount; i += 1) {
          const plainChunk = await readDecryptedVaultChunk(
            options.profil.empreinte,
            fileEntry,
            i,
            cleFichier
          );
          try {
            const encryptedChunk = await encryptRawWithKey(
              backupSubkeys.vlkbkfil,
              `VERROU-BACKUP-CHUNK-V1|${header.backupId}|${fileEntry.id}|${i}|${header.seq}`,
              plainChunk
            );
            const idBytes = sodium.from_string(fileEntry.id);
            const frame = new Uint8Array(
              2 +
                idBytes.byteLength +
                4 +
                encryptedChunk.nonce.byteLength +
                encryptedChunk.ciphertext.byteLength
            );
            const frameView = new DataView(frame.buffer);
            frameView.setUint16(0, idBytes.byteLength, false);
            frame.set(idBytes, 2);
            frameView.setUint32(2 + idBytes.byteLength, i, false);
            frame.set(encryptedChunk.nonce, 6 + idBytes.byteLength);
            frame.set(
              encryptedChunk.ciphertext,
              6 + idBytes.byteLength + encryptedChunk.nonce.byteLength
            );

            const frameLenBytes = uint32ToBe(frame.byteLength);
            bodyParts.push(frameLenBytes, frame);
            sodium.crypto_generichash_update(hasher, frameLenBytes);
            sodium.crypto_generichash_update(hasher, frame);
          } finally {
            sodium.memzero(plainChunk);
          }
          processedChunks += 1;
          if (totalChunks > 0) {
            const pct = Math.min(92, 35 + Math.round((processedChunks / totalChunks) * 57));
            options.onProgress?.({
              stage: `Chiffrement des blocs fichiers (${processedChunks}/${totalChunks})…`,
              percent: pct
            });
          }
        }
      } finally {
        sodium.memzero(cleFichier);
      }
    }

    const sentinelBytes = uint32ToBe(END_CHUNKS_SENTINEL);
    bodyParts.push(sentinelBytes);
    sodium.crypto_generichash_update(hasher, sentinelBytes);

    const bodyDigest = sodium.crypto_generichash_final(hasher, 64);
    const sigPrefix = sodium.from_string('VERROU-BACKUP-FILE-V1\n');
    const signInput = new Uint8Array(sigPrefix.byteLength + bodyDigest.byteLength);
    signInput.set(sigPrefix, 0);
    signInput.set(bodyDigest, sigPrefix.byteLength);
    const footerSig = sodium.crypto_sign_detached(signInput, backupSubkeys.bkSignPrivKey);
    sodium.memzero(bodyDigest);

    const blobParts: BlobPart[] = [
      ...bodyParts.map(part => new Uint8Array(part)),
      new Uint8Array(footerSig)
    ];
    const blob = new Blob(blobParts, { type: 'application/octet-stream' });

    await storeNonSecretBackupProfileMeta(options.profil.empreinte, {
      backupId: backupSubkeys.backupId,
      bkSignPubHex: backupSubkeys.bkSignPubHex,
      kitConfirmedAt: existingMeta?.kitConfirmedAt ?? createdAt,
      lastBackupSeq: seq,
      lastBackupAt: createdAt,
      ...(existingMeta?.lastRemoteBackupAt
        ? { lastRemoteBackupAt: existingMeta.lastRemoteBackupAt }
        : {})
    });

    options.onProgress?.({ stage: 'Sauvegarde .vlkbackup prête.', percent: 100 });
    const safeName = options.profil.prenom
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'identite';
    return {
      blob,
      fileName: `fasolock-sauvegarde-${safeName}-${createdAt.slice(0, 10)}.vlkbackup`,
      header,
      bundleByteSize: blob.size
    };
  } finally {
    wipeBackupSubkeys(backupSubkeys, sodium);
  }
}

export async function parseAndVerifyVlkBackupBytes(
  fileBytes: Uint8Array,
  rawMnemonic: string
): Promise<{
  header: VlkBackupHeader;
  bundle: FullBackupPlainBundle;
  decryptedChunks: Map<string, Uint8Array>;
  backupSubkeys: BackupSubkeys;
}> {
  const sodium = await getSodium();
  const backupSubkeys = await deriveBackupKeysFromMnemonic(rawMnemonic);

  try {
    if (fileBytes.byteLength < 4 + 1 + 4 + 4 + 4 + 64) {
      throw new Error('Fichier .vlkbackup trop court ou corrompu.');
    }

    for (let i = 0; i < 4; i += 1) {
      if (fileBytes[i] !== VLKBACKUP_MAGIC[i]) {
        throw new Error('Format invalide : en-tête VLKB manquant.');
      }
    }
    if (fileBytes[4] !== VLKBACKUP_VERSION) {
      throw new Error(`Version d’archive .vlkbackup non prise en charge (${fileBytes[4]}).`);
    }

    const bodyLen = fileBytes.byteLength - 64;
    const body = fileBytes.subarray(0, bodyLen);
    const footerSig = fileBytes.subarray(bodyLen);

    // Vérifier d'abord le header pour s'assurer que le backup correspond à la phrase 24 mots
    let cursor = 5;
    const headerLen = readUint32Be(body, cursor);
    cursor += 4;
    if (headerLen <= 0 || headerLen > 64 * 1024 || cursor + headerLen > bodyLen) {
      throw new Error('En-tête .vlkbackup invalide ou tronqué.');
    }
    const headerJson = sodium.to_string(body.subarray(cursor, cursor + headerLen));
    cursor += headerLen;

    let header: VlkBackupHeader;
    try {
      header = JSON.parse(headerJson) as VlkBackupHeader;
    } catch {
      throw new Error('Métadonnées d’en-tête .vlkbackup illisibles.');
    }

    if (
      header.format !== 'VLKBACKUP-V1' ||
      header.backupId?.toLowerCase() !== backupSubkeys.backupId ||
      header.bkSignPubHex?.toLowerCase() !== backupSubkeys.bkSignPubHex
    ) {
      throw new Error(
        'Cette archive .vlkbackup ne correspond pas à la phrase de 24 mots fournie.'
      );
    }

    // Contrôle obligatoire de la signature Ed25519 sur l'intégralité du corps AVANT tout déchiffrement
    const bodyDigest = sodium.crypto_generichash(64, body, null);
    const sigPrefix = sodium.from_string('VERROU-BACKUP-FILE-V1\n');
    const signInput = new Uint8Array(sigPrefix.byteLength + bodyDigest.byteLength);
    signInput.set(sigPrefix, 0);
    signInput.set(bodyDigest, sigPrefix.byteLength);
    sodium.memzero(bodyDigest);

    const sigValid = sodium.crypto_sign_verify_detached(
      footerSig,
      signInput,
      backupSubkeys.bkSignPubKey
    );
    if (!sigValid) {
      throw new Error(
        'ALERTE INTÉGRITÉ : la signature Ed25519 de l’archive .vlkbackup est invalide ou le fichier a été modifié.'
      );
    }

    // Déchiffrement des métadonnées et de l'identité complète
    const metaLen = readUint32Be(body, cursor);
    cursor += 4;
    const nonceBytes = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
    if (
      metaLen <= nonceBytes ||
      metaLen > MAX_META_FRAME_BYTES ||
      cursor + metaLen > bodyLen
    ) {
      throw new Error('Bloc métadonnées chiffré invalide dans .vlkbackup.');
    }

    const metaSlice = body.subarray(cursor, cursor + metaLen);
    cursor += metaLen;
    const metaNonce = metaSlice.subarray(0, nonceBytes);
    const metaCiphertext = metaSlice.subarray(nonceBytes);

    const plainMetaBytes = await decryptRawWithKey(
      backupSubkeys.vlkbkenc,
      `VERROU-BACKUP-META-V1|${header.backupId}|${header.empreinte}|${header.seq}`,
      metaNonce,
      metaCiphertext,
      'archive de sauvegarde .vlkbackup'
    );

    let bundle: FullBackupPlainBundle;
    try {
      bundle = JSON.parse(sodium.to_string(plainMetaBytes)) as FullBackupPlainBundle;
    } finally {
      sodium.memzero(plainMetaBytes);
    }

    const decryptedChunks = new Map<string, Uint8Array>();
    while (cursor + 4 <= bodyLen) {
      const frameLen = readUint32Be(body, cursor);
      cursor += 4;
      if (frameLen === END_CHUNKS_SENTINEL) {
        break;
      }
      if (frameLen <= 6 + nonceBytes || frameLen > MAX_CHUNK_FRAME_BYTES || cursor + frameLen > bodyLen) {
        throw new Error('Trame de bloc fichier corrompue dans .vlkbackup.');
      }
      const frame = body.subarray(cursor, cursor + frameLen);
      cursor += frameLen;
      const frameView = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
      const idLen = frameView.getUint16(0, false);
      if (idLen === 0 || 2 + idLen + 4 + nonceBytes >= frame.byteLength) {
        throw new Error('Identifiant de bloc corrompu dans .vlkbackup.');
      }
      const entryId = sodium.to_string(frame.subarray(2, 2 + idLen));
      const chunkIdx = frameView.getUint32(2 + idLen, false);
      const chunkNonce = frame.subarray(6 + idLen, 6 + idLen + nonceBytes);
      const chunkCipher = frame.subarray(6 + idLen + nonceBytes);

      const plainChunk = await decryptRawWithKey(
        backupSubkeys.vlkbkfil,
        `VERROU-BACKUP-CHUNK-V1|${header.backupId}|${entryId}|${chunkIdx}|${header.seq}`,
        chunkNonce,
        chunkCipher,
        `bloc fichier ${chunkIdx}`
      );
      decryptedChunks.set(`${entryId}:${chunkIdx}`, plainChunk);
    }

    if (cursor !== bodyLen) {
      throw new Error('Données excédentaires détectées en fin d’archive .vlkbackup.');
    }

    if (decryptedChunks.size !== header.chunkCount) {
      throw new Error(
        `Nombre de blocs restaurés incohérent (${decryptedChunks.size} attendus ${header.chunkCount}).`
      );
    }

    return { header, bundle, decryptedChunks, backupSubkeys };
  } catch (error) {
    wipeBackupSubkeys(backupSubkeys, sodium);
    throw error;
  }
}

export async function markAnchorPendingReset(identityFingerprint: string): Promise<void> {
  const valid = assertValidFingerprint(identityFingerprint);
  const db = await openVaultV2Db(valid);
  await db.put('meta', {
    key: ANCHOR_PENDING_RESET_META_KEY,
    value: true,
    updatedAt: new Date().toISOString()
  });
}

export async function consumeAnchorPendingReset(identityFingerprint: string): Promise<boolean> {
  const valid = assertValidFingerprint(identityFingerprint);
  const db = await openVaultV2Db(valid);
  const row = await db.get('meta', ANCHOR_PENDING_RESET_META_KEY);
  const pending = row?.value === true;
  if (pending) {
    await db.put('meta', {
      key: ANCHOR_PENDING_RESET_META_KEY,
      value: false,
      updatedAt: new Date().toISOString()
    });
  }
  return pending;
}

export async function commitRestoredBackupBundle(options: {
  header: VlkBackupHeader;
  bundle: FullBackupPlainBundle;
  readChunk: (entry: VaultEntry, chunkIndex: number) => Promise<Uint8Array>;
  newPassword: string;
  backupSubkeys: BackupSubkeys;
  allowOverwrite?: boolean;
  onProgress?: (progress: BackupProgressInfo) => void;
}): Promise<RestoredBackupResult> {
  const sodium = await getSodium();
  const { profil, cleRacine } = hydrateRestoredIdentityFromPayload(
    options.bundle.identity,
    sodium
  );

  options.onProgress?.({ stage: 'Chiffrement local de votre identité restaurée…', percent: 62 });
  const unlocked = await importRestoredIdentityV2({
    profil,
    cleRacine,
    newPassword: options.newPassword,
    allowOverwrite: options.allowOverwrite
  });
  sodium.memzero(cleRacine);

  options.onProgress?.({ stage: 'Restauration du coffre chiffré et des contacts…', percent: 78 });
  await restoreVaultFromSnapshot({
    identityFingerprint: unlocked.profil.empreinte,
    snapshot: options.bundle.snapshot,
    readChunk: options.readChunk,
    explicitVaultKey: unlocked.subkeys.cleVault,
    explicitFilesKey: unlocked.subkeys.cleFiles
  });

  saveWorkspaceSettings(unlocked.profil.empreinte, options.bundle.identity.settings);
  if (typeof window !== 'undefined') {
    try {
      if (options.bundle.identity.profilePhoto) {
        window.localStorage.setItem(
          `${PROFILE_PHOTO_KEY_PREFIX}${unlocked.profil.empreinte}`,
          options.bundle.identity.profilePhoto
        );
      } else {
        window.localStorage.removeItem(`${PROFILE_PHOTO_KEY_PREFIX}${unlocked.profil.empreinte}`);
      }
    } catch {
      // Ignore storage error
    }
  }

  await storeNonSecretBackupProfileMeta(unlocked.profil.empreinte, {
    backupId: options.backupSubkeys.backupId,
    bkSignPubHex: options.backupSubkeys.bkSignPubHex,
    kitConfirmedAt: options.header.createdAt || new Date().toISOString(),
    lastBackupSeq: options.header.seq,
    lastBackupAt: options.header.createdAt
  });
  await markAnchorPendingReset(unlocked.profil.empreinte);

  const publicCard = await creerCarteContact(unlocked.profil);
  options.onProgress?.({ stage: 'Restauration terminée.', percent: 100 });

  return {
    unlocked,
    publicCard,
    settings: loadWorkspaceSettings(unlocked.profil.empreinte),
    profilePhoto: options.bundle.identity.profilePhoto,
    backupHeader: options.header,
    restoredContactsCount: options.bundle.snapshot.contacts.length,
    restoredMessagesCount: options.bundle.snapshot.messages.length,
    restoredFilesCount: options.bundle.snapshot.fichiers.length
  };
}

export async function restoreFromVlkBackupFile(options: {
  fileBytes: Uint8Array;
  mnemonic: string;
  newPassword: string;
  allowOverwrite?: boolean;
  onProgress?: (progress: BackupProgressInfo) => void;
}): Promise<RestoredBackupResult> {
  options.onProgress?.({ stage: 'Vérification cryptographique de l’archive .vlkbackup…', percent: 25 });
  const sodium = await getSodium();
  const parsed = await parseAndVerifyVlkBackupBytes(options.fileBytes, options.mnemonic);
  try {
    return await commitRestoredBackupBundle({
      header: parsed.header,
      bundle: parsed.bundle,
      readChunk: async (entry, chunkIndex) => {
        const key = `${entry.id}:${chunkIndex}`;
        const bytes = parsed.decryptedChunks.get(key);
        if (!bytes) {
          throw new Error(`Bloc fichier manquant lors de la restauration (${key}).`);
        }
        return bytes;
      },
      newPassword: options.newPassword,
      backupSubkeys: parsed.backupSubkeys,
      allowOverwrite: options.allowOverwrite,
      onProgress: options.onProgress
    });
  } finally {
    for (const chunk of parsed.decryptedChunks.values()) {
      sodium.memzero(chunk);
    }
    parsed.decryptedChunks.clear();
    wipeBackupSubkeys(parsed.backupSubkeys, sodium);
  }
}

export async function buildSignedRotationNotice(options: {
  oldEmpreinte: string;
  newProfil: ProfilLocal;
  createdAt?: string;
}): Promise<{ noticeText: string; newPublicCard: string }> {
  const sodium = await getSodium();
  const createdAt = options.createdAt ?? new Date().toISOString();
  const newPublicCard = await creerCarteContact(options.newProfil);
  const statement = `VERROU-ROTATION-V1\n${options.oldEmpreinte.toLowerCase()}\n${options.newProfil.empreinte.toLowerCase()}\n${createdAt}`;
  const sig = sodium.crypto_sign_detached(
    sodium.from_string(statement),
    options.newProfil.clePriveeSignature
  );
  const noticeText = [
    `Avis de rotation d'identité FASOLOCK (${options.newProfil.prenom})`,
    `Ancienne empreinte révoquée : ${options.oldEmpreinte.toLowerCase()}`,
    `Nouvelle empreinte active : ${options.newProfil.empreinte.toLowerCase()}`,
    `Nouveau code SAS : ${options.newProfil.sasCode}`,
    `Preuve signée : ${sodium.to_hex(sig)}`,
    `Date : ${createdAt}`,
    `Nouvelle carte contact : ${newPublicCard}`
  ].join('\n');
  return { noticeText, newPublicCard };
}

/**
 * Rotation B-5 après perte ou vol d'appareil :
 * 1. Révoque l'ancienne identité dans le registre (ou note offline_pending)
 * 2. Génère une nouvelle identité cryptographique + nouvelle clé racine + nouveau kit 24 mots
 * 3. Migre le coffre V2 sans toucher ni re-chiffrer les blocs chiffrés (`blocs`)
 * 4. Enregistre la nouvelle identité dans le registre et prépare l'avis de rotation signé
 */
export async function rotateCompromisedIdentity(options: {
  oldProfil: ProfilLocal;
  oldSubkeys?: SousClesSession;
  newPassword: string;
  settings?: WorkspaceUserSettings;
  profilePhoto?: string | null;
}): Promise<IdentityRotationResult> {
  const sodium = await getSodium();
  const oldSubkeys = options.oldSubkeys ?? getActiveSubkeys();
  if (!oldSubkeys) {
    throw new Error('Session verrouillée : impossible d’exécuter la rotation d’identité.');
  }
  if (options.newPassword.normalize('NFC').length < 12) {
    throw new Error('La phrase secrète doit contenir au moins 12 caractères.');
  }

  const oldVaultKeyCopy = new Uint8Array(oldSubkeys.cleVault);
  const oldFilesKeyCopy = new Uint8Array(oldSubkeys.cleFiles);
  const oldEmpreinte = options.oldProfil.empreinte.toLowerCase();
  const oldRevocationCode = await creerCodeRecuperation(options.oldProfil);

  let revocationStatus: 'revoked' | 'offline_pending' = 'offline_pending';
  try {
    await revoquerIdentite(oldRevocationCode);
    revocationStatus = 'revoked';
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('déjà révoquée') || msg.includes('introuvable')) {
      revocationStatus = 'revoked';
    } else {
      revocationStatus = 'offline_pending';
    }
  }

  const newProfil = await genererIdentite(options.oldProfil.prenom);
  const newCleRacine = sodium.randombytes_buf(32);
  const newKit = await generateRecoveryKit();

  try {
    const unlocked = await rotateIdentityRecordV2({
      oldEmpreinte,
      newProfil,
      newCleRacine,
      password: options.newPassword
    });
    sodium.memzero(newCleRacine);

    const { migratedFilesCount, copiedBlocksCount } = await migrateVaultOnIdentityRotation({
      oldEmpreinte,
      newEmpreinte: unlocked.profil.empreinte,
      oldVaultKey: oldVaultKeyCopy,
      oldFilesKey: oldFilesKeyCopy,
      newVaultKey: unlocked.subkeys.cleVault,
      newFilesKey: unlocked.subkeys.cleFiles
    });

    const settingsToCopy = options.settings ?? loadWorkspaceSettings(oldEmpreinte);
    saveWorkspaceSettings(unlocked.profil.empreinte, settingsToCopy);

    if (typeof window !== 'undefined') {
      try {
        const photoToCopy =
          options.profilePhoto ??
          window.localStorage.getItem(`${PROFILE_PHOTO_KEY_PREFIX}${oldEmpreinte}`);
        if (photoToCopy) {
          window.localStorage.setItem(
            `${PROFILE_PHOTO_KEY_PREFIX}${unlocked.profil.empreinte}`,
            photoToCopy
          );
        }
        window.localStorage.removeItem(`${PROFILE_PHOTO_KEY_PREFIX}${oldEmpreinte}`);
      } catch {
        // Ignore storage error
      }
    }

    await storeNonSecretBackupProfileMeta(unlocked.profil.empreinte, {
      backupId: newKit.subkeys.backupId,
      bkSignPubHex: newKit.subkeys.bkSignPubHex,
      kitConfirmedAt: new Date().toISOString(),
      lastBackupSeq: 0
    });
    await markAnchorPendingReset(unlocked.profil.empreinte);

    let registrationStatus: 'registered' | 'offline_pending' = 'offline_pending';
    try {
      await enregistrerIdentite(unlocked.profil);
      registrationStatus = 'registered';
    } catch {
      registrationStatus = 'offline_pending';
    }

    const { noticeText, newPublicCard } = await buildSignedRotationNotice({
      oldEmpreinte,
      newProfil: unlocked.profil
    });

    return {
      unlocked,
      newKit,
      newPublicCard,
      revocationStatus,
      registrationStatus,
      migratedFilesCount,
      copiedBlocksCount,
      rotationNoticeText: noticeText
    };
  } finally {
    sodium.memzero(oldVaultKeyCopy);
    sodium.memzero(oldFilesKeyCopy);
  }
}
