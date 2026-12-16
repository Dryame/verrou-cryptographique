import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { getActiveFilesKey, registerOpenDatabase } from './sessionMemory';
import { getSodium } from './sodium';
import { broadcastTabEvent, withTabLock } from './tabCoordination';
import {
  assertValidFingerprint,
  decryptRawWithKey,
  decryptVaultPayload,
  encryptRawWithKey,
  encryptVaultPayload,
  legacyDatabaseExists,
  openVaultV2Db,
  type SeenMessageRecord,
  type VaultRecordType
} from './vaultDatabaseV2';
import { VLK3_DEFAULT_BLOCK_SIZE } from './vlkStream';

export type VaultCategory = 'document' | 'image' | 'text' | 'message';
export type VaultDirection = 'received' | 'sent';

export interface WrappedFileKey {
  nonceHex: string;
  ciphertextHex: string;
}

export interface VaultEntryMetadata {
  createdAt?: string;
  direction?: VaultDirection;
  contactName?: string;
  contactFingerprint?: string;
  contactSas?: string;
  recipientFingerprint?: string;
  recipientSas?: string;
  category?: VaultCategory;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  summary?: string;
  protocol?: 'VLK2' | 'VLK3';
  msgId?: string;
  ts?: number;
  chunked?: boolean;
  chunkCount?: number;
  blockAadFingerprint?: string;
  wrappedFileKey?: WrappedFileKey;
  decryptedMessage?: string;
}

export interface VaultEntry extends VaultEntryMetadata {
  id: string;
  ciphertext: string;
}

interface LegacyVaultDatabase extends DBSchema {
  entries: {
    key: string;
    value: VaultEntry;
  };
}

const VAULT_MIGRATION_META_KEY = 'vaultMigratedFromV1';

function resolveStoreAndType(entry: Pick<VaultEntry, 'fileName' | 'chunked'>): {
  store: 'messages' | 'fichiers';
  type: VaultRecordType;
} {
  if (entry.chunked || (entry.fileName && entry.fileName.trim())) {
    return { store: 'fichiers', type: 'fichier' };
  }
  return { store: 'messages', type: 'message' };
}

async function migrateLegacyVaultIfNeeded(
  identityFingerprint: string,
  vaultKey?: Uint8Array
): Promise<void> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const v2Db = await openVaultV2Db(validFingerprint);
  const marker = await v2Db.get('meta', VAULT_MIGRATION_META_KEY);
  if (marker?.value === true) {
    return;
  }

  const legacyDbName = `verrou-vault-${validFingerprint}`;
  const hasLegacy = await legacyDatabaseExists(legacyDbName);
  if (!hasLegacy) {
    await v2Db.put('meta', {
      key: VAULT_MIGRATION_META_KEY,
      value: true,
      updatedAt: new Date().toISOString()
    });
    return;
  }

  const legacyDb: IDBPDatabase<LegacyVaultDatabase> = registerOpenDatabase(
    await openDB<LegacyVaultDatabase>(legacyDbName, 1)
  );
  if (!legacyDb.objectStoreNames.contains('entries')) {
    await v2Db.put('meta', {
      key: VAULT_MIGRATION_META_KEY,
      value: true,
      updatedAt: new Date().toISOString()
    });
    return;
  }

  const legacyEntries = await legacyDb.getAll('entries');
  for (const rawEntry of legacyEntries) {
    if (!rawEntry || typeof rawEntry.id !== 'string' || typeof rawEntry.ciphertext !== 'string') {
      continue;
    }
    const { store, type } = resolveStoreAndType(rawEntry);
    const alreadyExists = await v2Db.get(store, rawEntry.id);
    if (alreadyExists) continue;

    const normalizedEntry: VaultEntry = {
      id: rawEntry.id,
      ciphertext: rawEntry.ciphertext,
      createdAt: rawEntry.createdAt ?? new Date().toISOString(),
      direction: rawEntry.direction ?? 'received',
      contactName: rawEntry.contactName,
      contactFingerprint: rawEntry.contactFingerprint,
      category: rawEntry.category ?? (rawEntry.fileName ? 'document' : 'message'),
      fileName: rawEntry.fileName,
      mimeType: rawEntry.mimeType,
      sizeBytes: rawEntry.sizeBytes,
      summary: rawEntry.summary,
      protocol: 'VLK2'
    };

    const encrypted = await encryptVaultPayload(
      type,
      validFingerprint,
      normalizedEntry.id,
      normalizedEntry,
      vaultKey
    );
    await v2Db.put(store, encrypted);

    const readBack = await v2Db.get(store, normalizedEntry.id);
    if (!readBack) {
      throw new Error(`Échec de relecture après migration de l’archive « ${normalizedEntry.id} ».`);
    }
    await decryptVaultPayload<VaultEntry>(type, validFingerprint, readBack, vaultKey);
  }

  await v2Db.put('meta', {
    key: VAULT_MIGRATION_META_KEY,
    value: true,
    updatedAt: new Date().toISOString()
  });
}

async function listVaultEntriesUnlocked(
  validFingerprint: string,
  vaultKey?: Uint8Array
): Promise<VaultEntry[]> {
  await migrateLegacyVaultIfNeeded(validFingerprint, vaultKey);
  const db = await openVaultV2Db(validFingerprint);

  const [encryptedMessages, encryptedFiles] = await Promise.all([
    db.getAll('messages'),
    db.getAll('fichiers')
  ]);

  const decryptedEntries: VaultEntry[] = [];
  for (const record of encryptedMessages) {
    decryptedEntries.push(
      await decryptVaultPayload<VaultEntry>('message', validFingerprint, record, vaultKey)
    );
  }
  for (const record of encryptedFiles) {
    decryptedEntries.push(
      await decryptVaultPayload<VaultEntry>('fichier', validFingerprint, record, vaultKey)
    );
  }

  return decryptedEntries.sort((a, b) => {
    const timeA = a.createdAt ? Date.parse(a.createdAt) : 0;
    const timeB = b.createdAt ? Date.parse(b.createdAt) : 0;
    return timeB - timeA;
  });
}

export async function listVaultEntries(
  identityFingerprint: string,
  vaultKey?: Uint8Array
): Promise<VaultEntry[]> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  return withTabLock(`verrou-vault-v2-${validFingerprint}`, () =>
    listVaultEntriesUnlocked(validFingerprint, vaultKey)
  );
}

export async function saveVaultEntry(
  identityFingerprint: string,
  ciphertext: string,
  metadata: VaultEntryMetadata = {},
  vaultKey?: Uint8Array,
  options?: { markReceivedSeen?: boolean }
): Promise<{ entry: VaultEntry; created: boolean }> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const result = await withTabLock(`verrou-vault-v2-${validFingerprint}`, async () => {
    const existingEntries = await listVaultEntriesUnlocked(validFingerprint, vaultKey);

    if (metadata.msgId) {
      const byMsgId = existingEntries.find(
        item => item.msgId === metadata.msgId && item.direction === (metadata.direction ?? 'received')
      );
      if (byMsgId) {
        return { entry: byMsgId, created: false };
      }
    } else if (ciphertext) {
      const existing = existingEntries.find(item => item.ciphertext === ciphertext);
      if (existing) {
        return { entry: existing, created: false };
      }
    }

  const entry: VaultEntry = {
    id: crypto.randomUUID(),
    ciphertext,
    createdAt: metadata.createdAt ?? new Date().toISOString(),
    direction: metadata.direction ?? 'received',
    contactName: metadata.contactName,
    contactFingerprint: metadata.contactFingerprint,
    contactSas: metadata.contactSas,
    recipientFingerprint: metadata.recipientFingerprint,
    recipientSas: metadata.recipientSas,
    category: metadata.category ?? (metadata.fileName ? 'document' : 'message'),
    fileName: metadata.fileName,
    mimeType: metadata.mimeType,
    sizeBytes: metadata.sizeBytes,
    summary: metadata.summary,
    protocol: metadata.protocol ?? (ciphertext.startsWith('VLK3:') ? 'VLK3' : 'VLK2'),
    msgId: metadata.msgId,
    ts: metadata.ts,
    decryptedMessage: metadata.decryptedMessage
  };

  const { store, type } = resolveStoreAndType(entry);
  const db = await openVaultV2Db(validFingerprint);
  const encrypted = await encryptVaultPayload(type, validFingerprint, entry.id, entry, vaultKey);

  const shouldMarkSeen = options?.markReceivedSeen ?? true;
  const normalizedMsgId = entry.msgId?.trim().toLowerCase();
  if (shouldMarkSeen && entry.direction === 'received' && normalizedMsgId) {
    const seenPayload: SeenMessageRecord = {
      msgId: normalizedMsgId,
      senderFingerprint: (entry.contactFingerprint ?? '').toLowerCase(),
      ts: entry.ts ?? Date.now(),
      status: 'complete',
      recordedAt: new Date().toISOString()
    };
    const encryptedSeen = await encryptVaultPayload(
      'vu',
      validFingerprint,
      normalizedMsgId,
      seenPayload,
      vaultKey
    );

    const tx = db.transaction([store, 'vus'], 'readwrite');
    const seenStore = tx.objectStore('vus');
    if (await seenStore.get(normalizedMsgId)) {
      tx.abort();
      await tx.done.catch(() => undefined);
      throw new Error(
        `Rejeu bloqué : le message (${normalizedMsgId.slice(0, 8)}…) a déjà été reçu et traité.`
      );
    }
    await tx.objectStore(store).put(encrypted);
    await seenStore.put(encryptedSeen);
    await tx.done;
  } else {
    await db.put(store, encrypted);
  }

  const verifyRecord = await db.get(store, entry.id);
  if (!verifyRecord) {
    throw new Error('Échec de persistance : l’archive chiffrée n’a pas été relue en base.');
  }
  const verifiedEntry = await decryptVaultPayload<VaultEntry>(
    type,
    validFingerprint,
    verifyRecord,
    vaultKey
  );

    return { entry: verifiedEntry, created: true };
  });

  if (result.created) {
    broadcastTabEvent({ type: 'VAULT_UPDATED', fingerprint: validFingerprint });
  }
  return result;
}

export async function saveChunkedFileVaultEntry(options: {
  identityFingerprint: string;
  fileData: Uint8Array;
  ciphertextEnvelope?: string;
  metadata: VaultEntryMetadata;
  markReceivedSeen?: boolean;
  explicitVaultKey?: Uint8Array;
  explicitFilesKey?: Uint8Array;
}): Promise<{ entry: VaultEntry; created: boolean }> {
  const validFingerprint = assertValidFingerprint(options.identityFingerprint);
  const result = await withTabLock(`verrou-vault-v2-${validFingerprint}`, async () => {
    const sodium = await getSodium();
    const filesKey = options.explicitFilesKey ?? getActiveFilesKey();
    const db = await openVaultV2Db(validFingerprint);

  const entryId = crypto.randomUUID();
  const cleFichier = sodium.randombytes_buf(32);
  const chunkSize = VLK3_DEFAULT_BLOCK_SIZE;
  const totalBytes = options.fileData.byteLength;
  const chunkCount = totalBytes === 0 ? 1 : Math.ceil(totalBytes / chunkSize);
  const writtenBlockIds: string[] = [];

  try {
    // 1. Encrypt chunks under random per-file key `cleFichier` in `blocs`
    for (let i = 0; i < chunkCount; i += 1) {
      const start = i * chunkSize;
      const end = Math.min(totalBytes, start + chunkSize);
      const slice = totalBytes === 0 ? new Uint8Array(0) : options.fileData.subarray(start, end);
      const blockId = `${entryId}:${i}`;
      const aad = `bloc|${validFingerprint}|${entryId}|${i}|2`;
      const encryptedBlock = await encryptRawWithKey(cleFichier, aad, slice);
      await db.put('blocs', {
        id: blockId,
        type: 'bloc',
        version: 2,
        nonce: encryptedBlock.nonce,
        ciphertext: encryptedBlock.ciphertext
      });
      writtenBlockIds.push(blockId);
    }

    // 2. Wrap `cleFichier` under VLKFILES
    const wrapped = await encryptRawWithKey(
      filesKey,
      `filekey|${validFingerprint}|${entryId}|2`,
      cleFichier
    );

    const entry: VaultEntry = {
      id: entryId,
      ciphertext: options.ciphertextEnvelope ?? '',
      createdAt: options.metadata.createdAt ?? new Date().toISOString(),
      direction: options.metadata.direction ?? 'received',
      contactName: options.metadata.contactName,
      contactFingerprint: options.metadata.contactFingerprint,
      contactSas: options.metadata.contactSas,
      recipientFingerprint: options.metadata.recipientFingerprint,
      recipientSas: options.metadata.recipientSas,
      category: options.metadata.category ?? 'document',
      fileName: options.metadata.fileName ?? 'fichier',
      mimeType: options.metadata.mimeType ?? 'application/octet-stream',
      sizeBytes: totalBytes,
      summary: options.metadata.summary,
      protocol: 'VLK3',
      msgId: options.metadata.msgId,
      ts: options.metadata.ts,
      chunked: true,
      chunkCount,
      wrappedFileKey: {
        nonceHex: sodium.to_hex(wrapped.nonce),
        ciphertextHex: sodium.to_hex(wrapped.ciphertext)
      },
      decryptedMessage: options.metadata.decryptedMessage
    };

    const encryptedEntry = await encryptVaultPayload(
      'fichier',
      validFingerprint,
      entryId,
      entry,
      options.explicitVaultKey
    );

    const normalizedMsgId = entry.msgId?.trim().toLowerCase();
    if (options.markReceivedSeen && entry.direction === 'received' && normalizedMsgId) {
      const seenPayload: SeenMessageRecord = {
        msgId: normalizedMsgId,
        senderFingerprint: (entry.contactFingerprint ?? '').toLowerCase(),
        ts: entry.ts ?? Date.now(),
        status: 'complete',
        recordedAt: new Date().toISOString()
      };
      const encryptedSeen = await encryptVaultPayload(
        'vu',
        validFingerprint,
        normalizedMsgId,
        seenPayload,
        options.explicitVaultKey
      );

      const tx = db.transaction(['fichiers', 'vus'], 'readwrite');
      const seenStore = tx.objectStore('vus');
      if (await seenStore.get(normalizedMsgId)) {
        tx.abort();
        await tx.done.catch(() => undefined);
        throw new Error(
          `Rejeu bloqué : ce fichier (${normalizedMsgId.slice(0, 8)}…) a déjà été reçu.`
        );
      }
      await tx.objectStore('fichiers').put(encryptedEntry);
      await seenStore.put(encryptedSeen);
      await tx.done;
    } else {
      await db.put('fichiers', encryptedEntry);
    }

    // 3. Read-back integrity verification (fichier record + block 0)
    const verifyFile = await db.get('fichiers', entryId);
    const verifyBlock0 = await db.get('blocs', `${entryId}:0`);
    if (!verifyFile || !verifyBlock0) {
      throw new Error('Échec de relecture après stockage par blocs du fichier.');
    }
    const verifiedEntry = await decryptVaultPayload<VaultEntry>(
      'fichier',
      validFingerprint,
      verifyFile,
      options.explicitVaultKey
    );
    return { entry: verifiedEntry, created: true };
  } catch (err) {
    // Clean up orphaned chunks on failure
    if (writtenBlockIds.length > 0) {
      const cleanupTx = db.transaction('blocs', 'readwrite');
      for (const bid of writtenBlockIds) {
        await cleanupTx.store.delete(bid);
      }
      await cleanupTx.done.catch(() => undefined);
    }
    throw err;
    } finally {
      sodium.memzero(cleFichier);
    }
  });

  if (result.created) {
    broadcastTabEvent({ type: 'VAULT_UPDATED', fingerprint: validFingerprint });
  }
  return result;
}

export async function readChunkedFileFromVault(
  identityFingerprint: string,
  entry: VaultEntry,
  explicitFilesKey?: Uint8Array
): Promise<Uint8Array> {
  if (!entry.chunked || !entry.wrappedFileKey || typeof entry.chunkCount !== 'number') {
    throw new Error('Cette archive ne contient pas de stockage par blocs VLK3.');
  }
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const sodium = await getSodium();
  const filesKey = explicitFilesKey ?? getActiveFilesKey();
  const db = await openVaultV2Db(validFingerprint);

  const cleFichier = await decryptRawWithKey(
    filesKey,
    `filekey|${validFingerprint}|${entry.id}|2`,
    sodium.from_hex(entry.wrappedFileKey.nonceHex),
    sodium.from_hex(entry.wrappedFileKey.ciphertextHex),
    'clé de fichier VLKFILES'
  );

  const blockNamespace = entry.blockAadFingerprint
    ? assertValidFingerprint(entry.blockAadFingerprint)
    : validFingerprint;

  try {
    const parts: Uint8Array[] = [];
    let totalLen = 0;
    for (let i = 0; i < entry.chunkCount; i += 1) {
      const blockId = `${entry.id}:${i}`;
      const record = await db.get('blocs', blockId);
      if (!record || record.version !== 2) {
        throw new Error(`Bloc chiffré manquant dans le coffre (${blockId}).`);
      }
      const plainChunk = await decryptRawWithKey(
        cleFichier,
        `bloc|${blockNamespace}|${entry.id}|${i}|2`,
        record.nonce,
        record.ciphertext,
        `bloc ${i}`
      );
      parts.push(plainChunk);
      totalLen += plainChunk.byteLength;
    }

    if (typeof entry.sizeBytes === 'number' && totalLen !== entry.sizeBytes) {
      throw new Error('La taille reconstituée depuis les blocs du coffre est incohérente.');
    }

    const combined = new Uint8Array(totalLen);
    let cursor = 0;
    for (const part of parts) {
      combined.set(part, cursor);
      cursor += part.byteLength;
    }
    return combined;
  } finally {
    sodium.memzero(cleFichier);
  }
}

export async function deleteVaultEntry(identityFingerprint: string, id: string): Promise<void> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  await withTabLock(`verrou-vault-v2-${validFingerprint}`, async () => {
    const db = await openVaultV2Db(validFingerprint);
    const fileRecord = await db.get('fichiers', id);

    let blockIdsToDelete: string[] = [];
    if (fileRecord) {
      try {
        const entry = await decryptVaultPayload<VaultEntry>('fichier', validFingerprint, fileRecord);
        if (entry.chunked && typeof entry.chunkCount === 'number') {
          blockIdsToDelete = Array.from({ length: entry.chunkCount }, (_, i) => `${id}:${i}`);
        }
      } catch {
        const allKeys = await db.getAllKeys('blocs');
        blockIdsToDelete = allKeys.map(String).filter(k => k.startsWith(`${id}:`));
      }
    }

    await Promise.all([
      db.delete('messages', id),
      db.delete('fichiers', id),
      ...blockIdsToDelete.map(bid => db.delete('blocs', bid))
    ]);
  });
  broadcastTabEvent({ type: 'VAULT_UPDATED', fingerprint: validFingerprint });
}

export interface SerializedContactBackup {
  id: string;
  name: string;
  clePubChiffrementHex: string;
  clePubSignatureHex: string;
  verifiedOutOfBand: boolean;
  verifiedAt?: string;
}

export interface VaultBackupSnapshot {
  contacts: SerializedContactBackup[];
  messages: VaultEntry[];
  fichiers: VaultEntry[];
  vus: SeenMessageRecord[];
}

export async function exportVaultSnapshotWithoutBlobs(
  identityFingerprint: string,
  explicitVaultKey?: Uint8Array
): Promise<VaultBackupSnapshot> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  return withTabLock(`verrou-vault-v2-${validFingerprint}`, async () => {
    const sodium = await getSodium();
    const db = await openVaultV2Db(validFingerprint);
    const [rawContacts, rawMessages, rawFiles, rawVus] = await Promise.all([
      db.getAll('contacts'),
      db.getAll('messages'),
      db.getAll('fichiers'),
      db.getAll('vus')
    ]);

    const contacts: SerializedContactBackup[] = [];
    for (const row of rawContacts) {
      const decrypted = await decryptVaultPayload<{
        id: string;
        name: string;
        clePubChiffrementHex: string;
        clePubSignatureHex: string;
        verifiedOutOfBand?: boolean;
        verifiedAt?: string;
      }>('contact', validFingerprint, row, explicitVaultKey);
      const pkBox = sodium.from_hex(decrypted.clePubChiffrementHex);
      const pkSign = sodium.from_hex(decrypted.clePubSignatureHex);
      if (
        pkBox.length !== sodium.crypto_box_PUBLICKEYBYTES ||
        pkSign.length !== sodium.crypto_sign_PUBLICKEYBYTES
      ) {
        throw new Error(`Clés invalides dans le contact « ${decrypted.name} ».`);
      }
      contacts.push({
        id: decrypted.id,
        name: decrypted.name,
        clePubChiffrementHex: decrypted.clePubChiffrementHex,
        clePubSignatureHex: decrypted.clePubSignatureHex,
        verifiedOutOfBand: Boolean(decrypted.verifiedOutOfBand),
        ...(decrypted.verifiedAt ? { verifiedAt: decrypted.verifiedAt } : {})
      });
    }

    const messages: VaultEntry[] = [];
    for (const row of rawMessages) {
      messages.push(
        await decryptVaultPayload<VaultEntry>('message', validFingerprint, row, explicitVaultKey)
      );
    }

    const fichiers: VaultEntry[] = [];
    for (const row of rawFiles) {
      fichiers.push(
        await decryptVaultPayload<VaultEntry>('fichier', validFingerprint, row, explicitVaultKey)
      );
    }

    const vus: SeenMessageRecord[] = [];
    for (const row of rawVus) {
      vus.push(
        await decryptVaultPayload<SeenMessageRecord>('vu', validFingerprint, row, explicitVaultKey)
      );
    }

    return { contacts, messages, fichiers, vus };
  });
}

export async function unwrapFileKeyForBackup(
  identityFingerprint: string,
  entry: VaultEntry,
  explicitFilesKey?: Uint8Array
): Promise<Uint8Array> {
  if (!entry.chunked || !entry.wrappedFileKey) {
    throw new Error('Entrée fichier sans clé de blocs.');
  }
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const sodium = await getSodium();
  const filesKey = explicitFilesKey ?? getActiveFilesKey();
  return decryptRawWithKey(
    filesKey,
    `filekey|${validFingerprint}|${entry.id}|2`,
    sodium.from_hex(entry.wrappedFileKey.nonceHex),
    sodium.from_hex(entry.wrappedFileKey.ciphertextHex),
    'clé de fichier VLKFILES'
  );
}

export async function readDecryptedVaultChunk(
  identityFingerprint: string,
  entry: VaultEntry,
  chunkIndex: number,
  cleFichier: Uint8Array
): Promise<Uint8Array> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const blockNamespace = entry.blockAadFingerprint
    ? assertValidFingerprint(entry.blockAadFingerprint)
    : validFingerprint;
  const db = await openVaultV2Db(validFingerprint);
  const blockId = `${entry.id}:${chunkIndex}`;
  const record = await db.get('blocs', blockId);
  if (!record || record.version !== 2) {
    throw new Error(`Bloc chiffré manquant dans le coffre (${blockId}).`);
  }
  return decryptRawWithKey(
    cleFichier,
    `bloc|${blockNamespace}|${entry.id}|${chunkIndex}|2`,
    record.nonce,
    record.ciphertext,
    `bloc ${chunkIndex}`
  );
}

export async function restoreVaultFromSnapshot(options: {
  identityFingerprint: string;
  snapshot: VaultBackupSnapshot;
  readChunk: (entry: VaultEntry, chunkIndex: number) => Promise<Uint8Array>;
  explicitVaultKey?: Uint8Array;
  explicitFilesKey?: Uint8Array;
}): Promise<void> {
  const validFingerprint = assertValidFingerprint(options.identityFingerprint);
  await withTabLock(`verrou-vault-v2-${validFingerprint}`, async () => {
    const sodium = await getSodium();
    const filesKey = options.explicitFilesKey ?? getActiveFilesKey();
    const db = await openVaultV2Db(validFingerprint);

    // Clear target stores cleanly before restoring full snapshot
    const clearTx = db.transaction(
      ['contacts', 'messages', 'fichiers', 'blocs', 'vus'],
      'readwrite'
    );
    await Promise.all([
      clearTx.objectStore('contacts').clear(),
      clearTx.objectStore('messages').clear(),
      clearTx.objectStore('fichiers').clear(),
      clearTx.objectStore('blocs').clear(),
      clearTx.objectStore('vus').clear()
    ]);
    await clearTx.done;

    const nowIso = new Date().toISOString();
    await db.put('meta', { key: 'contactsMigratedFromV1', value: true, updatedAt: nowIso });
    await db.put('meta', { key: VAULT_MIGRATION_META_KEY, value: true, updatedAt: nowIso });

    for (const contact of options.snapshot.contacts) {
      const payload = {
        id: contact.id,
        name: contact.name,
        clePubChiffrementHex: contact.clePubChiffrementHex,
        clePubSignatureHex: contact.clePubSignatureHex,
        createdAt: nowIso,
        verifiedOutOfBand: Boolean(contact.verifiedOutOfBand),
        ...(contact.verifiedAt ? { verifiedAt: contact.verifiedAt } : {})
      };
      const encrypted = await encryptVaultPayload(
        'contact',
        validFingerprint,
        contact.id,
        payload,
        options.explicitVaultKey
      );
      await db.put('contacts', encrypted);
    }

    for (const msg of options.snapshot.messages) {
      const encrypted = await encryptVaultPayload(
        'message',
        validFingerprint,
        msg.id,
        msg,
        options.explicitVaultKey
      );
      await db.put('messages', encrypted);
    }

    for (const seen of options.snapshot.vus) {
      const normalizedMsgId = seen.msgId.trim().toLowerCase();
      const encrypted = await encryptVaultPayload(
        'vu',
        validFingerprint,
        normalizedMsgId,
        { ...seen, msgId: normalizedMsgId },
        options.explicitVaultKey
      );
      await db.put('vus', encrypted);
    }

    for (const fileEntry of options.snapshot.fichiers) {
      if (fileEntry.chunked && typeof fileEntry.chunkCount === 'number' && fileEntry.chunkCount > 0) {
        const cleFichier = sodium.randombytes_buf(32);
        try {
          for (let i = 0; i < fileEntry.chunkCount; i += 1) {
            const plainChunk = await options.readChunk(fileEntry, i);
            try {
              const encryptedBlock = await encryptRawWithKey(
                cleFichier,
                `bloc|${validFingerprint}|${fileEntry.id}|${i}|2`,
                plainChunk
              );
              await db.put('blocs', {
                id: `${fileEntry.id}:${i}`,
                type: 'bloc',
                version: 2,
                nonce: encryptedBlock.nonce,
                ciphertext: encryptedBlock.ciphertext
              });
            } finally {
              sodium.memzero(plainChunk);
            }
          }

          const wrapped = await encryptRawWithKey(
            filesKey,
            `filekey|${validFingerprint}|${fileEntry.id}|2`,
            cleFichier
          );
          const restoredEntry: VaultEntry = {
            ...fileEntry,
            blockAadFingerprint: validFingerprint,
            wrappedFileKey: {
              nonceHex: sodium.to_hex(wrapped.nonce),
              ciphertextHex: sodium.to_hex(wrapped.ciphertext)
            }
          };
          const encryptedEntry = await encryptVaultPayload(
            'fichier',
            validFingerprint,
            restoredEntry.id,
            restoredEntry,
            options.explicitVaultKey
          );
          await db.put('fichiers', encryptedEntry);
        } finally {
          sodium.memzero(cleFichier);
        }
      } else {
        const encryptedEntry = await encryptVaultPayload(
          'fichier',
          validFingerprint,
          fileEntry.id,
          fileEntry,
          options.explicitVaultKey
        );
        await db.put('fichiers', encryptedEntry);
      }
    }
  });

  broadcastTabEvent({ type: 'CONTACTS_UPDATED', fingerprint: validFingerprint });
  broadcastTabEvent({ type: 'VAULT_UPDATED', fingerprint: validFingerprint });
}

/**
 * Migration B-5 lors d'une rotation d'identité après vol :
 * - Re-chiffre contacts, messages, fichiers et vus avec newVaultKey
 * - Ré-enveloppe chaque cleFichier sous newFilesKey SANS toucher ni re-chiffrer les blocs !
 */
export async function migrateVaultOnIdentityRotation(options: {
  oldEmpreinte: string;
  newEmpreinte: string;
  oldVaultKey: Uint8Array;
  oldFilesKey: Uint8Array;
  newVaultKey: Uint8Array;
  newFilesKey: Uint8Array;
}): Promise<{ migratedFilesCount: number; copiedBlocksCount: number }> {
  const validOld = assertValidFingerprint(options.oldEmpreinte);
  const validNew = assertValidFingerprint(options.newEmpreinte);
  if (validOld === validNew) {
    throw new Error('La nouvelle empreinte doit être distincte de l’ancienne.');
  }

  let migratedFilesCount = 0;
  let copiedBlocksCount = 0;

  await withTabLock(`verrou-vault-v2-${validNew}`, async () => {
    const sodium = await getSodium();
    const oldDb = await openVaultV2Db(validOld);
    const newDb = await openVaultV2Db(validNew);

    const [rawContacts, rawMessages, rawFiles, rawVus] = await Promise.all([
      oldDb.getAll('contacts'),
      oldDb.getAll('messages'),
      oldDb.getAll('fichiers'),
      oldDb.getAll('vus')
    ]);

    const nowIso = new Date().toISOString();
    await newDb.put('meta', { key: 'contactsMigratedFromV1', value: true, updatedAt: nowIso });
    await newDb.put('meta', { key: VAULT_MIGRATION_META_KEY, value: true, updatedAt: nowIso });

    for (const row of rawContacts) {
      const payload = await decryptVaultPayload<Record<string, unknown>>(
        'contact',
        validOld,
        row,
        options.oldVaultKey
      );
      const encrypted = await encryptVaultPayload(
        'contact',
        validNew,
        row.id,
        payload,
        options.newVaultKey
      );
      await newDb.put('contacts', encrypted);
    }

    for (const row of rawMessages) {
      const entry = await decryptVaultPayload<VaultEntry>(
        'message',
        validOld,
        row,
        options.oldVaultKey
      );
      const encrypted = await encryptVaultPayload(
        'message',
        validNew,
        entry.id,
        entry,
        options.newVaultKey
      );
      await newDb.put('messages', encrypted);
    }

    for (const row of rawVus) {
      const seen = await decryptVaultPayload<SeenMessageRecord>(
        'vu',
        validOld,
        row,
        options.oldVaultKey
      );
      const encrypted = await encryptVaultPayload(
        'vu',
        validNew,
        row.id,
        seen,
        options.newVaultKey
      );
      await newDb.put('vus', encrypted);
    }

    for (const row of rawFiles) {
      const entry = await decryptVaultPayload<VaultEntry>(
        'fichier',
        validOld,
        row,
        options.oldVaultKey
      );
      let rotatedEntry: VaultEntry = entry;

      if (entry.chunked && entry.wrappedFileKey && typeof entry.chunkCount === 'number') {
        // 1. Copier les blocs chiffrés octet pour octet SANS déchiffrement ni re-chiffrement
        for (let i = 0; i < entry.chunkCount; i += 1) {
          const blockId = `${entry.id}:${i}`;
          const encryptedBlock = await oldDb.get('blocs', blockId);
          if (!encryptedBlock) {
            throw new Error(`Bloc manquant lors de la rotation (${blockId}).`);
          }
          await newDb.put('blocs', encryptedBlock);
          copiedBlocksCount += 1;
        }

        // 2. Dé-envelopper cleFichier avec oldFilesKey et ré-envelopper avec newFilesKey
        const cleFichier = await decryptRawWithKey(
          options.oldFilesKey,
          `filekey|${validOld}|${entry.id}|2`,
          sodium.from_hex(entry.wrappedFileKey.nonceHex),
          sodium.from_hex(entry.wrappedFileKey.ciphertextHex),
          'migration clé fichier'
        );
        try {
          const rewrapped = await encryptRawWithKey(
            options.newFilesKey,
            `filekey|${validNew}|${entry.id}|2`,
            cleFichier
          );
          rotatedEntry = {
            ...entry,
            blockAadFingerprint: entry.blockAadFingerprint ?? validOld,
            wrappedFileKey: {
              nonceHex: sodium.to_hex(rewrapped.nonce),
              ciphertextHex: sodium.to_hex(rewrapped.ciphertext)
            }
          };
        } finally {
          sodium.memzero(cleFichier);
        }
      }

      const encryptedFile = await encryptVaultPayload(
        'fichier',
        validNew,
        rotatedEntry.id,
        rotatedEntry,
        options.newVaultKey
      );
      await newDb.put('fichiers', encryptedFile);
      migratedFilesCount += 1;
    }
  });

  broadcastTabEvent({ type: 'CONTACTS_UPDATED', fingerprint: validNew });
  broadcastTabEvent({ type: 'VAULT_UPDATED', fingerprint: validNew });
  return { migratedFilesCount, copiedBlocksCount };
}
