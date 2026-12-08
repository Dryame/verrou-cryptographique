import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type VaultCategory = 'document' | 'image' | 'text' | 'message';
export type VaultDirection = 'received' | 'sent';

export interface VaultEntryMetadata {
  createdAt?: string;
  direction?: VaultDirection;
  contactName?: string;
  contactFingerprint?: string;
  category?: VaultCategory;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  summary?: string;
}

export interface VaultEntry extends VaultEntryMetadata {
  id: string;
  ciphertext: string;
}

interface VaultDatabase extends DBSchema {
  entries: {
    key: string;
    value: VaultEntry;
  };
}

function openVault(identityFingerprint: string): Promise<IDBPDatabase<VaultDatabase>> {
  return openDB<VaultDatabase>(`verrou-vault-${identityFingerprint}`, 1, {
    upgrade(db) {
      db.createObjectStore('entries', { keyPath: 'id' });
    }
  });
}

export async function listVaultEntries(identityFingerprint: string): Promise<VaultEntry[]> {
  const db = await openVault(identityFingerprint);
  const all = await db.getAll('entries');
  return all.sort((a, b) => {
    const timeA = a.createdAt ? Date.parse(a.createdAt) : 0;
    const timeB = b.createdAt ? Date.parse(b.createdAt) : 0;
    return timeB - timeA;
  });
}

export async function saveVaultEntry(
  identityFingerprint: string,
  ciphertext: string,
  metadata: VaultEntryMetadata = {}
): Promise<{ entry: VaultEntry; created: boolean }> {
  const db = await openVault(identityFingerprint);
  const existingEntries = await db.getAll('entries');
  const existing = existingEntries.find(item => item.ciphertext === ciphertext);
  if (existing) {
    return { entry: existing, created: false };
  }

  const entry: VaultEntry = {
    id: crypto.randomUUID(),
    ciphertext,
    createdAt: metadata.createdAt ?? new Date().toISOString(),
    direction: metadata.direction ?? 'received',
    contactName: metadata.contactName,
    contactFingerprint: metadata.contactFingerprint,
    category: metadata.category ?? 'message',
    fileName: metadata.fileName,
    mimeType: metadata.mimeType,
    sizeBytes: metadata.sizeBytes,
    summary: metadata.summary
  };
  await db.add('entries', entry);
  return { entry, created: true };
}

export async function deleteVaultEntry(identityFingerprint: string, id: string): Promise<void> {
  const db = await openVault(identityFingerprint);
  await db.delete('entries', id);
}
