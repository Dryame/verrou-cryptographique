import {
  entropyToMnemonic,
  mnemonicToEntropy,
  validateMnemonic
} from '@scure/bip39';
import { wordlist as englishWordlist } from '@scure/bip39/wordlists/english.js';
import { wordlist as frenchWordlist } from '@scure/bip39/wordlists/french.js';
import { getSodium } from './sodium';
import { assertValidFingerprint, openVaultV2Db } from './vaultDatabaseV2';

export interface BackupSubkeys {
  backupId: string;
  vlkbkenc: Uint8Array;
  vlkbkloc: Uint8Array;
  vlkbksigSeed: Uint8Array;
  bkSignPubKey: Uint8Array;
  bkSignPrivKey: Uint8Array;
  bkSignPubHex: string;
  vlkbkfil: Uint8Array;
}

export interface GeneratedRecoveryKit {
  mnemonic: string;
  words: string[];
  checkIndices: [number, number, number];
  subkeys: BackupSubkeys;
  wipe: () => void;
}

export interface NonSecretBackupProfileMeta {
  backupId: string;
  bkSignPubHex: string;
  kitConfirmedAt: string;
  lastBackupSeq: number;
  lastBackupAt?: string;
  lastRemoteBackupAt?: string;
}

const BACKUP_PROFILE_META_KEY = 'backupProfileMeta';

export function normalizeBip39Mnemonic(rawMnemonic: string): string {
  return rawMnemonic
    .trim()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .normalize('NFKD');
}

function detectMnemonicWordlist(normalizedMnemonic: string): readonly string[] | null {
  if (validateMnemonic(normalizedMnemonic, frenchWordlist as unknown as string[])) {
    return frenchWordlist;
  }
  if (validateMnemonic(normalizedMnemonic, englishWordlist as unknown as string[])) {
    return englishWordlist;
  }
  return null;
}

export function isValidRecoveryMnemonic(rawMnemonic: string): boolean {
  const normalized = normalizeBip39Mnemonic(rawMnemonic);
  return detectMnemonicWordlist(normalized) !== null;
}

function pickThreeUniqueCheckIndices(sodium: Awaited<ReturnType<typeof getSodium>>): [number, number, number] {
  const indices: number[] = [];
  while (indices.length < 3) {
    const candidate = (sodium.randombytes_uniform(24) + 1);
    if (!indices.includes(candidate)) {
      indices.push(candidate);
    }
  }
  indices.sort((a, b) => a - b);
  return [indices[0], indices[1], indices[2]];
}

export function deriveBackupSubkeysFromRoot(
  rk: Uint8Array,
  sodium: Awaited<ReturnType<typeof getSodium>>
): BackupSubkeys {
  if (rk.length !== 32) {
    throw new Error('Entropie de récupération invalide (256 bits requis).');
  }
  const keyLen = sodium.crypto_kdf_KEYBYTES;
  const vlkbkenc = sodium.crypto_kdf_derive_from_key(keyLen, 1, 'VLKBKENC', rk);
  const vlkbkloc = sodium.crypto_kdf_derive_from_key(keyLen, 2, 'VLKBKLOC', rk);
  const vlkbksigSeed = sodium.crypto_kdf_derive_from_key(keyLen, 3, 'VLKBKSIG', rk);
  const vlkbkfil = sodium.crypto_kdf_derive_from_key(keyLen, 4, 'VLKBKFIL', rk);

  const sigPair = sodium.crypto_sign_seed_keypair(vlkbksigSeed);
  const backupIdBytes = sodium.crypto_generichash(
    32,
    sodium.from_string('VERROU-BACKUP-ID-V1'),
    vlkbkloc
  );
  const backupId = sodium.to_hex(backupIdBytes).toLowerCase();
  sodium.memzero(backupIdBytes);

  return {
    backupId,
    vlkbkenc,
    vlkbkloc,
    vlkbksigSeed,
    bkSignPubKey: sigPair.publicKey,
    bkSignPrivKey: sigPair.privateKey,
    bkSignPubHex: sodium.to_hex(sigPair.publicKey).toLowerCase(),
    vlkbkfil
  };
}

export function wipeBackupSubkeys(
  subkeys: BackupSubkeys,
  sodium?: Awaited<ReturnType<typeof getSodium>> | null
): void {
  const zero = (buf: Uint8Array | undefined) => {
    if (!buf || buf.byteLength === 0) return;
    try {
      if (sodium) {
        sodium.memzero(buf);
        return;
      }
    } catch {
      // Fallback
    }
    buf.fill(0);
  };
  zero(subkeys.vlkbkenc);
  zero(subkeys.vlkbkloc);
  zero(subkeys.vlkbksigSeed);
  zero(subkeys.bkSignPrivKey);
  zero(subkeys.vlkbkfil);
}

export async function generateRecoveryKit(): Promise<GeneratedRecoveryKit> {
  const sodium = await getSodium();
  const rk = sodium.randombytes_buf(32);
  try {
    const mnemonic = entropyToMnemonic(rk, frenchWordlist as unknown as string[]);
    const words = mnemonic.split(' ');
    if (words.length !== 24) {
      throw new Error('Génération de la phrase de récupération impossible (24 mots requis).');
    }
    const subkeys = deriveBackupSubkeysFromRoot(rk, sodium);
    const checkIndices = pickThreeUniqueCheckIndices(sodium);
    return {
      mnemonic,
      words,
      checkIndices,
      subkeys,
      wipe: () => {
        wipeBackupSubkeys(subkeys, sodium);
      }
    };
  } finally {
    sodium.memzero(rk);
  }
}

export async function deriveBackupKeysFromMnemonic(rawMnemonic: string): Promise<BackupSubkeys> {
  const normalized = normalizeBip39Mnemonic(rawMnemonic);
  const wordlist = detectMnemonicWordlist(normalized);
  if (!wordlist) {
    throw new Error(
      'Phrase de récupération invalide : vérifiez les 24 mots (orthographe et ordre).'
    );
  }
  const sodium = await getSodium();
  const entropy = mnemonicToEntropy(normalized, wordlist as string[]);
  if (entropy.length !== 32) {
    entropy.fill(0);
    throw new Error('La phrase de récupération doit contenir 24 mots (256 bits).');
  }
  try {
    return deriveBackupSubkeysFromRoot(entropy, sodium);
  } finally {
    sodium.memzero(entropy);
  }
}

export function verifyThreeChallengeWords(
  expectedWords: readonly string[],
  checkIndices: readonly [number, number, number],
  enteredWords: readonly [string, string, string]
): boolean {
  if (expectedWords.length !== 24) return false;
  for (let i = 0; i < 3; i += 1) {
    const wordIdx = checkIndices[i] - 1;
    if (wordIdx < 0 || wordIdx >= 24) return false;
    const expected = normalizeBip39Mnemonic(expectedWords[wordIdx]);
    const entered = normalizeBip39Mnemonic(enteredWords[i] ?? '');
    if (!entered || expected !== entered) {
      return false;
    }
  }
  return true;
}

export async function verifyKitDryRun(
  rawMnemonic: string,
  expectedBackupId: string,
  expectedBkSignPubHex: string
): Promise<{ valid: boolean; derivedBackupId: string; derivedPubHex: string }> {
  const sodium = await getSodium();
  const derived = await deriveBackupKeysFromMnemonic(rawMnemonic);
  try {
    const idOk = derived.backupId.toLowerCase() === expectedBackupId.trim().toLowerCase();
    const pubOk = derived.bkSignPubHex.toLowerCase() === expectedBkSignPubHex.trim().toLowerCase();
    return {
      valid: idOk && pubOk,
      derivedBackupId: derived.backupId,
      derivedPubHex: derived.bkSignPubHex
    };
  } finally {
    wipeBackupSubkeys(derived, sodium);
  }
}

export async function storeNonSecretBackupProfileMeta(
  identityFingerprint: string,
  meta: NonSecretBackupProfileMeta
): Promise<void> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const db = await openVaultV2Db(validFingerprint);
  const sanitized: NonSecretBackupProfileMeta = {
    backupId: meta.backupId.trim().toLowerCase(),
    bkSignPubHex: meta.bkSignPubHex.trim().toLowerCase(),
    kitConfirmedAt: meta.kitConfirmedAt,
    lastBackupSeq: Math.max(0, Math.floor(meta.lastBackupSeq)),
    ...(meta.lastBackupAt ? { lastBackupAt: meta.lastBackupAt } : {}),
    ...(meta.lastRemoteBackupAt ? { lastRemoteBackupAt: meta.lastRemoteBackupAt } : {})
  };
  await db.put('meta', {
    key: BACKUP_PROFILE_META_KEY,
    value: sanitized,
    updatedAt: new Date().toISOString()
  });
}

export async function readNonSecretBackupProfileMeta(
  identityFingerprint: string
): Promise<NonSecretBackupProfileMeta | null> {
  const validFingerprint = assertValidFingerprint(identityFingerprint);
  const db = await openVaultV2Db(validFingerprint);
  const row = await db.get('meta', BACKUP_PROFILE_META_KEY);
  if (!row || !row.value || typeof row.value !== 'object') {
    return null;
  }
  const val = row.value as Partial<NonSecretBackupProfileMeta>;
  if (
    typeof val.backupId !== 'string' ||
    typeof val.bkSignPubHex !== 'string' ||
    typeof val.kitConfirmedAt !== 'string'
  ) {
    return null;
  }
  return {
    backupId: val.backupId,
    bkSignPubHex: val.bkSignPubHex,
    kitConfirmedAt: val.kitConfirmedAt,
    lastBackupSeq: typeof val.lastBackupSeq === 'number' ? val.lastBackupSeq : 0,
    ...(typeof val.lastBackupAt === 'string' ? { lastBackupAt: val.lastBackupAt } : {}),
    ...(typeof val.lastRemoteBackupAt === 'string'
      ? { lastRemoteBackupAt: val.lastRemoteBackupAt }
      : {})
  };
}
