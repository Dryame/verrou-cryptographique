import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  getActiveKdfDiagnostics,
  getActiveVaultKey,
  registerOpenDatabase,
  type StorageKdfDiagnostics
} from './sessionMemory';
import { getSodium } from './sodium';

export const FINGERPRINT_HEX_REGEX = /^[0-9a-f]{64}$/;

export type VaultRecordType = 'contact' | 'message' | 'fichier' | 'bloc' | 'vu' | 'meta';

export interface EncryptedVaultRecord {
  id: string;
  type: VaultRecordType;
  version: 2;
  nonce: Uint8Array;
  ciphertext: Uint8Array;
}

export interface VaultMetaRecord {
  key: string;
  value: unknown;
  updatedAt: string;
}

export interface VaultV2Database extends DBSchema {
  contacts: {
    key: string;
    value: EncryptedVaultRecord;
  };
  messages: {
    key: string;
    value: EncryptedVaultRecord;
  };
  fichiers: {
    key: string;
    value: EncryptedVaultRecord;
  };
  blocs: {
    key: string;
    value: EncryptedVaultRecord;
  };
  vus: {
    key: string;
    value: EncryptedVaultRecord;
  };
  meta: {
    key: string;
    value: VaultMetaRecord;
  };
}

export interface StorageDiagnosticsSnapshot {
  fingerprint: string;
  persistSupported: boolean;
  persisted: boolean | null;
  usageBytes: number | null;
  quotaBytes: number | null;
  kdf: StorageKdfDiagnostics | null;
  counts: {
    contacts: number;
    messages: number;
    fichiers: number;
    blocs: number;
    vus: number;
    meta: number;
  };
  checkedAt: string;
}

export function assertValidFingerprint(identityFingerprint: string): string {
  if (!FINGERPRINT_HEX_REGEX.test(identityFingerprint)) {
    throw new Error(
      'Empreinte d’identité invalide : format hexadécimal de 64 caractères minuscules requis.'
    );
  }
  return identityFingerprint;
}

export async function openVaultV2Db(
  identityFingerprint: string
): Promise<IDBPDatabase<VaultV2Database>> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const db = await openDB<VaultV2Database>(`verrou-vault-v2-${validFingerprint}`, 2, {
    upgrade(upgradeDb) {
      if (!upgradeDb.objectStoreNames.contains('contacts')) {
        upgradeDb.createObjectStore('contacts', { keyPath: 'id' });
      }
      if (!upgradeDb.objectStoreNames.contains('messages')) {
        upgradeDb.createObjectStore('messages', { keyPath: 'id' });
      }
      if (!upgradeDb.objectStoreNames.contains('fichiers')) {
        upgradeDb.createObjectStore('fichiers', { keyPath: 'id' });
      }
      if (!upgradeDb.objectStoreNames.contains('blocs')) {
        upgradeDb.createObjectStore('blocs', { keyPath: 'id' });
      }
      if (!upgradeDb.objectStoreNames.contains('vus')) {
        upgradeDb.createObjectStore('vus', { keyPath: 'id' });
      }
      if (!upgradeDb.objectStoreNames.contains('meta')) {
        upgradeDb.createObjectStore('meta', { keyPath: 'key' });
      }
    }
  });
  return registerOpenDatabase(db);
}

function buildRecordAad(
  type: VaultRecordType,
  empreinte: string,
  id: string,
  version = 2
): string {
  return `${type}|${empreinte}|${id}|${version}`;
}

export async function encryptVaultPayload<T>(
  type: VaultRecordType,
  identityFingerprint: string,
  id: string,
  payload: T,
  explicitVaultKey?: Uint8Array
): Promise<EncryptedVaultRecord> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const vaultKey = explicitVaultKey ?? getActiveVaultKey();
  if (vaultKey.length !== 32) {
    throw new Error('Clé de chiffrement du coffre invalide.');
  }

  const sodium = await getSodium();
  const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
  const aad = sodium.from_string(buildRecordAad(type, validFingerprint, id, 2));
  const plainBytes = sodium.from_string(JSON.stringify(payload));

  try {
    const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
      plainBytes,
      aad,
      null,
      nonce,
      vaultKey
    );
    return {
      id,
      type,
      version: 2,
      nonce,
      ciphertext
    };
  } finally {
    sodium.memzero(plainBytes);
  }
}

export async function decryptVaultPayload<T>(
  expectedType: VaultRecordType,
  identityFingerprint: string,
  record: EncryptedVaultRecord,
  explicitVaultKey?: Uint8Array
): Promise<T> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const vaultKey = explicitVaultKey ?? getActiveVaultKey();
  if (
    !record ||
    typeof record.id !== 'string' ||
    record.version !== 2 ||
    record.type !== expectedType ||
    !(record.nonce instanceof Uint8Array) ||
    !(record.ciphertext instanceof Uint8Array)
  ) {
    throw new Error(
      `Enregistrement chiffré invalide ou corrompu dans le magasin ${expectedType}.`
    );
  }

  const sodium = await getSodium();
  const aad = sodium.from_string(buildRecordAad(expectedType, validFingerprint, record.id, 2));

  let plainBytes: Uint8Array;
  try {
    plainBytes = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
      null,
      record.ciphertext,
      aad,
      record.nonce,
      vaultKey
    );
  } catch {
    throw new Error(
      `Échec du déchiffrement authentifié pour l’élément « ${record.id} » (${expectedType}) : données altérées ou clé incorrecte.`
    );
  }

  try {
    const json = sodium.to_string(plainBytes);
    return JSON.parse(json) as T;
  } catch {
    throw new Error(
      `Contenu JSON illisible après déchiffrement pour l’élément « ${record.id} » (${expectedType}).`
    );
  } finally {
    sodium.memzero(plainBytes);
  }
}

export async function legacyDatabaseExists(dbName: string): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  if (typeof indexedDB.databases === 'function') {
    try {
      const list = await indexedDB.databases();
      return list.some(item => item.name === dbName);
    } catch {
      return false;
    }
  }

  try {
    let existed = true;
    const probe = await openDB(dbName, 1, {
      upgrade(_upgradeDb, oldVersion, _newVersion, transaction) {
        if (oldVersion === 0) {
          existed = false;
          transaction.abort();
        }
      }
    });
    probe.close();
    return existed;
  } catch {
    return false;
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function inspectStorageState(
  identityFingerprint: string
): Promise<StorageDiagnosticsSnapshot> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const db = await openVaultV2Db(validFingerprint);

  let persisted: boolean | null = null;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  const persistSupported =
    typeof navigator !== 'undefined' && Boolean(navigator.storage?.persist);

  if (typeof navigator !== 'undefined' && navigator.storage) {
    if (navigator.storage.persisted) {
      try {
        persisted = await navigator.storage.persisted();
      } catch {
        persisted = null;
      }
    }
    if (navigator.storage.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        usageBytes = typeof estimate.usage === 'number' ? estimate.usage : null;
        quotaBytes = typeof estimate.quota === 'number' ? estimate.quota : null;
      } catch {
        usageBytes = null;
        quotaBytes = null;
      }
    }
  }

  const [contacts, messages, fichiers, blocs, vus, meta] = await Promise.all([
    db.count('contacts'),
    db.count('messages'),
    db.count('fichiers'),
    db.count('blocs'),
    db.count('vus'),
    db.count('meta')
  ]);

  return {
    fingerprint: validFingerprint,
    persistSupported,
    persisted,
    usageBytes,
    quotaBytes,
    kdf: getActiveKdfDiagnostics(),
    counts: { contacts, messages, fichiers, blocs, vus, meta },
    checkedAt: new Date().toISOString()
  };
}

export interface SeenMessageRecord {
  msgId: string;
  senderFingerprint: string;
  ts: number;
  status: 'complete';
  recordedAt: string;
}

export async function encryptRawWithKey(
  key: Uint8Array,
  aadString: string,
  plainBytes: Uint8Array
): Promise<{ nonce: Uint8Array; ciphertext: Uint8Array }> {
  if (key.length !== 32) {
    throw new Error('Clé cryptographique symétrique invalide (32 octets requis).');
  }
  const sodium = await getSodium();
  const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
  const aad = sodium.from_string(aadString);
  const ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
    plainBytes,
    aad,
    null,
    nonce,
    key
  );
  return { nonce, ciphertext };
}

export async function decryptRawWithKey(
  key: Uint8Array,
  aadString: string,
  nonce: Uint8Array,
  ciphertext: Uint8Array,
  contextLabel = 'enregistrement'
): Promise<Uint8Array> {
  if (key.length !== 32) {
    throw new Error('Clé cryptographique symétrique invalide (32 octets requis).');
  }
  const sodium = await getSodium();
  const aad = sodium.from_string(aadString);
  try {
    return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
      null,
      ciphertext,
      aad,
      nonce,
      key
    );
  } catch {
    throw new Error(
      `Échec du déchiffrement authentifié (${contextLabel}) : données altérées ou clé incorrecte.`
    );
  }
}

export async function assertMessageNotReplayed(
  identityFingerprint: string,
  msgId: string
): Promise<void> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const normalizedMsgId = msgId.trim().toLowerCase();
  const db = await openVaultV2Db(validFingerprint);
  const existing = await db.get('vus', normalizedMsgId);
  if (existing) {
    throw new Error(
      `Rejeu bloqué : ce message (${normalizedMsgId.slice(0, 8)}…) a déjà été reçu et traité.`
    );
  }
}

export async function commitMessageSeenAtomically(
  identityFingerprint: string,
  seen: Omit<SeenMessageRecord, 'status' | 'recordedAt'>,
  explicitVaultKey?: Uint8Array
): Promise<void> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const normalizedMsgId = seen.msgId.trim().toLowerCase();
  const payload: SeenMessageRecord = {
    msgId: normalizedMsgId,
    senderFingerprint: seen.senderFingerprint.trim().toLowerCase(),
    ts: seen.ts,
    status: 'complete',
    recordedAt: new Date().toISOString()
  };

  const encrypted = await encryptVaultPayload(
    'vu',
    validFingerprint,
    normalizedMsgId,
    payload,
    explicitVaultKey
  );

  const db = await openVaultV2Db(validFingerprint);
  const tx = db.transaction('vus', 'readwrite');
  const existing = await tx.store.get(normalizedMsgId);
  if (existing) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw new Error(
      `Rejeu bloqué : ce message (${normalizedMsgId.slice(0, 8)}…) a déjà été traité.`
    );
  }
  await tx.store.put(encrypted);
  await tx.done;

  const verify = await db.get('vus', normalizedMsgId);
  if (!verify) {
    throw new Error('Échec de persistance anti-rejeu (magasin vus).');
  }
}

export function createIndexedDbStagingAdapter(identityFingerprint: string) {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const stageId = crypto.randomUUID();
  const stagedKeys: string[] = [];

  return {
    async writeFrame(index: number, rawFrameWithLen: Uint8Array): Promise<void> {
      const db = await openVaultV2Db(validFingerprint);
      const id = `__stage__:${stageId}:${index}`;
      stagedKeys.push(id);
      await db.put('blocs', {
        id,
        type: 'bloc',
        version: 2,
        nonce: new Uint8Array(0),
        ciphertext: rawFrameWithLen
      });
    },
    async readFrame(index: number): Promise<Uint8Array> {
      const db = await openVaultV2Db(validFingerprint);
      const id = `__stage__:${stageId}:${index}`;
      const row = await db.get('blocs', id);
      if (!row || !(row.ciphertext instanceof Uint8Array)) {
        throw new Error(`Bloc temporaire manquant lors de la passe 2 (#${index}).`);
      }
      return row.ciphertext;
    },
    async cleanup(): Promise<void> {
      if (stagedKeys.length === 0) return;
      const db = await openVaultV2Db(validFingerprint);
      const tx = db.transaction('blocs', 'readwrite');
      for (const key of stagedKeys) {
        await tx.store.delete(key);
      }
      await tx.done;
      stagedKeys.length = 0;
    }
  };
}

