import type { ProfilLocal } from './cryptoService';
import {
  buildFullBackupBundleObject,
  commitRestoredBackupBundle,
  consumeAnchorPendingReset,
  type BackupProgressInfo,
  type FullBackupPlainBundle,
  type RestoredBackupResult
} from './backupService';
import {
  deriveBackupKeysFromMnemonic,
  readNonSecretBackupProfileMeta,
  storeNonSecretBackupProfileMeta,
  wipeBackupSubkeys,
  type BackupSubkeys
} from './recoveryKit';
import {
  apiUrl,
  extractUnsignedErrorMessage,
  fetchWithTimeout,
  getPinnedRegistryPubKeyHex,
  isRegistryConfigured,
  parseAndVerifySignedResponse,
  type RegistryVerificationOptions
} from './recoveryRegistry';
import { getActiveManifKey, getActiveSubkeys, type SousClesSession } from './sessionMemory';
import { getSodium } from './sodium';
import {
  assertValidFingerprint,
  decryptRawWithKey,
  encryptRawWithKey,
  openVaultV2Db
} from './vaultDatabaseV2';
import {
  exportVaultSnapshotWithoutBlobs,
  readDecryptedVaultChunk,
  unwrapFileKeyForBackup,
  type VaultEntry
} from './vaultStore';
import {
  loadWorkspaceSettings,
  type WorkspaceUserSettings
} from '../data/settingsStore';

const MAX_REMOTE_BLOB_RAW_BYTES = 3.5 * 1024 * 1024;
const MAX_REMOTE_BLOB_RESPONSE_BYTES = 8 * 1024 * 1024;
const MAX_REMOTE_MANIFEST_RESPONSE_BYTES = 2 * 1024 * 1024;
const PROFILE_PHOTO_KEY_PREFIX = 'fasolock_profile_photo_';
const ANCHOR_LOCAL_META_KEY = 'manifestAnchorState';

interface RemoteManifestMetaSlice {
  blobId: string;
  sha256Hex: string;
  nonceHex: string;
  sizeBytes: number;
}

interface RemoteManifestChunkRef {
  entryId: string;
  chunkIndex: number;
  blobId: string;
  sha256Hex: string;
  nonceHex: string;
  sizeBytes: number;
}

export interface RemoteBackupManifestPayload {
  format: 'VERROU-REMOTE-BACKUP-V1';
  backupId: string;
  empreinte: string;
  bkSignPubHex: string;
  seq: number;
  createdAt: string;
  metaSlices: RemoteManifestMetaSlice[];
  chunks: RemoteManifestChunkRef[];
}

export interface RemoteBackupUploadResult {
  backupId: string;
  seq: number;
  totalBytes: number;
  quotaBytes: number;
  createdAt: string;
}

export interface LocalAnchorState {
  seq: number;
  stateHashHex: string;
  updatedAt: string;
}

export type AnchorSyncStatus =
  | 'ok'
  | 'rollback_detected'
  | 'offline'
  | 'uninitialized';

export interface AnchorSyncResult {
  status: AnchorSyncStatus;
  seq?: number;
  message?: string;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function putSignedBlob(options: {
  backupId: string;
  blobId: string;
  ciphertextBytes: Uint8Array;
  backupSubkeys: BackupSubkeys;
  pinnedPubKeyHex: string;
  registryOptions?: RegistryVerificationOptions;
}): Promise<string> {
  const sodium = await getSodium();
  const hashHex = await sha256Hex(options.ciphertextBytes);
  const nonce = sodium.to_hex(sodium.randombytes_buf(16));
  const ts = Math.floor(Date.now() / 1000);
  const sizeBytes = options.ciphertextBytes.byteLength;
  const msg = sodium.from_string(
    `VERROU-BACKUP-BLOB-PUT-V1\n${options.backupId}\n${options.blobId}\n${hashHex}\n${sizeBytes}\n${nonce}\n${ts}`
  );
  const signatureHex = sodium.to_hex(
    sodium.crypto_sign_detached(msg, options.backupSubkeys.bkSignPrivKey)
  );
  const ciphertextB64 = sodium.to_base64(
    options.ciphertextBytes,
    sodium.base64_variants.ORIGINAL
  );

  const path = `/api/v1/backups/${encodeURIComponent(options.backupId)}/blobs/${encodeURIComponent(options.blobId)}`;
  const response = await fetchWithTimeout(
    apiUrl(path, options.registryOptions?.apiBaseUrl),
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bk_sign_pub_hex: options.backupSubkeys.bkSignPubHex,
        sha256_hex: hashHex,
        size_bytes: sizeBytes,
        ciphertext_b64: ciphertextB64,
        nonce,
        ts,
        signature_hex: signatureHex
      })
    },
    'Impossible de téléverser le bloc de sauvegarde chiffré.',
    25_000
  );

  if (!response.ok) {
    throw new Error(
      await extractUnsignedErrorMessage(
        response,
        'Échec de téléversement d’un bloc de sauvegarde chiffré.'
      )
    );
  }

  await parseAndVerifySignedResponse(
    response,
    path,
    nonce,
    options.pinnedPubKeyHex
  );
  return hashHex;
}

async function getSignedBlob(options: {
  backupId: string;
  blobId: string;
  expectedSha256Hex: string;
  backupSubkeys: BackupSubkeys;
  pinnedPubKeyHex: string;
  registryOptions?: RegistryVerificationOptions;
}): Promise<Uint8Array> {
  const sodium = await getSodium();
  const nonce = sodium.to_hex(sodium.randombytes_buf(16));
  const ts = Math.floor(Date.now() / 1000);
  const msg = sodium.from_string(
    `VERROU-BACKUP-BLOB-GET-V1\n${options.backupId}\n${options.blobId}\n${nonce}\n${ts}`
  );
  const signatureHex = sodium.to_hex(
    sodium.crypto_sign_detached(msg, options.backupSubkeys.bkSignPrivKey)
  );

  const path = `/api/v1/backups/${encodeURIComponent(options.backupId)}/blobs/${encodeURIComponent(options.blobId)}`;
  const query = `?nonce=${nonce}&ts=${ts}&signature_hex=${signatureHex}`;
  const response = await fetchWithTimeout(
    apiUrl(`${path}${query}`, options.registryOptions?.apiBaseUrl),
    { method: 'GET' },
    'Impossible de récupérer le bloc de sauvegarde chiffré.',
    25_000
  );

  const rec = await parseAndVerifySignedResponse(
    response,
    path,
    nonce,
    options.pinnedPubKeyHex,
    MAX_REMOTE_BLOB_RESPONSE_BYTES
  );
  if (response.status === 404 || rec.statut === 'introuvable') {
    throw new Error(`Bloc distant introuvable (${options.blobId}).`);
  }
  if (!response.ok || typeof rec.ciphertext_b64 !== 'string') {
    throw new Error('Réponse invalide lors de la récupération du bloc distant.');
  }

  const cipherBytes = sodium.from_base64(
    rec.ciphertext_b64,
    sodium.base64_variants.ORIGINAL
  );
  const actualHash = await sha256Hex(cipherBytes);
  if (actualHash.toLowerCase() !== options.expectedSha256Hex.toLowerCase()) {
    throw new Error(
      `ALERTE INTÉGRITÉ : empreinte SHA-256 invalide pour le bloc ${options.blobId}.`
    );
  }
  return cipherBytes;
}

async function getRemoteBackupManifest(options: {
  backupSubkeys: BackupSubkeys;
  pinnedPubKeyHex: string;
  registryOptions?: RegistryVerificationOptions;
}): Promise<{ seq: number; manifest: RemoteBackupManifestPayload } | null> {
  const sodium = await getSodium();
  const nonce = sodium.to_hex(sodium.randombytes_buf(16));
  const ts = Math.floor(Date.now() / 1000);
  const msg = sodium.from_string(
    `VERROU-BACKUP-MANIFEST-GET-V1\n${options.backupSubkeys.backupId}\n${nonce}\n${ts}`
  );
  const signatureHex = sodium.to_hex(
    sodium.crypto_sign_detached(msg, options.backupSubkeys.bkSignPrivKey)
  );

  const path = `/api/v1/backups/${encodeURIComponent(options.backupSubkeys.backupId)}/manifest`;
  const response = await fetchWithTimeout(
    apiUrl(
      `${path}?nonce=${nonce}&ts=${ts}&signature_hex=${signatureHex}`,
      options.registryOptions?.apiBaseUrl
    ),
    { method: 'GET' },
    'Impossible de contacter le serveur de sauvegarde chiffrée.'
  );

  const rec = await parseAndVerifySignedResponse(
    response,
    path,
    nonce,
    options.pinnedPubKeyHex,
    MAX_REMOTE_MANIFEST_RESPONSE_BYTES
  );
  if (response.status === 404 || rec.statut === 'introuvable') {
    return null;
  }
  if (!response.ok || typeof rec.manifest_json !== 'string' || typeof rec.seq !== 'number') {
    throw new Error('Impossible de lire le manifeste de sauvegarde distant.');
  }

  if (
    typeof rec.bk_sign_pub_hex === 'string' &&
    rec.bk_sign_pub_hex.toLowerCase() !== options.backupSubkeys.bkSignPubHex
  ) {
    throw new Error('Clé publique du manifeste distant incohérente avec le kit 24 mots.');
  }

  const parsed = JSON.parse(rec.manifest_json) as RemoteBackupManifestPayload;
  if (
    parsed.format !== 'VERROU-REMOTE-BACKUP-V1' ||
    parsed.backupId.toLowerCase() !== options.backupSubkeys.backupId ||
    parsed.bkSignPubHex.toLowerCase() !== options.backupSubkeys.bkSignPubHex
  ) {
    throw new Error('Structure du manifeste de sauvegarde distant invalide.');
  }
  return { seq: rec.seq, manifest: parsed };
}

export async function uploadEncryptedBackupToServer(options: {
  profil: ProfilLocal;
  mnemonic: string;
  subkeys?: SousClesSession;
  settings?: WorkspaceUserSettings;
  profilePhoto?: string | null;
  registryOptions?: RegistryVerificationOptions;
  onProgress?: (progress: BackupProgressInfo) => void;
}): Promise<RemoteBackupUploadResult> {
  const pinnedPubKeyHex = getPinnedRegistryPubKeyHex(options.registryOptions?.registryPubKeyHex);
  const sodium = await getSodium();
  const activeSubkeys = options.subkeys ?? getActiveSubkeys();
  if (!activeSubkeys) {
    throw new Error('Session verrouillée : impossible d’envoyer la sauvegarde.');
  }

  const backupSubkeys = await deriveBackupKeysFromMnemonic(options.mnemonic);
  try {
    options.onProgress?.({ stage: 'Vérification de la séquence distante…', percent: 8 });
    const existingMeta = await readNonSecretBackupProfileMeta(options.profil.empreinte);
    if (existingMeta && existingMeta.backupId !== backupSubkeys.backupId) {
      throw new Error('La phrase de 24 mots saisie ne correspond pas à ce compte.');
    }

    const remoteExisting = await getRemoteBackupManifest({
      backupSubkeys,
      pinnedPubKeyHex,
      registryOptions: options.registryOptions
    });
    const seq = Math.max(existingMeta?.lastBackupSeq ?? 0, remoteExisting?.seq ?? 0) + 1;
    const createdAt = new Date().toISOString();

    const snapshot = await exportVaultSnapshotWithoutBlobs(
      options.profil.empreinte,
      activeSubkeys.cleVault
    );
    const settings = options.settings ?? loadWorkspaceSettings(options.profil.empreinte);
    let profilePhoto = options.profilePhoto ?? null;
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

    const bundleBytes = sodium.from_string(JSON.stringify(bundle));
    const sliceLen = Math.floor(MAX_REMOTE_BLOB_RAW_BYTES);
    const sliceCount = Math.max(1, Math.ceil(bundleBytes.byteLength / sliceLen));
    const metaSlices: RemoteManifestMetaSlice[] = [];
    const uploadedBlobIds: string[] = [];

    try {
      for (let s = 0; s < sliceCount; s += 1) {
        const start = s * sliceLen;
        const end = Math.min(bundleBytes.byteLength, start + sliceLen);
        const plainSlice = bundleBytes.subarray(start, end);
        const blobId = `meta_s${seq}_${s}`;
        const encryptedSlice = await encryptRawWithKey(
          backupSubkeys.vlkbkenc,
          `VERROU-REMOTE-META-V1|${backupSubkeys.backupId}|${seq}|${s}`,
          plainSlice
        );
        const shaHex = await putSignedBlob({
          backupId: backupSubkeys.backupId,
          blobId,
          ciphertextBytes: encryptedSlice.ciphertext,
          backupSubkeys,
          pinnedPubKeyHex,
          registryOptions: options.registryOptions
        });
        metaSlices.push({
          blobId,
          sha256Hex: shaHex,
          nonceHex: sodium.to_hex(encryptedSlice.nonce),
          sizeBytes: encryptedSlice.ciphertext.byteLength
        });
        uploadedBlobIds.push(blobId);
      }
    } finally {
      sodium.memzero(bundleBytes);
    }

    options.onProgress?.({ stage: 'Envoi des blocs de fichiers chiffrés…', percent: 40 });
    const chunkFiles = snapshot.fichiers.filter(
      entry => entry.chunked && typeof entry.chunkCount === 'number' && entry.chunkCount > 0
    );
    const totalChunks = chunkFiles.reduce((acc, entry) => acc + (entry.chunkCount ?? 0), 0);
    const chunkRefs: RemoteManifestChunkRef[] = [];
    let uploadedChunks = 0;

    for (const fileEntry of chunkFiles) {
      const cleFichier = await unwrapFileKeyForBackup(
        options.profil.empreinte,
        fileEntry,
        activeSubkeys.cleFiles
      );
      try {
        const count = fileEntry.chunkCount ?? 0;
        for (let i = 0; i < count; i += 1) {
          const plainChunk = await readDecryptedVaultChunk(
            options.profil.empreinte,
            fileEntry,
            i,
            cleFichier
          );
          try {
            const encryptedChunk = await encryptRawWithKey(
              backupSubkeys.vlkbkfil,
              `VERROU-REMOTE-CHUNK-V1|${backupSubkeys.backupId}|${fileEntry.id}|${i}|${seq}`,
              plainChunk
            );
            const idDigest = sodium.to_hex(
              sodium.crypto_generichash(8, sodium.from_string(fileEntry.id), null)
            );
            const blobId = `chk_${seq}_${idDigest}_${i}`;
            const shaHex = await putSignedBlob({
              backupId: backupSubkeys.backupId,
              blobId,
              ciphertextBytes: encryptedChunk.ciphertext,
              backupSubkeys,
              pinnedPubKeyHex,
              registryOptions: options.registryOptions
            });
            chunkRefs.push({
              entryId: fileEntry.id,
              chunkIndex: i,
              blobId,
              sha256Hex: shaHex,
              nonceHex: sodium.to_hex(encryptedChunk.nonce),
              sizeBytes: encryptedChunk.ciphertext.byteLength
            });
            uploadedBlobIds.push(blobId);
          } finally {
            sodium.memzero(plainChunk);
          }
          uploadedChunks += 1;
          if (totalChunks > 0) {
            options.onProgress?.({
              stage: `Envoi des blocs chiffrés (${uploadedChunks}/${totalChunks})…`,
              percent: Math.min(90, 40 + Math.round((uploadedChunks / totalChunks) * 50))
            });
          }
        }
      } finally {
        sodium.memzero(cleFichier);
      }
    }

    const manifestPayload: RemoteBackupManifestPayload = {
      format: 'VERROU-REMOTE-BACKUP-V1',
      backupId: backupSubkeys.backupId,
      empreinte: options.profil.empreinte.toLowerCase(),
      bkSignPubHex: backupSubkeys.bkSignPubHex,
      seq,
      createdAt,
      metaSlices,
      chunks: chunkRefs
    };
    const manifestJson = JSON.stringify(manifestPayload);
    const manifestSha256 = await sha256Hex(sodium.from_string(manifestJson));
    const nonce = sodium.to_hex(sodium.randombytes_buf(16));
    const ts = Math.floor(Date.now() / 1000);
    const msg = sodium.from_string(
      `VERROU-BACKUP-MANIFEST-V1\n${backupSubkeys.backupId}\n${options.profil.empreinte.toLowerCase()}\n${seq}\n${manifestSha256}\n${nonce}\n${ts}`
    );
    const signatureHex = sodium.to_hex(
      sodium.crypto_sign_detached(msg, backupSubkeys.bkSignPrivKey)
    );

    const manifestPath = `/api/v1/backups/${encodeURIComponent(backupSubkeys.backupId)}/manifest`;
    const manifestResponse = await fetchWithTimeout(
      apiUrl(manifestPath, options.registryOptions?.apiBaseUrl),
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          empreinte: options.profil.empreinte.toLowerCase(),
          bk_sign_pub_hex: backupSubkeys.bkSignPubHex,
          seq,
          manifest_json: manifestJson,
          blob_ids: uploadedBlobIds,
          nonce,
          ts,
          signature_hex: signatureHex
        })
      },
      'Impossible de publier le manifeste de sauvegarde.'
    );
    if (!manifestResponse.ok) {
      throw new Error(
        await extractUnsignedErrorMessage(
          manifestResponse,
          'Échec de publication du manifeste de sauvegarde chiffré.'
        )
      );
    }

    const verifiedManifestResp = await parseAndVerifySignedResponse(
      manifestResponse,
      manifestPath,
      nonce,
      pinnedPubKeyHex
    );

    await storeNonSecretBackupProfileMeta(options.profil.empreinte, {
      backupId: backupSubkeys.backupId,
      bkSignPubHex: backupSubkeys.bkSignPubHex,
      kitConfirmedAt: existingMeta?.kitConfirmedAt ?? createdAt,
      lastBackupSeq: seq,
      lastBackupAt: existingMeta?.lastBackupAt ?? createdAt,
      lastRemoteBackupAt: createdAt
    });

    options.onProgress?.({ stage: 'Sauvegarde distante synchronisée.', percent: 100 });
    return {
      backupId: backupSubkeys.backupId,
      seq,
      totalBytes:
        typeof verifiedManifestResp.total_bytes === 'number'
          ? verifiedManifestResp.total_bytes
          : 0,
      quotaBytes:
        typeof verifiedManifestResp.quota_bytes === 'number'
          ? verifiedManifestResp.quota_bytes
          : 52_428_800,
      createdAt
    };
  } finally {
    wipeBackupSubkeys(backupSubkeys, sodium);
  }
}

export async function restoreFromRemoteBackupServer(options: {
  mnemonic: string;
  newPassword: string;
  allowOverwrite?: boolean;
  registryOptions?: RegistryVerificationOptions;
  onProgress?: (progress: BackupProgressInfo) => void;
}): Promise<RestoredBackupResult> {
  const pinnedPubKeyHex = getPinnedRegistryPubKeyHex(options.registryOptions?.registryPubKeyHex);
  const sodium = await getSodium();
  const backupSubkeys = await deriveBackupKeysFromMnemonic(options.mnemonic);

  try {
    options.onProgress?.({ stage: 'Recherche de la sauvegarde chiffrée sur le serveur…', percent: 15 });
    const remote = await getRemoteBackupManifest({
      backupSubkeys,
      pinnedPubKeyHex,
      registryOptions: options.registryOptions
    });
    if (!remote) {
      throw new Error('Aucune sauvegarde chiffrée n’est enregistrée pour ce kit de 24 mots.');
    }

    const { manifest } = remote;
    options.onProgress?.({ stage: 'Déchiffrement des métadonnées et clés…', percent: 35 });

    const plainSlices: Uint8Array[] = [];
    let totalMetaLen = 0;
    try {
      for (let s = 0; s < manifest.metaSlices.length; s += 1) {
        const sliceRef = manifest.metaSlices[s];
        const cipherBytes = await getSignedBlob({
          backupId: manifest.backupId,
          blobId: sliceRef.blobId,
          expectedSha256Hex: sliceRef.sha256Hex,
          backupSubkeys,
          pinnedPubKeyHex,
          registryOptions: options.registryOptions
        });
        const plainSlice = await decryptRawWithKey(
          backupSubkeys.vlkbkenc,
          `VERROU-REMOTE-META-V1|${manifest.backupId}|${manifest.seq}|${s}`,
          sodium.from_hex(sliceRef.nonceHex),
          cipherBytes,
          'métadonnées de sauvegarde distante'
        );
        plainSlices.push(plainSlice);
        totalMetaLen += plainSlice.byteLength;
      }

      const combinedMeta = new Uint8Array(totalMetaLen);
      let cursor = 0;
      for (const part of plainSlices) {
        combinedMeta.set(part, cursor);
        cursor += part.byteLength;
      }

      let bundle: FullBackupPlainBundle;
      try {
        bundle = JSON.parse(sodium.to_string(combinedMeta)) as FullBackupPlainBundle;
      } finally {
        sodium.memzero(combinedMeta);
      }

      const chunkRefMap = new Map<string, RemoteManifestChunkRef>();
      for (const ref of manifest.chunks) {
        chunkRefMap.set(`${ref.entryId}:${ref.chunkIndex}`, ref);
      }

      return await commitRestoredBackupBundle({
        header: {
          format: 'VLKBACKUP-V1',
          backupId: manifest.backupId,
          empreinte: manifest.empreinte,
          bkSignPubHex: manifest.bkSignPubHex,
          seq: manifest.seq,
          createdAt: manifest.createdAt,
          chunkCount: manifest.chunks.length
        },
        bundle,
        readChunk: async (entry: VaultEntry, chunkIndex: number) => {
          const ref = chunkRefMap.get(`${entry.id}:${chunkIndex}`);
          if (!ref) {
            throw new Error(`Référence de bloc manquante dans le manifeste distant (${entry.id}:${chunkIndex}).`);
          }
          const cipherBytes = await getSignedBlob({
            backupId: manifest.backupId,
            blobId: ref.blobId,
            expectedSha256Hex: ref.sha256Hex,
            backupSubkeys,
            pinnedPubKeyHex,
            registryOptions: options.registryOptions
          });
          return decryptRawWithKey(
            backupSubkeys.vlkbkfil,
            `VERROU-REMOTE-CHUNK-V1|${manifest.backupId}|${entry.id}|${chunkIndex}|${manifest.seq}`,
            sodium.from_hex(ref.nonceHex),
            cipherBytes,
            `bloc distant ${chunkIndex}`
          );
        },
        newPassword: options.newPassword,
        backupSubkeys,
        allowOverwrite: options.allowOverwrite,
        onProgress: options.onProgress
      });
    } finally {
      for (const slice of plainSlices) {
        sodium.memzero(slice);
      }
    }
  } finally {
    wipeBackupSubkeys(backupSubkeys, sodium);
  }
}

export async function computeVaultStateHashHex(
  identityFingerprint: string,
  explicitManifKey?: Uint8Array
): Promise<{ stateHashHex: string; itemCount: number }> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const sodium = await getSodium();
  const manifKey = explicitManifKey ?? getActiveManifKey();
  const db = await openVaultV2Db(validFingerprint);

  const [contactKeys, messageKeys, fileKeys, vuKeys] = await Promise.all([
    db.getAllKeys('contacts'),
    db.getAllKeys('messages'),
    db.getAllKeys('fichiers'),
    db.getAllKeys('vus')
  ]);

  const canonicalState = {
    v: 1,
    empreinte: validFingerprint,
    contacts: contactKeys.map(String).sort(),
    messages: messageKeys.map(String).sort(),
    fichiers: fileKeys.map(String).sort(),
    vus: vuKeys.map(String).sort()
  };

  const stateDigest = sodium.crypto_generichash(
    32,
    sodium.from_string(JSON.stringify(canonicalState)),
    manifKey
  );
  const stateHashHex = sodium.to_hex(stateDigest).toLowerCase();
  sodium.memzero(stateDigest);

  return {
    stateHashHex,
    itemCount: contactKeys.length + messageKeys.length + fileKeys.length + vuKeys.length
  };
}

export async function syncAndCheckManifestAnchor(options: {
  profil: ProfilLocal;
  subkeys?: SousClesSession;
  registryOptions?: RegistryVerificationOptions;
}): Promise<AnchorSyncResult> {
  if (!isRegistryConfigured(options.registryOptions?.apiBaseUrl)) {
    return { status: 'offline' };
  }

  let pinnedPubKeyHex: string;
  try {
    pinnedPubKeyHex = getPinnedRegistryPubKeyHex(options.registryOptions?.registryPubKeyHex);
  } catch {
    return { status: 'offline' };
  }

  const sodium = await getSodium();
  const validFingerprint = assertValidFingerprint(options.profil.empreinte);
  const manifKey = options.subkeys?.cleManif ?? getActiveManifKey();
  const db = await openVaultV2Db(validFingerprint);

  const pendingReset = await consumeAnchorPendingReset(validFingerprint);
  const localRow = await db.get('meta', ANCHOR_LOCAL_META_KEY);
  const localAnchor: LocalAnchorState | null =
    localRow && localRow.value && typeof localRow.value === 'object'
      ? (localRow.value as LocalAnchorState)
      : null;

  const { stateHashHex } = await computeVaultStateHashHex(validFingerprint, manifKey);

  // 1. Lire l'ancre distante signée
  let remoteAnchor: { seq: number; stateHashHex: string } | null = null;
  try {
    const getNonce = sodium.to_hex(sodium.randombytes_buf(16));
    const getPath = `/api/v1/anchors/${encodeURIComponent(validFingerprint)}`;
    const getResp = await fetchWithTimeout(
      apiUrl(`${getPath}?nonce=${getNonce}`, options.registryOptions?.apiBaseUrl),
      { method: 'GET' },
      'Serveur d’ancrage inaccessible.'
    );
    const verifiedGet = await parseAndVerifySignedResponse(
      getResp,
      getPath,
      getNonce,
      pinnedPubKeyHex
    );
    if (
      getResp.status === 200 &&
      verifiedGet.statut === 'active' &&
      typeof verifiedGet.seq === 'number' &&
      typeof verifiedGet.state_hash_hex === 'string'
    ) {
      remoteAnchor = {
        seq: verifiedGet.seq,
        stateHashHex: verifiedGet.state_hash_hex.toLowerCase()
      };
    }
  } catch {
    return { status: 'offline' };
  }

  // 2. Détecter un retour arrière (rollback) avant toute écriture si pas de reset explicite après restauration
  if (remoteAnchor && !pendingReset) {
    if (!localAnchor || localAnchor.seq < remoteAnchor.seq) {
      return {
        status: 'rollback_detected',
        seq: remoteAnchor.seq,
        message: `ALERTE ANCRAGE (H-7) : l’état local du coffre est en retard ou restauré depuis une copie ancienne (ancre serveur seq=${remoteAnchor.seq}).`
      };
    }
    if (localAnchor.seq === remoteAnchor.seq && localAnchor.stateHashHex !== remoteAnchor.stateHashHex) {
      return {
        status: 'rollback_detected',
        seq: remoteAnchor.seq,
        message: 'ALERTE ANCRAGE (H-7) : divergence détectée entre l’empreinte locale du coffre et l’ancre distante.'
      };
    }
  }

  // 3. Publier la nouvelle ancre si état initialisé, modifié ou reset après restauration
  const needsPublish =
    pendingReset ||
    !remoteAnchor ||
    !localAnchor ||
    localAnchor.stateHashHex !== stateHashHex;

  if (!needsPublish && remoteAnchor) {
    return { status: 'ok', seq: remoteAnchor.seq };
  }

  const nextSeq = Math.max(localAnchor?.seq ?? 0, remoteAnchor?.seq ?? 0) + 1;
  const resetFlag = pendingReset ? 'reset' : 'monotonic';
  const putNonce = sodium.to_hex(sodium.randombytes_buf(16));
  const ts = Math.floor(Date.now() / 1000);
  const putMsg = sodium.from_string(
    `VERROU-ANCHOR-V1\n${validFingerprint}\n${nextSeq}\n${stateHashHex}\n${resetFlag}\n${putNonce}\n${ts}`
  );
  const signatureHex = sodium.to_hex(
    sodium.crypto_sign_detached(putMsg, options.profil.clePriveeSignature)
  );

  try {
    const putPath = `/api/v1/anchors/${encodeURIComponent(validFingerprint)}`;
    const putResp = await fetchWithTimeout(
      apiUrl(putPath, options.registryOptions?.apiBaseUrl),
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anchor_sign_pub_hex: sodium.to_hex(options.profil.clePubSignature),
          seq: nextSeq,
          state_hash_hex: stateHashHex,
          reset: pendingReset,
          nonce: putNonce,
          ts,
          signature_hex: signatureHex
        })
      },
      'Impossible de publier l’ancre d’état.'
    );
    if (putResp.status === 409) {
      return {
        status: 'rollback_detected',
        seq: remoteAnchor?.seq,
        message: 'ALERTE ANCRAGE (H-7) : le registre a rejeté une tentative de retour arrière de l’état du coffre.'
      };
    }
    if (!putResp.ok) {
      return { status: 'offline' };
    }
    await parseAndVerifySignedResponse(putResp, putPath, putNonce, pinnedPubKeyHex);

    const updatedState: LocalAnchorState = {
      seq: nextSeq,
      stateHashHex,
      updatedAt: new Date().toISOString()
    };
    await db.put('meta', {
      key: ANCHOR_LOCAL_META_KEY,
      value: updatedState,
      updatedAt: updatedState.updatedAt
    });
    return { status: 'ok', seq: nextSeq };
  } catch {
    return { status: 'offline' };
  }
}
