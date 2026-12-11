import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  calculerEmpreinteEtSas,
  creerCodeRecuperation,
  genererIdentite,
  sanitizeDisplayName,
  type ProfilLocal
} from './cryptoService';
import {
  registerOpenDatabase,
  setActiveSessionMaterial,
  verrouillerSession,
  type KdfProfile,
  type SousClesSession
} from './sessionMemory';
import { getSodium } from './sodium';
import { withTabLock } from './tabCoordination';

export { verrouillerSession };
export type { KdfProfile, SousClesSession };

interface KdfParamsV2 {
  alg: number;
  opsLimit: number;
  memLimit: number;
  profile: KdfProfile;
}

interface StoredIdentityV1 {
  formatVersion?: 1;
  username: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
  clePubRevoquation?: Uint8Array;
  recoveryAcknowledged?: boolean;
  salt: Uint8Array;
  nonce: Uint8Array;
  clesPriveesChiffrees: Uint8Array;
}

interface StoredIdentityV2 {
  formatVersion: 2;
  username: string;
  usernameNorm: string;
  kdfParams: KdfParamsV2;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
  clePubRevoquation: Uint8Array;
  recoveryAcknowledged: boolean;
  salt: Uint8Array;
  nonce: Uint8Array;
  clesPriveesChiffrees: Uint8Array;
}

type StoredIdentityRecord = StoredIdentityV1 | StoredIdentityV2;

interface VerrouDatabase extends DBSchema {
  identities: {
    key: string;
    value: StoredIdentityRecord;
  };
}

export interface UnlockedIdentityResult {
  profil: ProfilLocal;
  subkeys: SousClesSession;
  codeRecuperation?: string;
  migratedFromV1?: boolean;
}

const DATABASE_NAME = 'verrou-identities';
const DATABASE_VERSION = 2;

export function normaliserNomIdentite(rawUsername: string): string {
  return sanitizeDisplayName(rawUsername);
}

export function cleCanoniqueIdentite(rawUsername: string): string {
  return normaliserNomIdentite(rawUsername).toLocaleLowerCase('fr-FR');
}

function normaliserMotDePasse(password: string): string {
  return password.normalize('NFC');
}

async function ouvrirBase(): Promise<IDBPDatabase<VerrouDatabase>> {
  const db = await openDB<VerrouDatabase>(DATABASE_NAME, DATABASE_VERSION, {
    upgrade(upgradeDb) {
      if (!upgradeDb.objectStoreNames.contains('identities')) {
        upgradeDb.createObjectStore('identities');
      }
    }
  });
  return registerOpenDatabase(db);
}

function isWasmResourceError(error: unknown): boolean {
  if (error instanceof RangeError) return true;
  if (!(error instanceof Error)) return false;
  const msg = `${error.name} ${error.message}`.toLowerCase();
  return (
    msg.includes('out of memory') ||
    msg.includes('memory access out of bounds') ||
    msg.includes('cannot allocate') ||
    msg.includes('allocation') ||
    msg.includes('aborted') ||
    msg.includes('wasm')
  );
}

async function deriveKeyWithParams(
  pwNorm: string,
  salt: Uint8Array,
  opsLimit: number,
  memLimit: number,
  alg: number,
  sodium: Awaited<ReturnType<typeof getSodium>>
): Promise<{ key: Uint8Array; durationMs: number }> {
  const start = performance.now();
  try {
    const key = sodium.crypto_pwhash(
      sodium.crypto_aead_xchacha20poly1305_ietf_KEYBYTES,
      pwNorm,
      salt,
      opsLimit,
      memLimit,
      alg
    );
    return { key, durationMs: Math.round(performance.now() - start) };
  } catch (error) {
    if (isWasmResourceError(error)) {
      throw new Error('WASM_OOM_FALLBACK');
    }
    throw error;
  }
}

async function deriveKeyModerateWithFallback(
  pwNorm: string,
  salt: Uint8Array,
  sodium: Awaited<ReturnType<typeof getSodium>>
): Promise<{ key: Uint8Array; kdfParams: KdfParamsV2; durationMs: number }> {
  const alg = sodium.crypto_pwhash_ALG_ARGON2ID13;
  try {
    const { key, durationMs } = await deriveKeyWithParams(
      pwNorm,
      salt,
      sodium.crypto_pwhash_OPSLIMIT_MODERATE,
      sodium.crypto_pwhash_MEMLIMIT_MODERATE,
      alg,
      sodium
    );
    return {
      key,
      durationMs,
      kdfParams: {
        alg,
        opsLimit: sodium.crypto_pwhash_OPSLIMIT_MODERATE,
        memLimit: sodium.crypto_pwhash_MEMLIMIT_MODERATE,
        profile: 'moderate'
      }
    };
  } catch (error) {
    if (error instanceof Error && error.message === 'WASM_OOM_FALLBACK') {
      try {
        const { key, durationMs } = await deriveKeyWithParams(
          pwNorm,
          salt,
          sodium.crypto_pwhash_OPSLIMIT_INTERACTIVE,
          sodium.crypto_pwhash_MEMLIMIT_INTERACTIVE,
          alg,
          sodium
        );
        return {
          key,
          durationMs,
          kdfParams: {
            alg,
            opsLimit: sodium.crypto_pwhash_OPSLIMIT_INTERACTIVE,
            memLimit: sodium.crypto_pwhash_MEMLIMIT_INTERACTIVE,
            profile: 'interactive'
          }
        };
      } catch {
        throw new Error(
          'Mémoire insuffisante sur cet appareil pour exécuter la dérivation sécurisée.'
        );
      }
    }
    throw new Error('Impossible de dériver la clé maîtresse de cette identité.');
  }
}

function buildIdentityAad(
  params: {
    displayUsername: string;
    usernameNorm: string;
    kdfParams: KdfParamsV2;
    salt: Uint8Array;
    clePubChiffrement: Uint8Array;
    clePubSignature: Uint8Array;
    clePubRevoquation: Uint8Array;
    pwNorm: string;
  },
  sodium: Awaited<ReturnType<typeof getSodium>>
): Uint8Array {
  const pwDigest = sodium.crypto_generichash(
    32,
    sodium.from_string(`VERROU-IDENTITY-PW-V2\n${params.pwNorm}`),
    null
  );
  const aadObject = {
    v: 2,
    username: params.displayUsername,
    usernameNorm: params.usernameNorm,
    kdf: {
      alg: params.kdfParams.alg,
      ops: params.kdfParams.opsLimit,
      mem: params.kdfParams.memLimit,
      profile: params.kdfParams.profile
    },
    salt: sodium.to_hex(params.salt),
    pkBox: sodium.to_hex(params.clePubChiffrement),
    pkSign: sodium.to_hex(params.clePubSignature),
    pkRevoke: sodium.to_hex(params.clePubRevoquation),
    pwHash: sodium.to_hex(pwDigest)
  };
  sodium.memzero(pwDigest);
  return sodium.from_string(JSON.stringify(aadObject));
}

function verifierCoherenceCles(
  clePubChiffrement: Uint8Array,
  clePriveeChiffrement: Uint8Array,
  clePubSignature: Uint8Array,
  clePriveeSignature: Uint8Array,
  clePubRevoquation: Uint8Array,
  clePriveeRevoquationSeed: Uint8Array,
  sodium: Awaited<ReturnType<typeof getSodium>>
): void {
  const expectedBoxPk = sodium.crypto_scalarmult_base(clePriveeChiffrement);
  const expectedSignPk = sodium.crypto_sign_ed25519_sk_to_pk(clePriveeSignature);
  const expectedRevokePair = sodium.crypto_sign_seed_keypair(clePriveeRevoquationSeed);
  sodium.memzero(expectedRevokePair.privateKey);

  const boxOk =
    expectedBoxPk.length === clePubChiffrement.length &&
    sodium.memcmp(expectedBoxPk, clePubChiffrement);
  const signOk =
    expectedSignPk.length === clePubSignature.length &&
    sodium.memcmp(expectedSignPk, clePubSignature);
  const revokeOk =
    expectedRevokePair.publicKey.length === clePubRevoquation.length &&
    sodium.memcmp(expectedRevokePair.publicKey, clePubRevoquation);

  if (!boxOk || !signOk || !revokeOk) {
    throw new Error(
      'Corruption détectée : les clés publiques enregistrées ne correspondent pas aux clés privées.'
    );
  }
}

function deriverSousCles(
  cleRacine: Uint8Array,
  kdfParams: KdfParamsV2,
  durationMs: number,
  sodium: Awaited<ReturnType<typeof getSodium>>
): SousClesSession {
  const keyLen = sodium.crypto_kdf_KEYBYTES;
  return {
    cleRacine,
    cleVault: sodium.crypto_kdf_derive_from_key(keyLen, 1, 'VLKVAULT', cleRacine),
    cleIndex: sodium.crypto_kdf_derive_from_key(keyLen, 2, 'VLKINDEX', cleRacine),
    cleFiles: sodium.crypto_kdf_derive_from_key(keyLen, 3, 'VLKFILES', cleRacine),
    cleManif: sodium.crypto_kdf_derive_from_key(keyLen, 4, 'VLKMANIF', cleRacine),
    kdfProfile: kdfParams.profile,
    kdfOpsLimit: kdfParams.opsLimit,
    kdfMemLimit: kdfParams.memLimit,
    kdfDurationMs: durationMs
  };
}

function packSecretPayloadV2(
  clePriveeChiffrement: Uint8Array,
  clePriveeSignature: Uint8Array,
  clePriveeRevoquationSeed: Uint8Array,
  cleRacine: Uint8Array
): Uint8Array {
  const payload = new Uint8Array(
    clePriveeChiffrement.length +
      clePriveeSignature.length +
      clePriveeRevoquationSeed.length +
      cleRacine.length
  );
  let offset = 0;
  payload.set(clePriveeChiffrement, offset);
  offset += clePriveeChiffrement.length;
  payload.set(clePriveeSignature, offset);
  offset += clePriveeSignature.length;
  payload.set(clePriveeRevoquationSeed, offset);
  offset += clePriveeRevoquationSeed.length;
  payload.set(cleRacine, offset);
  return payload;
}

async function locateIdentityRecord(
  db: IDBPDatabase<VerrouDatabase>,
  usernameNorm: string
): Promise<{ storageKey: string; record: StoredIdentityRecord } | null> {
  const direct = await db.get('identities', usernameNorm);
  if (direct) {
    return { storageKey: usernameNorm, record: direct };
  }

  const allKeys = await db.getAllKeys('identities');
  for (const key of allKeys) {
    const record = await db.get('identities', key);
    if (!record) continue;
    const candidateNorm =
      'usernameNorm' in record && typeof record.usernameNorm === 'string'
        ? record.usernameNorm
        : cleCanoniqueIdentite(record.username);
    if (candidateNorm === usernameNorm) {
      return { storageKey: String(key), record };
    }
  }
  return null;
}

async function saveEncryptedRecordV2(
  db: IDBPDatabase<VerrouDatabase>,
  params: {
    displayUsername: string;
    usernameNorm: string;
    pwNorm: string;
    clePubChiffrement: Uint8Array;
    clePubSignature: Uint8Array;
    clePubRevoquation: Uint8Array;
    clePriveeChiffrement: Uint8Array;
    clePriveeSignature: Uint8Array;
    clePriveeRevoquationSeed: Uint8Array;
    cleRacine: Uint8Array;
    recoveryAcknowledged: boolean;
    oldStorageKeyToDelete?: string;
  },
  sodium: Awaited<ReturnType<typeof getSodium>>
): Promise<{ kdfParams: KdfParamsV2; durationMs: number }> {
  const salt = sodium.randombytes_buf(sodium.crypto_pwhash_SALTBYTES);
  const nonce = sodium.randombytes_buf(sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES);
  const { key, kdfParams, durationMs } = await deriveKeyModerateWithFallback(
    params.pwNorm,
    salt,
    sodium
  );

  const aad = buildIdentityAad(
    {
      displayUsername: params.displayUsername,
      usernameNorm: params.usernameNorm,
      kdfParams,
      salt,
      clePubChiffrement: params.clePubChiffrement,
      clePubSignature: params.clePubSignature,
      clePubRevoquation: params.clePubRevoquation,
      pwNorm: params.pwNorm
    },
    sodium
  );

  const plaintext = packSecretPayloadV2(
    params.clePriveeChiffrement,
    params.clePriveeSignature,
    params.clePriveeRevoquationSeed,
    params.cleRacine
  );

  let ciphertext: Uint8Array;
  try {
    ciphertext = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
      plaintext,
      aad,
      null,
      nonce,
      key
    );
  } finally {
    sodium.memzero(plaintext);
    sodium.memzero(key);
  }

  const recordV2: StoredIdentityV2 = {
    formatVersion: 2,
    username: params.displayUsername,
    usernameNorm: params.usernameNorm,
    kdfParams,
    clePubChiffrement: params.clePubChiffrement,
    clePubSignature: params.clePubSignature,
    clePubRevoquation: params.clePubRevoquation,
    recoveryAcknowledged: params.recoveryAcknowledged,
    salt,
    nonce,
    clesPriveesChiffrees: ciphertext
  };

  const tx = db.transaction('identities', 'readwrite');
  await tx.store.put(recordV2, params.usernameNorm);
  if (params.oldStorageKeyToDelete && params.oldStorageKeyToDelete !== params.usernameNorm) {
    await tx.store.delete(params.oldStorageKeyToDelete);
  }
  await tx.done;

  const verifyStored = await db.get('identities', params.usernameNorm);
  if (!verifyStored || verifyStored.formatVersion !== 2) {
    throw new Error('Échec de la relecture de contrôle après enregistrement de l’identité.');
  }

  return { kdfParams, durationMs };
}

export async function authentifierIdentite(
  rawUsername: string,
  password: string
): Promise<UnlockedIdentityResult> {
  const displayUsername = normaliserNomIdentite(rawUsername);
  const usernameNorm = cleCanoniqueIdentite(rawUsername);
  if (!usernameNorm) {
    throw new Error('Veuillez renseigner un nom d’utilisateur valide.');
  }

  const pwNorm = normaliserMotDePasse(password);
  return withTabLock(`verrou-identities-${usernameNorm}`, async () => {
    const sodium = await getSodium();
    const db = await ouvrirBase();
    const located = await locateIdentityRecord(db, usernameNorm);

  if (!located) {
    throw new Error(
      `Aucune identité locale trouvée pour « ${displayUsername} ». Utilisez « Créer un compte » pour générer une nouvelle identité.`
    );
  }

  const { storageKey, record } = located;
  const tailleBox = sodium.crypto_box_SECRETKEYBYTES;
  const tailleSign = sodium.crypto_sign_SECRETKEYBYTES;
  const tailleSeedRevoke = sodium.crypto_sign_SEEDBYTES;
  const tailleRacine = 32;

  if (record.formatVersion === 2) {
    let derivedKey: Uint8Array;
    let durationMs: number;
    try {
      const res = await deriveKeyWithParams(
        pwNorm,
        record.salt,
        record.kdfParams.opsLimit,
        record.kdfParams.memLimit,
        record.kdfParams.alg,
        sodium
      );
      derivedKey = res.key;
      durationMs = res.durationMs;
    } catch (error) {
      if (error instanceof Error && error.message === 'WASM_OOM_FALLBACK') {
        throw new Error(
          'Mémoire insuffisante sur cet appareil pour déverrouiller cette identité.'
        );
      }
      throw new Error('Impossible de dériver la clé de déverrouillage sur cet appareil.');
    }

    const aad = buildIdentityAad(
      {
        displayUsername: record.username,
        usernameNorm: record.usernameNorm,
        kdfParams: record.kdfParams,
        salt: record.salt,
        clePubChiffrement: record.clePubChiffrement,
        clePubSignature: record.clePubSignature,
        clePubRevoquation: record.clePubRevoquation,
        pwNorm
      },
      sodium
    );

    let plaintext: Uint8Array;
    try {
      plaintext = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
        null,
        record.clesPriveesChiffrees,
        aad,
        record.nonce,
        derivedKey
      );
    } catch {
      throw new Error(
        'Phrase secrète incorrecte ou profil local altéré : impossible de déverrouiller cette identité.'
      );
    } finally {
      sodium.memzero(derivedKey);
    }

    const expectedLen = tailleBox + tailleSign + tailleSeedRevoke + tailleRacine;
    if (plaintext.length !== expectedLen) {
      sodium.memzero(plaintext);
      throw new Error('Les clés privées enregistrées sont endommagées.');
    }

    const clePriveeChiffrement = plaintext.slice(0, tailleBox);
    const clePriveeSignature = plaintext.slice(tailleBox, tailleBox + tailleSign);
    const clePriveeRevoquationSeed = plaintext.slice(
      tailleBox + tailleSign,
      tailleBox + tailleSign + tailleSeedRevoke
    );
    const cleRacine = plaintext.slice(tailleBox + tailleSign + tailleSeedRevoke);
    sodium.memzero(plaintext);

    verifierCoherenceCles(
      record.clePubChiffrement,
      clePriveeChiffrement,
      record.clePubSignature,
      clePriveeSignature,
      record.clePubRevoquation,
      clePriveeRevoquationSeed,
      sodium
    );

    const { empreinte, sasCode } = calculerEmpreinteEtSas(
      record.clePubChiffrement,
      record.clePubSignature,
      sodium
    );
    const profil: ProfilLocal = {
      prenom: record.username,
      clePubChiffrement: record.clePubChiffrement,
      clePriveeChiffrement,
      clePubSignature: record.clePubSignature,
      clePriveeSignature,
      clePubRevoquation: record.clePubRevoquation,
      clePriveeRevoquationSeed,
      empreinte,
      sasCode
    };
    const subkeys = deriverSousCles(cleRacine, record.kdfParams, durationMs, sodium);
    setActiveSessionMaterial(profil, subkeys, sodium);

    return {
      profil,
      subkeys,
      ...(!record.recoveryAcknowledged
        ? { codeRecuperation: await creerCodeRecuperation(profil) }
        : {})
    };
  }

  // Migration automatique depuis les identités historiques v1 (secretbox -> Format 2 XChaCha20-Poly1305)
  let legacyKey: Uint8Array;
  try {
    legacyKey = sodium.crypto_pwhash(
      sodium.crypto_secretbox_KEYBYTES,
      password,
      record.salt,
      sodium.crypto_pwhash_OPSLIMIT_INTERACTIVE,
      sodium.crypto_pwhash_MEMLIMIT_INTERACTIVE,
      sodium.crypto_pwhash_ALG_ARGON2ID13
    );
  } catch (error) {
    if (isWasmResourceError(error)) {
      throw new Error(
        'Mémoire insuffisante sur cet appareil pour ouvrir l’identité historique.'
      );
    }
    throw new Error('Impossible de dériver la clé historique.');
  }

  let legacyPlain: Uint8Array;
  try {
    legacyPlain = sodium.crypto_secretbox_open_easy(
      record.clesPriveesChiffrees,
      record.nonce,
      legacyKey
    );
  } catch {
    throw new Error('Phrase secrète incorrecte : impossible de déverrouiller cette identité.');
  } finally {
    sodium.memzero(legacyKey);
  }

  const tailleAnciennesCles = tailleBox + tailleSign;
  if (
    legacyPlain.length !== tailleAnciennesCles &&
    legacyPlain.length !== tailleAnciennesCles + tailleSeedRevoke
  ) {
    sodium.memzero(legacyPlain);
    throw new Error('Les clés privées historiques enregistrées sont endommagées.');
  }

  const clePriveeChiffrement = legacyPlain.slice(0, tailleBox);
  const clePriveeSignature = legacyPlain.slice(tailleBox, tailleBox + tailleSign);
  const hadLegacyRevocation = legacyPlain.length === tailleAnciennesCles + tailleSeedRevoke;
  const clePriveeRevoquationSeed = hadLegacyRevocation
    ? legacyPlain.slice(tailleAnciennesCles)
    : sodium.randombytes_buf(tailleSeedRevoke);
  sodium.memzero(legacyPlain);

  const paireRevoquation = sodium.crypto_sign_seed_keypair(clePriveeRevoquationSeed);
  sodium.memzero(paireRevoquation.privateKey);
  const clePubRevoquation = record.clePubRevoquation ?? paireRevoquation.publicKey;

  if (hadLegacyRevocation && record.clePubRevoquation) {
    if (!sodium.memcmp(record.clePubRevoquation, paireRevoquation.publicKey)) {
      throw new Error('La clé de récupération enregistrée ne correspond pas à cette identité.');
    }
  }

  verifierCoherenceCles(
    record.clePubChiffrement,
    clePriveeChiffrement,
    record.clePubSignature,
    clePriveeSignature,
    clePubRevoquation,
    clePriveeRevoquationSeed,
    sodium
  );

  const cleRacine = sodium.randombytes_buf(tailleRacine);
  const normalizedDisplay = normaliserNomIdentite(record.username);
  const { kdfParams, durationMs } = await saveEncryptedRecordV2(
    db,
    {
      displayUsername: normalizedDisplay,
      usernameNorm,
      pwNorm,
      clePubChiffrement: record.clePubChiffrement,
      clePubSignature: record.clePubSignature,
      clePubRevoquation,
      clePriveeChiffrement,
      clePriveeSignature,
      clePriveeRevoquationSeed,
      cleRacine,
      recoveryAcknowledged: Boolean(record.recoveryAcknowledged && hadLegacyRevocation),
      oldStorageKeyToDelete: storageKey
    },
    sodium
  );

  const { empreinte, sasCode } = calculerEmpreinteEtSas(
    record.clePubChiffrement,
    record.clePubSignature,
    sodium
  );
  const profil: ProfilLocal = {
    prenom: normalizedDisplay,
    clePubChiffrement: record.clePubChiffrement,
    clePriveeChiffrement,
    clePubSignature: record.clePubSignature,
    clePriveeSignature,
    clePubRevoquation,
    clePriveeRevoquationSeed,
    empreinte,
    sasCode
  };
  const subkeys = deriverSousCles(cleRacine, kdfParams, durationMs, sodium);
  setActiveSessionMaterial(profil, subkeys, sodium);

  return {
    profil,
    subkeys,
    migratedFromV1: true,
    ...(!record.recoveryAcknowledged || !hadLegacyRevocation
      ? { codeRecuperation: await creerCodeRecuperation(profil) }
      : {})
  };
  });
}

export async function creerIdentiteLocale(
  rawUsername: string,
  password: string
): Promise<UnlockedIdentityResult> {
  const displayUsername = normaliserNomIdentite(rawUsername);
  const usernameNorm = cleCanoniqueIdentite(rawUsername);
  if (!usernameNorm) {
    throw new Error('Veuillez renseigner un nom d’utilisateur valide.');
  }

  const pwNorm = normaliserMotDePasse(password);
  return withTabLock(`verrou-identities-${usernameNorm}`, async () => {
    const sodium = await getSodium();
    const db = await ouvrirBase();
    const existing = await locateIdentityRecord(db, usernameNorm);
    if (existing) {
      throw new Error('Ce nom d’utilisateur existe déjà sur cet appareil. Passez en mode connexion.');
    }

  const profil = await genererIdentite(displayUsername);
  const cleRacine = sodium.randombytes_buf(32);

  const { kdfParams, durationMs } = await saveEncryptedRecordV2(
    db,
    {
      displayUsername,
      usernameNorm,
      pwNorm,
      clePubChiffrement: profil.clePubChiffrement,
      clePubSignature: profil.clePubSignature,
      clePubRevoquation: profil.clePubRevoquation,
      clePriveeChiffrement: profil.clePriveeChiffrement,
      clePriveeSignature: profil.clePriveeSignature,
      clePriveeRevoquationSeed: profil.clePriveeRevoquationSeed,
      cleRacine,
      recoveryAcknowledged: false
    },
    sodium
  );

  const subkeys = deriverSousCles(cleRacine, kdfParams, durationMs, sodium);
  setActiveSessionMaterial(profil, subkeys, sodium);

  return {
    profil,
    subkeys,
    codeRecuperation: await creerCodeRecuperation(profil)
  };
  });
}

export async function confirmerSauvegardeCodeRecuperation(rawUsername: string): Promise<void> {
  const usernameNorm = cleCanoniqueIdentite(rawUsername);
  await withTabLock(`verrou-identities-${usernameNorm}`, async () => {
    const db = await ouvrirBase();
    const located = await locateIdentityRecord(db, usernameNorm);
    if (!located) throw new Error('Identité locale introuvable.');
    await db.put(
      'identities',
      { ...located.record, recoveryAcknowledged: true },
      located.storageKey
    );
  });
}

export async function verifierIdentiteLocaleExiste(rawUsername: string): Promise<boolean> {
  const usernameNorm = cleCanoniqueIdentite(rawUsername);
  if (!usernameNorm) return false;
  const db = await ouvrirBase();
  const located = await locateIdentityRecord(db, usernameNorm);
  return Boolean(located);
}

export async function supprimerIdentiteLocaleParEmpreinte(empreinte: string): Promise<void> {
  const normalizedTarget = empreinte.trim().toLowerCase();
  const sodium = await getSodium();
  const db = await ouvrirBase();
  const allKeys = await db.getAllKeys('identities');
  for (const key of allKeys) {
    const record = await db.get('identities', key);
    if (!record) continue;
    const identity = calculerEmpreinteEtSas(
      record.clePubChiffrement,
      record.clePubSignature,
      sodium
    );
    if (identity.empreinte.toLowerCase() === normalizedTarget) {
      await db.delete('identities', key);
    }
  }
}

export async function importRestoredIdentityV2(options: {
  profil: ProfilLocal;
  cleRacine: Uint8Array;
  newPassword: string;
  allowOverwrite?: boolean;
}): Promise<UnlockedIdentityResult> {
  const displayUsername = normaliserNomIdentite(options.profil.prenom);
  const usernameNorm = cleCanoniqueIdentite(options.profil.prenom);
  if (!usernameNorm) {
    throw new Error('Nom d’utilisateur restauré invalide.');
  }
  const pwNorm = normaliserMotDePasse(options.newPassword);
  if (pwNorm.length < 12) {
    throw new Error('La nouvelle phrase secrète doit contenir au moins 12 caractères.');
  }
  if (options.cleRacine.length !== 32) {
    throw new Error('Clé racine restaurée invalide (32 octets requis).');
  }

  return withTabLock(`verrou-identities-${usernameNorm}`, async () => {
    const sodium = await getSodium();
    const db = await ouvrirBase();
    const existing = await locateIdentityRecord(db, usernameNorm);
    if (existing && !options.allowOverwrite) {
      const existingIdentity = calculerEmpreinteEtSas(
        existing.record.clePubChiffrement,
        existing.record.clePubSignature,
        sodium
      );
      if (existingIdentity.empreinte.toLowerCase() !== options.profil.empreinte.toLowerCase()) {
        throw new Error(
          `Une autre identité locale porte déjà le nom « ${displayUsername} » sur cet appareil.`
        );
      }
    }

    verifierCoherenceCles(
      options.profil.clePubChiffrement,
      options.profil.clePriveeChiffrement,
      options.profil.clePubSignature,
      options.profil.clePriveeSignature,
      options.profil.clePubRevoquation,
      options.profil.clePriveeRevoquationSeed,
      sodium
    );

    const { empreinte, sasCode } = calculerEmpreinteEtSas(
      options.profil.clePubChiffrement,
      options.profil.clePubSignature,
      sodium
    );
    const normalizedProfil: ProfilLocal = {
      ...options.profil,
      prenom: displayUsername,
      empreinte,
      sasCode
    };
    const cleRacineCopy = new Uint8Array(options.cleRacine);

    const { kdfParams, durationMs } = await saveEncryptedRecordV2(
      db,
      {
        displayUsername,
        usernameNorm,
        pwNorm,
        clePubChiffrement: normalizedProfil.clePubChiffrement,
        clePubSignature: normalizedProfil.clePubSignature,
        clePubRevoquation: normalizedProfil.clePubRevoquation,
        clePriveeChiffrement: normalizedProfil.clePriveeChiffrement,
        clePriveeSignature: normalizedProfil.clePriveeSignature,
        clePriveeRevoquationSeed: normalizedProfil.clePriveeRevoquationSeed,
        cleRacine: cleRacineCopy,
        recoveryAcknowledged: true,
        oldStorageKeyToDelete: existing?.storageKey
      },
      sodium
    );

    const subkeys = deriverSousCles(cleRacineCopy, kdfParams, durationMs, sodium);
    setActiveSessionMaterial(normalizedProfil, subkeys, sodium);

    return {
      profil: normalizedProfil,
      subkeys
    };
  });
}

export async function rotateIdentityRecordV2(options: {
  oldEmpreinte: string;
  newProfil: ProfilLocal;
  newCleRacine: Uint8Array;
  password: string;
}): Promise<UnlockedIdentityResult> {
  const displayUsername = normaliserNomIdentite(options.newProfil.prenom);
  const usernameNorm = cleCanoniqueIdentite(options.newProfil.prenom);
  if (!usernameNorm) {
    throw new Error('Nom d’utilisateur invalide pour la rotation.');
  }
  const pwNorm = normaliserMotDePasse(options.password);
  if (pwNorm.length < 12) {
    throw new Error('La phrase secrète de protection doit contenir au moins 12 caractères.');
  }
  if (options.newCleRacine.length !== 32) {
    throw new Error('Nouvelle clé racine invalide.');
  }

  return withTabLock(`verrou-identities-${usernameNorm}`, async () => {
    const sodium = await getSodium();
    const db = await ouvrirBase();

    verifierCoherenceCles(
      options.newProfil.clePubChiffrement,
      options.newProfil.clePriveeChiffrement,
      options.newProfil.clePubSignature,
      options.newProfil.clePriveeSignature,
      options.newProfil.clePubRevoquation,
      options.newProfil.clePriveeRevoquationSeed,
      sodium
    );

    const { empreinte, sasCode } = calculerEmpreinteEtSas(
      options.newProfil.clePubChiffrement,
      options.newProfil.clePubSignature,
      sodium
    );
    const normalizedProfil: ProfilLocal = {
      ...options.newProfil,
      prenom: displayUsername,
      empreinte,
      sasCode
    };
    const cleRacineCopy = new Uint8Array(options.newCleRacine);

    const oldNormalized = options.oldEmpreinte.trim().toLowerCase();
    const allKeys = await db.getAllKeys('identities');
    let oldStorageKeyToDelete: string | undefined;
    for (const key of allKeys) {
      const rec = await db.get('identities', key);
      if (!rec) continue;
      const calc = calculerEmpreinteEtSas(rec.clePubChiffrement, rec.clePubSignature, sodium);
      if (calc.empreinte.toLowerCase() === oldNormalized) {
        oldStorageKeyToDelete = String(key);
        break;
      }
    }

    const { kdfParams, durationMs } = await saveEncryptedRecordV2(
      db,
      {
        displayUsername,
        usernameNorm,
        pwNorm,
        clePubChiffrement: normalizedProfil.clePubChiffrement,
        clePubSignature: normalizedProfil.clePubSignature,
        clePubRevoquation: normalizedProfil.clePubRevoquation,
        clePriveeChiffrement: normalizedProfil.clePriveeChiffrement,
        clePriveeSignature: normalizedProfil.clePriveeSignature,
        clePriveeRevoquationSeed: normalizedProfil.clePriveeRevoquationSeed,
        cleRacine: cleRacineCopy,
        recoveryAcknowledged: true,
        oldStorageKeyToDelete
      },
      sodium
    );

    const subkeys = deriverSousCles(cleRacineCopy, kdfParams, durationMs, sodium);
    setActiveSessionMaterial(normalizedProfil, subkeys, sodium);

    return {
      profil: normalizedProfil,
      subkeys
    };
  });
}
