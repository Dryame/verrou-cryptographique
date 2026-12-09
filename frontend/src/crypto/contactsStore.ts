import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Contact } from '../types/workspace';
import { calculerEmpreinteEtSas } from './cryptoService';
import { getSodium } from './sodium';

interface StoredContactRecord {
  id: string;
  name: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
  createdAt: string;
}

interface ContactsDatabase extends DBSchema {
  contacts: {
    key: string;
    value: StoredContactRecord;
  };
}

function openContactsDb(identityFingerprint: string): Promise<IDBPDatabase<ContactsDatabase>> {
  return openDB<ContactsDatabase>(`verrou-contacts-${identityFingerprint}`, 1, {
    upgrade(db) {
      db.createObjectStore('contacts', { keyPath: 'id' });
    }
  });
}

export async function listStoredContacts(identityFingerprint: string): Promise<Contact[]> {
  const sodium = await getSodium();
  const db = await openContactsDb(identityFingerprint);
  const rows = await db.getAll('contacts');
  const validated: Array<Contact & { _createdAt: number }> = [];

  for (const row of rows) {
    if (
      !row ||
      typeof row.id !== 'string' ||
      typeof row.name !== 'string' ||
      !(row.clePubChiffrement instanceof Uint8Array) ||
      !(row.clePubSignature instanceof Uint8Array) ||
      row.clePubChiffrement.length !== sodium.crypto_box_PUBLICKEYBYTES ||
      row.clePubSignature.length !== sodium.crypto_sign_PUBLICKEYBYTES
    ) {
      continue;
    }

    const { empreinte, sasCode } = calculerEmpreinteEtSas(
      row.clePubChiffrement,
      row.clePubSignature,
      sodium
    );

    validated.push({
      id: row.id,
      name: row.name,
      clePubChiffrement: row.clePubChiffrement,
      clePubSignature: row.clePubSignature,
      empreinte,
      sasCode,
      _createdAt: row.createdAt ? Date.parse(row.createdAt) || 0 : 0
    });
  }

  return validated
    .sort((a, b) => b._createdAt - a._createdAt)
    .map(({ _createdAt: _, ...contact }) => contact);
}

export async function saveStoredContact(identityFingerprint: string, contact: Contact): Promise<void> {
  const sodium = await getSodium();
  if (
    contact.clePubChiffrement.length !== sodium.crypto_box_PUBLICKEYBYTES ||
    contact.clePubSignature.length !== sodium.crypto_sign_PUBLICKEYBYTES
  ) {
    throw new Error('Clés publiques du contact invalides.');
  }

  const db = await openContactsDb(identityFingerprint);
  const all = await db.getAll('contacts');
  const tx = db.transaction('contacts', 'readwrite');
  for (const existing of all) {
    if (
      existing.clePubChiffrement instanceof Uint8Array &&
      existing.clePubSignature instanceof Uint8Array &&
      existing.clePubChiffrement.length === sodium.crypto_box_PUBLICKEYBYTES &&
      existing.clePubSignature.length === sodium.crypto_sign_PUBLICKEYBYTES
    ) {
      const { empreinte } = calculerEmpreinteEtSas(
        existing.clePubChiffrement,
        existing.clePubSignature,
        sodium
      );
      if (empreinte === contact.empreinte && existing.id !== contact.id) {
        await tx.store.delete(existing.id);
      }
    }
  }

  await tx.store.put({
    id: contact.id,
    name: contact.name,
    clePubChiffrement: contact.clePubChiffrement,
    clePubSignature: contact.clePubSignature,
    createdAt: new Date().toISOString()
  });
  await tx.done;
}

export async function deleteStoredContact(identityFingerprint: string, contactId: string): Promise<void> {
  const db = await openContactsDb(identityFingerprint);
  await db.delete('contacts', contactId);
}
