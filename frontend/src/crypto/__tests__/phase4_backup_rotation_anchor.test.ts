import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  restoreFromRemoteBackupServer,
  syncAndCheckManifestAnchor,
  uploadEncryptedBackupToServer
} from '../backupRegistry';
import {
  buildSignedRotationNotice,
  createVlkBackupBlob,
  parseAndVerifyVlkBackupBytes,
  restoreFromVlkBackupFile,
  rotateCompromisedIdentity
} from '../backupService';
import { listStoredContacts, saveStoredContact } from '../contactsStore';
import { creerCodeRecuperation } from '../cryptoService';
import {
  authentifierIdentite,
  creerIdentiteLocale,
  verrouillerSession
} from '../identityStore';
import {
  deriveBackupKeysFromMnemonic,
  generateRecoveryKit,
  readNonSecretBackupProfileMeta,
  storeNonSecretBackupProfileMeta,
  verifyKitDryRun,
  verifyThreeChallengeWords
} from '../recoveryKit';
import { getSodium } from '../sodium';
import {
  commitMessageSeenAtomically,
  decryptVaultPayload,
  openVaultV2Db,
  type SeenMessageRecord
} from '../vaultDatabaseV2';
import {
  listVaultEntries,
  readChunkedFileFromVault,
  saveChunkedFileVaultEntry,
  saveVaultEntry
} from '../vaultStore';
import { DEFAULT_WORKSPACE_SETTINGS, loadWorkspaceSettings } from '../../data/settingsStore';

function createStoragePolyfill() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    }
  };
}

async function clearAllIndexedDbs(): Promise<void> {
  verrouillerSession();
  const idb = indexedDB as unknown as {
    databases?: () => Promise<Array<{ name?: string }>>;
  };
  if (typeof idb.databases === 'function') {
    const dbs = await idb.databases();
    await Promise.all(
      dbs
        .map(d => d.name)
        .filter((name): name is string => Boolean(name))
        .map(
          name =>
            new Promise<void>(resolve => {
              const req = indexedDB.deleteDatabase(name);
              req.onsuccess = () => resolve();
              req.onerror = () => resolve();
              req.onblocked = () => resolve();
            })
        )
    );
  }
}

describe('Phase 4 — Kit 24 mots BIP-39, .vlkbackup, rotation perte/vol & ancrage H-7', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await clearAllIndexedDbs();
  });

  it('génère un kit 24 mots BIP-39 FR, vérifie les 3 mots, effectue le dry-run B-7 et ne stocke jamais RK', async () => {
    const storage = createStoragePolyfill();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', { localStorage: storage });

    const sodium = await getSodium();
    const kit = await generateRecoveryKit();
    expect(kit.words).toHaveLength(24);
    expect(kit.checkIndices).toHaveLength(3);
    expect(kit.subkeys.backupId).toMatch(/^[0-9a-f]{64}$/);
    expect(kit.subkeys.bkSignPubHex).toMatch(/^[0-9a-f]{64}$/);

    // Challenge 3 mots
    const validAnswers: [string, string, string] = [
      kit.words[kit.checkIndices[0] - 1],
      kit.words[kit.checkIndices[1] - 1],
      kit.words[kit.checkIndices[2] - 1]
    ];
    expect(verifyThreeChallengeWords(kit.words, kit.checkIndices, validAnswers)).toBe(true);
    expect(
      verifyThreeChallengeWords(kit.words, kit.checkIndices, ['motinvalide', validAnswers[1], validAnswers[2]])
    ).toBe(false);

    // Dérivation déterministe depuis les 24 mots (avec espaces/casse/sauts de ligne)
    const messyInput = `  ${kit.words.slice(0, 12).join(' ').toUpperCase()}\n${kit.words.slice(12).join('   ')}  `;
    const derived = await deriveBackupKeysFromMnemonic(messyInput);
    expect(derived.backupId).toBe(kit.subkeys.backupId);
    expect(derived.bkSignPubHex).toBe(kit.subkeys.bkSignPubHex);
    expect(sodium.memcmp(derived.vlkbkenc, kit.subkeys.vlkbkenc)).toBe(true);
    expect(sodium.memcmp(derived.vlkbkfil, kit.subkeys.vlkbkfil)).toBe(true);

    // Stockage non-secret uniquement + test Dry-run (B-7)
    const created = await creerIdentiteLocale('Sana', 'PhraseSecreteTest2026!');
    await storeNonSecretBackupProfileMeta(created.profil.empreinte, {
      backupId: kit.subkeys.backupId,
      bkSignPubHex: kit.subkeys.bkSignPubHex,
      kitConfirmedAt: new Date().toISOString(),
      lastBackupSeq: 0
    });

    const dryOk = await verifyKitDryRun(messyInput, kit.subkeys.backupId, kit.subkeys.bkSignPubHex);
    expect(dryOk.valid).toBe(true);

    const otherKit = await generateRecoveryKit();
    const dryMismatch = await verifyKitDryRun(
      otherKit.mnemonic,
      kit.subkeys.backupId,
      kit.subkeys.bkSignPubHex
    );
    expect(dryMismatch.valid).toBe(false);

    // Aucun secret BIP-39 / RK ne doit figurer dans IndexedDB ou localStorage
    const meta = await readNonSecretBackupProfileMeta(created.profil.empreinte);
    expect(meta?.backupId).toBe(kit.subkeys.backupId);
    const db = await openVaultV2Db(created.profil.empreinte);
    const metaRows = await db.getAll('meta');
    const serializedMeta = JSON.stringify(metaRows);
    expect(serializedMeta).not.toContain(kit.words[0]);
    expect(serializedMeta).not.toContain(kit.mnemonic);
    expect(storage.length).toBe(0);

    kit.wipe();
    otherKit.wipe();
    expect(kit.subkeys.vlkbkenc.every(b => b === 0)).toBe(true);
  });

  it('exporte une archive .vlkbackup signée, rejette toute altération avant déchiffrement et restaure tout sur appareil vierge avec un nouveau mot de passe', async () => {
    const storage = createStoragePolyfill();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', { localStorage: storage });

    const oldPassword = 'AnciennePhraseTresLongue#2026';
    const newPassword = 'NouvellePhraseAppareilVierge#2026';
    const created = await creerIdentiteLocale('Awa', oldPassword);
    const contactIdentity = await creerIdentiteLocale('Moussa', 'AutrePhraseTresLongue#2026');
    verrouillerSession();

    // Se reconnecter en tant qu'Awa
    const awaSession = await authentifierIdentite('Awa', oldPassword);
    const oldRevokeCode = await creerCodeRecuperation(awaSession.profil);

    await saveStoredContact(awaSession.profil.empreinte, {
      id: 'c-moussa',
      name: 'Moussa',
      clePubChiffrement: contactIdentity.profil.clePubChiffrement,
      clePubSignature: contactIdentity.profil.clePubSignature,
      empreinte: contactIdentity.profil.empreinte,
      sasCode: contactIdentity.profil.sasCode,
      verifiedOutOfBand: true
    });

    await saveVaultEntry(awaSession.profil.empreinte, 'VLK3:cipher', {
      contactName: 'Moussa',
      direction: 'sent',
      decryptedMessage: 'Rapport financier confidentiel Q4',
      createdAt: '2026-12-10T10:00:00.000Z'
    });

    const binaryPayload = new Uint8Array(70_000);
    for (let i = 0; i < binaryPayload.length; i += 1) {
      binaryPayload[i] = (i * 17 + 5) & 0xff;
    }

    const savedFile = await saveChunkedFileVaultEntry({
      identityFingerprint: awaSession.profil.empreinte,
      fileData: binaryPayload,
      ciphertextEnvelope: 'VLK3-FILE:...',
      metadata: {
        contactName: 'Moussa',
        direction: 'received',
        decryptedMessage: 'Pièce jointe multi-blocs',
        createdAt: '2026-12-10T11:00:00.000Z',
        fileName: 'rapport-audit.bin',
        mimeType: 'application/octet-stream',
        sizeBytes: binaryPayload.byteLength
      }
    });
    expect(savedFile.entry.chunkCount).toBe(1);

    await commitMessageSeenAtomically(awaSession.profil.empreinte, {
      msgId: 'replay-msg-001',
      senderFingerprint: contactIdentity.profil.empreinte,
      ts: 1_765_000_000_000
    });

    const kit = await generateRecoveryKit();
    await storeNonSecretBackupProfileMeta(awaSession.profil.empreinte, {
      backupId: kit.subkeys.backupId,
      bkSignPubHex: kit.subkeys.bkSignPubHex,
      kitConfirmedAt: new Date().toISOString(),
      lastBackupSeq: 0
    });

    const customSettings = {
      ...DEFAULT_WORKSPACE_SETTINGS,
      displayName: 'Awa K.',
      autoLockMinutes: 5 as const
    };
    const exported = await createVlkBackupBlob({
      profil: awaSession.profil,
      mnemonic: kit.mnemonic,
      subkeys: awaSession.subkeys,
      settings: customSettings,
      profilePhoto: 'data:image/jpeg;base64,AAAA'
    });
    const archiveBytes = new Uint8Array(await exported.blob.arrayBuffer());

    // 1. Altération d'un octet du corps => rejet Ed25519 AVANT déchiffrement
    const tampered = new Uint8Array(archiveBytes);
    tampered[Math.floor(tampered.byteLength / 2)] ^= 0xff;
    await expect(parseAndVerifyVlkBackupBytes(tampered, kit.mnemonic)).rejects.toThrow(
      /signature Ed25519|ALERTE INTÉGRITÉ/i
    );

    // 2. Mauvaise phrase 24 mots => rejet immédiat
    const wrongKit = await generateRecoveryKit();
    await expect(parseAndVerifyVlkBackupBytes(archiveBytes, wrongKit.mnemonic)).rejects.toThrow(
      /ne correspond pas à la phrase/i
    );
    wrongKit.wipe();

    // 3. Effacement complet (appareil vierge) + restauration avec nouveau mot de passe
    await clearAllIndexedDbs();
    storage.clear();

    const restored = await restoreFromVlkBackupFile({
      fileBytes: archiveBytes,
      mnemonic: kit.mnemonic,
      newPassword
    });

    expect(restored.unlocked.profil.empreinte).toBe(created.profil.empreinte);
    expect(restored.restoredContactsCount).toBe(1);
    expect(restored.restoredMessagesCount).toBe(1);
    expect(restored.restoredFilesCount).toBe(1);
    expect(await creerCodeRecuperation(restored.unlocked.profil)).toBe(oldRevokeCode);

    // Vérifier reconnexion avec la NOUVELLE phrase secrète uniquement
    verrouillerSession();
    await expect(authentifierIdentite('Awa', oldPassword)).rejects.toThrow();
    const reopened = await authentifierIdentite('Awa', newPassword);

    const contacts = await listStoredContacts(reopened.profil.empreinte);
    expect(contacts).toHaveLength(1);
    expect(contacts[0].name).toBe('Moussa');
    expect(contacts[0].verifiedOutOfBand).toBe(true);

    const entries = await listVaultEntries(reopened.profil.empreinte);
    expect(entries).toHaveLength(2);
    const restoredFile = entries.find(e => e.fileName === 'rapport-audit.bin');
    expect(restoredFile).toBeDefined();

    const reassembled = await readChunkedFileFromVault(reopened.profil.empreinte, restoredFile!);
    expect(reassembled).toEqual(binaryPayload);

    const dbAfter = await openVaultV2Db(reopened.profil.empreinte);
    const encryptedSeenRow = await dbAfter.get('vus', 'replay-msg-001');
    expect(encryptedSeenRow).toBeDefined();
    const seenRow = await decryptVaultPayload<SeenMessageRecord>(
      'vu',
      reopened.profil.empreinte,
      encryptedSeenRow!
    );
    expect(seenRow.senderFingerprint).toBe(contactIdentity.profil.empreinte);
    expect(loadWorkspaceSettings(reopened.profil.empreinte).autoLockMinutes).toBe(5);
    expect(storage.getItem(`fasolock_profile_photo_${reopened.profil.empreinte}`)).toBe(
      'data:image/jpeg;base64,AAAA'
    );

    kit.wipe();
  }, 20_000);

  it('effectue la rotation B-5 après perte/vol en préservant les octets des blocs chiffrés et en signant VERROU-ROTATION-V1', async () => {
    const storage = createStoragePolyfill();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', { localStorage: storage });

    const sodium = await getSodium();
    const session = await creerIdentiteLocale('Yacouba', 'MotDePasseAvantVol#2026');
    const peer = await creerIdentiteLocale('Salimata', 'AutreMotDePasse#2026');
    verrouillerSession();

    const unlocked = await authentifierIdentite('Yacouba', 'MotDePasseAvantVol#2026');
    await saveStoredContact(unlocked.profil.empreinte, {
      id: 'c-sali',
      name: 'Salimata',
      clePubChiffrement: peer.profil.clePubChiffrement,
      clePubSignature: peer.profil.clePubSignature,
      empreinte: peer.profil.empreinte,
      sasCode: peer.profil.sasCode,
      verifiedOutOfBand: true
    });

    const originalData = new Uint8Array(40_000);
    originalData.fill(0x5a);
    await saveChunkedFileVaultEntry({
      identityFingerprint: unlocked.profil.empreinte,
      fileData: originalData,
      ciphertextEnvelope: 'VLK3-FILE:...',
      metadata: {
        contactName: 'Salimata',
        direction: 'sent',
        decryptedMessage: 'Archive sensible',
        createdAt: '2026-12-10T12:00:00.000Z',
        fileName: 'contrat.pdf',
        mimeType: 'application/pdf',
        sizeBytes: originalData.byteLength
      }
    });

    const oldDb = await openVaultV2Db(unlocked.profil.empreinte);
    const oldBlocks = await oldDb.getAll('blocs');
    expect(oldBlocks).toHaveLength(1);
    const oldCipherSnapshot = new Uint8Array(oldBlocks[0].ciphertext);
    const oldNonceSnapshot = new Uint8Array(oldBlocks[0].nonce);

    const rotation = await rotateCompromisedIdentity({
      oldProfil: unlocked.profil,
      oldSubkeys: unlocked.subkeys,
      newPassword: 'NouveauMotDePassePostVol#2026'
    });

    expect(rotation.unlocked.profil.empreinte).not.toBe(unlocked.profil.empreinte);
    expect(rotation.migratedFilesCount).toBe(1);
    expect(rotation.copiedBlocksCount).toBe(1);

    // Vérifier que les octets chiffrés du bloc dans `blocs` n'ont pas été ré-encryptés
    const newDb = await openVaultV2Db(rotation.unlocked.profil.empreinte);
    const newBlocks = await newDb.getAll('blocs');
    expect(newBlocks).toHaveLength(1);
    expect(newBlocks[0].ciphertext).toEqual(oldCipherSnapshot);
    expect(newBlocks[0].nonce).toEqual(oldNonceSnapshot);

    // Vérifier que le fichier reste lisible sous la nouvelle identité
    const rotatedEntries = await listVaultEntries(rotation.unlocked.profil.empreinte);
    expect(rotatedEntries).toHaveLength(1);
    expect(rotatedEntries[0].blockAadFingerprint).toBe(unlocked.profil.empreinte);

    const decryptedAfterRotation = await readChunkedFileFromVault(
      rotation.unlocked.profil.empreinte,
      rotatedEntries[0]
    );
    expect(decryptedAfterRotation).toEqual(originalData);

    // Vérifier la preuve Ed25519 VERROU-ROTATION-V1
    const noticeCreatedAt = '2026-12-11T09:00:00.000Z';
    const notice = await buildSignedRotationNotice({
      oldEmpreinte: unlocked.profil.empreinte,
      newProfil: rotation.unlocked.profil,
      createdAt: noticeCreatedAt
    });
    const sigLine = notice.noticeText
      .split('\n')
      .find(line => line.startsWith('Preuve signée : '));
    expect(sigLine).toBeTruthy();
    const sigHex = sigLine!.replace('Preuve signée : ', '').trim();
    const validRotationSig = sodium.crypto_sign_verify_detached(
      sodium.from_hex(sigHex),
      sodium.from_string(
        `VERROU-ROTATION-V1\n${unlocked.profil.empreinte}\n${rotation.unlocked.profil.empreinte}\n${noticeCreatedAt}`
      ),
      rotation.unlocked.profil.clePubSignature
    );
    expect(validRotationSig).toBe(true);

    rotation.newKit.wipe();
  }, 20_000);

  it('synchronise et restaure une sauvegarde distante chiffrée et détecte un rollback H-7 via ancrage signé', async () => {
    const storage = createStoragePolyfill();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', { localStorage: storage });

    const sodium = await getSodium();
    const serverSignPair = sodium.crypto_sign_keypair();
    const registryPubKeyHex = sodium.to_hex(serverSignPair.publicKey);
    const apiBaseUrl = 'https://backup.fasolock.test';

    const remoteBlobs = new Map<string, Record<string, unknown>>();
    const remoteManifests = new Map<string, Record<string, unknown>>();
    const remoteAnchors = new Map<string, { seq: number; stateHashHex: string }>();

    const signServerJson = (pathOnly: string, status: number, payload: Record<string, unknown>) => {
      const raw = JSON.stringify(payload);
      const msg = sodium.from_string(`VERROU-REGISTRY-RESP-V1\n${pathOnly}\n${status}\n${raw}`);
      const sigHex = sodium.to_hex(sodium.crypto_sign_detached(msg, serverSignPair.privateKey));
      return new Response(raw, {
        status,
        headers: {
          'Content-Type': 'application/json',
          'x-registry-signature': sigHex
        }
      });
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        const method = (init?.method ?? 'GET').toUpperCase();

        // /api/v1/backups/{backupId}/blobs/{blobId}
        const blobMatch = url.pathname.match(/^\/api\/v1\/backups\/([0-9a-f]{64})\/blobs\/([^/]+)$/);
        if (blobMatch) {
          const [, backupId, blobId] = blobMatch;
          const key = `${backupId}:${blobId}`;
          if (method === 'PUT') {
            const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
            remoteBlobs.set(key, body);
            return signServerJson(url.pathname, 200, {
              backup_id: backupId,
              blob_id: blobId,
              size_bytes: body.size_bytes,
              sha256_hex: body.sha256_hex,
              nonce: body.nonce,
              server_ts: Math.floor(Date.now() / 1000)
            });
          }
          const nonce = url.searchParams.get('nonce') ?? '';
          const stored = remoteBlobs.get(key);
          if (!stored) {
            return signServerJson(url.pathname, 404, {
              statut: 'introuvable',
              nonce,
              server_ts: Math.floor(Date.now() / 1000)
            });
          }
          return signServerJson(url.pathname, 200, {
            backup_id: backupId,
            blob_id: blobId,
            size_bytes: stored.size_bytes,
            sha256_hex: stored.sha256_hex,
            ciphertext_b64: stored.ciphertext_b64,
            nonce,
            server_ts: Math.floor(Date.now() / 1000)
          });
        }

        // /api/v1/backups/{backupId}/manifest
        const manMatch = url.pathname.match(/^\/api\/v1\/backups\/([0-9a-f]{64})\/manifest$/);
        if (manMatch) {
          const [, backupId] = manMatch;
          if (method === 'PUT') {
            const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
            remoteManifests.set(backupId, body);
            return signServerJson(url.pathname, 200, {
              backup_id: backupId,
              empreinte: body.empreinte,
              seq: body.seq,
              total_bytes: 2048,
              quota_bytes: 52_428_800,
              nonce: body.nonce,
              server_ts: Math.floor(Date.now() / 1000)
            });
          }
          const nonce = url.searchParams.get('nonce') ?? '';
          const stored = remoteManifests.get(backupId);
          if (!stored) {
            return signServerJson(url.pathname, 404, {
              statut: 'introuvable',
              nonce,
              server_ts: Math.floor(Date.now() / 1000)
            });
          }
          return signServerJson(url.pathname, 200, {
            backup_id: backupId,
            empreinte: stored.empreinte,
            bk_sign_pub_hex: stored.bk_sign_pub_hex,
            seq: stored.seq,
            manifest_json: stored.manifest_json,
            signature_hex: stored.signature_hex,
            nonce,
            server_ts: Math.floor(Date.now() / 1000)
          });
        }

        // /api/v1/anchors/{empreinte}
        const anchorMatch = url.pathname.match(/^\/api\/v1\/anchors\/([0-9a-f]{64})$/);
        if (anchorMatch) {
          const [, empreinte] = anchorMatch;
          if (method === 'GET') {
            const nonce = url.searchParams.get('nonce') ?? '';
            const cur = remoteAnchors.get(empreinte);
            if (!cur) {
              return signServerJson(url.pathname, 404, {
                statut: 'introuvable',
                empreinte,
                nonce,
                server_ts: Math.floor(Date.now() / 1000)
              });
            }
            return signServerJson(url.pathname, 200, {
              statut: 'active',
              empreinte,
              seq: cur.seq,
              state_hash_hex: cur.stateHashHex,
              nonce,
              server_ts: Math.floor(Date.now() / 1000)
            });
          }
          const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
          const seq = Number(body.seq);
          const reset = Boolean(body.reset);
          const cur = remoteAnchors.get(empreinte);
          if (cur && !reset && seq <= cur.seq) {
            return new Response(JSON.stringify({ detail: 'Rollback détecté' }), {
              status: 409,
              headers: { 'Content-Type': 'application/json' }
            });
          }
          remoteAnchors.set(empreinte, {
            seq,
            stateHashHex: String(body.state_hash_hex)
          });
          return signServerJson(url.pathname, 200, {
            statut: 'active',
            empreinte,
            seq,
            state_hash_hex: body.state_hash_hex,
            nonce: body.nonce,
            server_ts: Math.floor(Date.now() / 1000)
          });
        }

        throw new Error(`Unexpected fetch URL: ${url.pathname}`);
      })
    );

    const session = await creerIdentiteLocale('Binta', 'BintaPhraseSecrete2026!');
    await saveVaultEntry(session.profil.empreinte, 'VLK3:remote', {
      contactName: 'Issa',
      direction: 'received',
      decryptedMessage: 'Sauvegarde serveur vérifiée',
      createdAt: '2026-12-10T15:00:00.000Z'
    });

    const kit = await generateRecoveryKit();
    await storeNonSecretBackupProfileMeta(session.profil.empreinte, {
      backupId: kit.subkeys.backupId,
      bkSignPubHex: kit.subkeys.bkSignPubHex,
      kitConfirmedAt: new Date().toISOString(),
      lastBackupSeq: 0
    });

    const regOpts = { apiBaseUrl, registryPubKeyHex };

    // 1. Upload sauvegarde chiffrée vers le serveur
    const uploaded = await uploadEncryptedBackupToServer({
      profil: session.profil,
      mnemonic: kit.mnemonic,
      subkeys: session.subkeys,
      registryOptions: regOpts
    });
    expect(uploaded.seq).toBe(1);
    expect(remoteManifests.has(kit.subkeys.backupId)).toBe(true);

    // 2. Ancrage H-7 initial + détection de rollback
    const firstAnchor = await syncAndCheckManifestAnchor({
      profil: session.profil,
      subkeys: session.subkeys,
      registryOptions: regOpts
    });
    expect(firstAnchor.status).toBe('ok');
    expect(firstAnchor.seq).toBe(1);

    // Simuler un appareil restauré sur une ancienne image (serveur est à seq=5, local est à seq=1)
    remoteAnchors.set(session.profil.empreinte, {
      seq: 5,
      stateHashHex: 'ff'.repeat(32)
    });
    const rollbackCheck = await syncAndCheckManifestAnchor({
      profil: session.profil,
      subkeys: session.subkeys,
      registryOptions: regOpts
    });
    expect(rollbackCheck.status).toBe('rollback_detected');
    expect(rollbackCheck.message).toMatch(/H-7/i);

    // 3. Restauration complète depuis le serveur chiffré sur appareil vierge + reset explicite de l'ancre H-7
    await clearAllIndexedDbs();
    storage.clear();

    const restoredRemote = await restoreFromRemoteBackupServer({
      mnemonic: kit.mnemonic,
      newPassword: 'NouveauMotDePasseRemote#2026',
      registryOptions: regOpts
    });
    expect(restoredRemote.unlocked.profil.empreinte).toBe(session.profil.empreinte);
    expect(restoredRemote.restoredMessagesCount).toBe(1);

    const anchorAfterRestore = await syncAndCheckManifestAnchor({
      profil: restoredRemote.unlocked.profil,
      subkeys: restoredRemote.unlocked.subkeys,
      registryOptions: regOpts
    });
    expect(anchorAfterRestore.status).toBe('ok');
    expect(anchorAfterRestore.seq).toBe(6);

    kit.wipe();
  }, 20_000);
});
