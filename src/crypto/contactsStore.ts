import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Contact } from '../types/workspace';
import { calculerEmpreinteEtSas, sanitizeDisplayName } from './cryptoService';
import { registerOpenDatabase } from './sessionMemory';
import { getSodium } from './sodium';
import { broadcastTabEvent, withTabLock } from './tabCoordination';
import {
  assertValidFingerprint,
  decryptVaultPayload,
  encryptVaultPayload,
  legacyDatabaseExists,
  openVaultV2Db
} from './vaultDatabaseV2';

interface LegacyContactRecord {
  id: string;
  name: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
  createdAt: string;
}

interface LegacyContactsDatabase extends DBSchema {
  contacts: {
    key: string;
    value: LegacyContactRecord;
  };
}

interface EncryptedContactPayload {
  id: string;
  name: string;
  clePubChiffrementHex: string;
  clePubSignatureHex: string;
  createdAt: string;
  verifiedOutOfBand: boolean;
  verifiedAt?: string;
}

const CONTACTS_MIGRATION_META_KEY = 'contactsMigratedFromV1';

function buildContactPayload(
  contact: Contact,
  createdAt: string,
  sodium: Awaited<ReturnType<typeof getSodium>>
): EncryptedContactPayload {
  const safeName = sanitizeDisplayName(contact.name) || 'Correspondant';
  return {
    id: contact.id,
    name: safeName,
    clePubChiffrementHex: sodium.to_hex(contact.clePubChiffrement),
    clePubSignatureHex: sodium.to_hex(contact.clePubSignature),
    createdAt,
    verifiedOutOfBand: Boolean(contact.verifiedOutOfBand),
    ...(contact.verifiedAt ? { verifiedAt: contact.verifiedAt } : {})
  };
}

function hydrateContact(
  payload: EncryptedContactPayload,
  sodium: Awaited<ReturnType<typeof getSodium>>
): Contact & { _createdAt: number } {
  if (
    !payload ||
    typeof payload.id !== 'string' ||
    typeof payload.name !== 'string' ||
    typeof payload.clePubChiffrementHex !== 'string' ||
    typeof payload.clePubSignatureHex !== 'string'
  ) {
    throw new Error('Enregistrement contact chiffré invalide ou incomplet.');
  }

  const clePubChiffrement = sodium.from_hex(payload.clePubChiffrementHex);
  const clePubSignature = sodium.from_hex(payload.clePubSignatureHex);
  if (
    clePubChiffrement.length !== sodium.crypto_box_PUBLICKEYBYTES ||
    clePubSignature.length !== sodium.crypto_sign_PUBLICKEYBYTES
  ) {
    throw new Error(`Clés publiques corrompues pour le contact « ${payload.name} ».`);
  }

  const { empreinte, sasCode } = calculerEmpreinteEtSas(
    clePubChiffrement,
    clePubSignature,
    sodium
  );

  return {
    id: payload.id,
    name: sanitizeDisplayName(payload.name) || 'Correspondant',
    clePubChiffrement,
    clePubSignature,
    empreinte,
    sasCode,
    verifiedOutOfBand: Boolean(payload.verifiedOutOfBand),
    verifiedAt: payload.verifiedAt,
    _createdAt: payload.createdAt ? Date.parse(payload.createdAt) || 0 : 0
  };
}

function stripCreatedAt(row: Contact & { _createdAt: number }): Contact {
  return {
    id: row.id,
    name: row.name,
    clePubChiffrement: row.clePubChiffrement,
    clePubSignature: row.clePubSignature,
    empreinte: row.empreinte,
    sasCode: row.sasCode,
    verifiedOutOfBand: row.verifiedOutOfBand,
    verifiedAt: row.verifiedAt
  };
}

async function migrateLegacyContactsIfNeededUnlocked(
  validFingerprint: string,
  vaultKey?: Uint8Array
): Promise<void> {
  const v2Db = await openVaultV2Db(validFingerprint);
  const marker = await v2Db.get('meta', CONTACTS_MIGRATION_META_KEY);
  if (marker?.value === true) {
    return;
  }

  const legacyDbName = `verrou-contacts-${validFingerprint}`;
  const hasLegacy = await legacyDatabaseExists(legacyDbName);
  if (!hasLegacy) {
    await v2Db.put('meta', {
      key: CONTACTS_MIGRATION_META_KEY,
      value: true,
      updatedAt: new Date().toISOString()
    });
    return;
  }

  const sodium = await getSodium();
  const legacyDb: IDBPDatabase<LegacyContactsDatabase> = registerOpenDatabase(
    await openDB<LegacyContactsDatabase>(legacyDbName, 1)
  );
  if (!legacyDb.objectStoreNames.contains('contacts')) {
    await v2Db.put('meta', {
      key: CONTACTS_MIGRATION_META_KEY,
      value: true,
      updatedAt: new Date().toISOString()
    });
    return;
  }

  const legacyRows = await legacyDb.getAll('contacts');
  for (const row of legacyRows) {
    if (
      !row ||
      typeof row.id !== 'string' ||
      typeof row.name !== 'string' ||
      !(row.clePubChiffrement instanceof Uint8Array) ||
      !(row.clePubSignature instanceof Uint8Array) ||
      row.clePubChiffrement.length !== sodium.crypto_box_PUBLICKEYBYTES ||
      row.clePubSignature.length !== sodium.crypto_sign_PUBLICKEYBYTES
    ) {
      throw new Error('Un contact historique enregistré est endommagé et ne peut pas être migré.');
    }

    const existing = await v2Db.get('contacts', row.id);
    if (existing) continue;

    const payload: EncryptedContactPayload = {
      id: row.id,
      name: sanitizeDisplayName(row.name) || 'Correspondant',
      clePubChiffrementHex: sodium.to_hex(row.clePubChiffrement),
      clePubSignatureHex: sodium.to_hex(row.clePubSignature),
      createdAt: row.createdAt || new Date().toISOString(),
      verifiedOutOfBand: false
    };
    const encrypted = await encryptVaultPayload(
      'contact',
      validFingerprint,
      row.id,
      payload,
      vaultKey
    );
    await v2Db.put('contacts', encrypted);

    const readBack = await v2Db.get('contacts', row.id);
    if (!readBack) {
      throw new Error(`Échec de relecture après migration du contact « ${row.name} ».`);
    }
    await decryptVaultPayload<EncryptedContactPayload>(
      'contact',
      validFingerprint,
      readBack,
      vaultKey
    );
  }

  await v2Db.put('meta', {
    key: CONTACTS_MIGRATION_META_KEY,
    value: true,
    updatedAt: new Date().toISOString()
  });
}

async function listStoredContactsUnlocked(
  validFingerprint: string,
  vaultKey?: Uint8Array
): Promise<Contact[]> {
  await migrateLegacyContactsIfNeededUnlocked(validFingerprint, vaultKey);

  const sodium = await getSodium();
  const db = await openVaultV2Db(validFingerprint);
  const rows = await db.getAll('contacts');
  const validated: Array<Contact & { _createdAt: number }> = [];

  for (const row of rows) {
    const payload = await decryptVaultPayload<EncryptedContactPayload>(
      'contact',
      validFingerprint,
      row,
      vaultKey
    );
    validated.push(hydrateContact(payload, sodium));
  }

  return validated
    .sort((a, b) => b._createdAt - a._createdAt)
    .map(stripCreatedAt);
}

export async function listStoredContacts(
  identityFingerprint: string,
  vaultKey?: Uint8Array
): Promise<Contact[]> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  return withTabLock(`verrou-vault-v2-${validFingerprint}`, () =>
    listStoredContactsUnlocked(validFingerprint, vaultKey)
  );
}

export async function saveStoredContact(
  identityFingerprint: string,
  contact: Contact,
  vaultKey?: Uint8Array
): Promise<Contact> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const saved = await withTabLock(`verrou-vault-v2-${validFingerprint}`, async () => {
    const sodium = await getSodium();
    if (
      contact.clePubChiffrement.length !== sodium.crypto_box_PUBLICKEYBYTES ||
      contact.clePubSignature.length !== sodium.crypto_sign_PUBLICKEYBYTES
    ) {
      throw new Error('Clés publiques du contact invalides.');
    }

    const existingContacts = await listStoredContactsUnlocked(validFingerprint, vaultKey);
    const db = await openVaultV2Db(validFingerprint);
    for (const existing of existingContacts) {
      if (existing.empreinte === contact.empreinte && existing.id !== contact.id) {
        await db.delete('contacts', existing.id);
      }
    }

    const matchedExisting = existingContacts.find(c => c.empreinte === contact.empreinte);
    const normalizedContact: Contact = {
      ...contact,
      name: sanitizeDisplayName(contact.name) || 'Correspondant',
      verifiedOutOfBand:
        contact.verifiedOutOfBand ?? matchedExisting?.verifiedOutOfBand ?? false,
      verifiedAt: contact.verifiedAt ?? matchedExisting?.verifiedAt
    };

    const payload = buildContactPayload(normalizedContact, new Date().toISOString(), sodium);
    const encrypted = await encryptVaultPayload(
      'contact',
      validFingerprint,
      normalizedContact.id,
      payload,
      vaultKey
    );
    await db.put('contacts', encrypted);

    const verifyRecord = await db.get('contacts', normalizedContact.id);
    if (!verifyRecord) {
      throw new Error('Échec de persistance : le contact chiffré n’a pas été relu en base.');
    }
    const decryptedVerify = await decryptVaultPayload<EncryptedContactPayload>(
      'contact',
      validFingerprint,
      verifyRecord,
      vaultKey
    );
    return stripCreatedAt(hydrateContact(decryptedVerify, sodium));
  });

  broadcastTabEvent({ type: 'CONTACTS_UPDATED', fingerprint: validFingerprint });
  return saved;
}

export async function setContactOutOfBandVerified(
  identityFingerprint: string,
  contactId: string,
  verified: boolean,
  vaultKey?: Uint8Array
): Promise<Contact> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const updated = await withTabLock(`verrou-vault-v2-${validFingerprint}`, async () => {
    const sodium = await getSodium();
    const db = await openVaultV2Db(validFingerprint);
    const record = await db.get('contacts', contactId);
    if (!record) {
      throw new Error('Contact introuvable dans le coffre.');
    }

    const existingPayload = await decryptVaultPayload<EncryptedContactPayload>(
      'contact',
      validFingerprint,
      record,
      vaultKey
    );
    const updatedPayload: EncryptedContactPayload = {
      ...existingPayload,
      verifiedOutOfBand: verified,
      verifiedAt: verified ? new Date().toISOString() : undefined
    };

    const encrypted = await encryptVaultPayload(
      'contact',
      validFingerprint,
      contactId,
      updatedPayload,
      vaultKey
    );
    await db.put('contacts', encrypted);

    const verifyRecord = await db.get('contacts', contactId);
    if (!verifyRecord) {
      throw new Error('Échec de relecture lors de la mise à jour du statut de vérification.');
    }
    const decryptedVerify = await decryptVaultPayload<EncryptedContactPayload>(
      'contact',
      validFingerprint,
      verifyRecord,
      vaultKey
    );
    return stripCreatedAt(hydrateContact(decryptedVerify, sodium));
  });

  broadcastTabEvent({ type: 'CONTACTS_UPDATED', fingerprint: validFingerprint });
  return updated;
}

export async function deleteStoredContact(
  identityFingerprint: string,
  contactId: string
): Promise<void> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  await withTabLock(`verrou-vault-v2-${validFingerprint}`, async () => {
    const db = await openVaultV2Db(validFingerprint);
    await db.delete('contacts', contactId);
  });
  broadcastTabEvent({ type: 'CONTACTS_UPDATED', fingerprint: validFingerprint });
}
