import { getSodium } from './sodium';

const WEBAUTHN_PRF_STORAGE_PREFIX = 'fasolock_webauthn_prf_v1_';
const PRF_KEY_CONTEXT = 'FASOLOCK-WEBAUTHN-PRF-V1';

export interface StoredPasskeyPrfRecord {
  version: 1;
  username: string;
  empreinte: string;
  credentialIdB64: string;
  prfSaltB64: string;
  nonceB64: string;
  cipherB64: string;
  enrolledAt: string;
}

interface PrfExtensionEvalResult {
  enabled?: boolean;
  results?: {
    first?: ArrayBuffer | ArrayBufferView;
  };
}

interface PrfClientExtensionResults {
  prf?: PrfExtensionEvalResult;
}

function normalizeUserKey(username: string): string {
  return username.trim().toLowerCase().normalize('NFC');
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function extractPrfOutputBytes(extResults: unknown): Uint8Array | null {
  if (!extResults || typeof extResults !== 'object') return null;
  const prf = (extResults as PrfClientExtensionResults).prf;
  const first = prf?.results?.first;
  if (!first) return null;
  if (first instanceof ArrayBuffer) {
    return new Uint8Array(first);
  }
  if (ArrayBuffer.isView(first)) {
    return new Uint8Array(first.buffer, first.byteOffset, first.byteLength);
  }
  return null;
}

function isPrfMarkedEnabled(extResults: unknown): boolean {
  if (!extResults || typeof extResults !== 'object') return false;
  return Boolean((extResults as PrfClientExtensionResults).prf?.enabled);
}

export function isWebAuthnPrfEnvironmentSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential === 'function' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.credentials?.create) &&
    Boolean(navigator.credentials?.get)
  );
}

export function getStoredPasskeyPrfForUser(username: string): StoredPasskeyPrfRecord | null {
  const norm = normalizeUserKey(username);
  if (!norm || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${WEBAUTHN_PRF_STORAGE_PREFIX}${norm}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPasskeyPrfRecord> | null;
    if (
      !parsed ||
      parsed.version !== 1 ||
      typeof parsed.username !== 'string' ||
      typeof parsed.empreinte !== 'string' ||
      typeof parsed.credentialIdB64 !== 'string' ||
      typeof parsed.prfSaltB64 !== 'string' ||
      typeof parsed.nonceB64 !== 'string' ||
      typeof parsed.cipherB64 !== 'string'
    ) {
      return null;
    }
    return parsed as StoredPasskeyPrfRecord;
  } catch {
    return null;
  }
}

export function removePasskeyPrfForUser(username: string): void {
  const norm = normalizeUserKey(username);
  if (!norm || typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(`${WEBAUTHN_PRF_STORAGE_PREFIX}${norm}`);
  } catch {
    // Ignore storage restriction
  }
}

async function deriveKeyFromPrf(prfBytes: Uint8Array): Promise<Uint8Array> {
  const sodium = await getSodium();
  const context = sodium.from_string(PRF_KEY_CONTEXT);
  return sodium.crypto_generichash(sodium.crypto_secretbox_KEYBYTES, prfBytes, context);
}

async function evaluatePrfViaGet(
  credentialId: Uint8Array,
  prfSalt: Uint8Array
): Promise<Uint8Array | null> {
  const sodium = await getSodium();
  const challenge = sodium.randombytes_buf(32);

  const extensions = {
    prf: {
      eval: {
        first: toArrayBuffer(prfSalt)
      }
    }
  } as AuthenticationExtensionsClientInputs;

  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: toArrayBuffer(challenge),
      allowCredentials: [
        {
          id: toArrayBuffer(credentialId),
          type: 'public-key'
        }
      ],
      userVerification: 'required',
      timeout: 60_000,
      extensions
    }
  });

  if (!assertion || !(assertion instanceof PublicKeyCredential)) {
    throw new Error('Authentification Passkey annulée.');
  }

  return extractPrfOutputBytes(assertion.getClientExtensionResults());
}

export async function enrollPasskeyPrfForUser(params: {
  username: string;
  empreinte: string;
  passphrase: string;
}): Promise<StoredPasskeyPrfRecord> {
  if (!isWebAuthnPrfEnvironmentSupported()) {
    throw new Error('WebAuthn n’est pas disponible sur ce navigateur.');
  }
  if (!params.passphrase) {
    throw new Error('Saisissez votre phrase secrète actuelle pour lier votre Passkey locale.');
  }

  const sodium = await getSodium();
  const challenge = sodium.randombytes_buf(32);
  const prfSalt = sodium.randombytes_buf(32);
  const userIdBytes = sodium.crypto_generichash(32, sodium.from_string(params.empreinte), null);

  const createExtensions = {
    prf: {
      eval: {
        first: toArrayBuffer(prfSalt)
      }
    }
  } as AuthenticationExtensionsClientInputs;

  const created = await navigator.credentials.create({
    publicKey: {
      challenge: toArrayBuffer(challenge),
      rp: {
        name: 'FASOLOCK'
      },
      user: {
        id: toArrayBuffer(userIdBytes),
        name: params.username,
        displayName: params.username
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 }
      ],
      authenticatorSelection: {
        userVerification: 'required',
        residentKey: 'preferred'
      },
      timeout: 60_000,
      extensions: createExtensions
    }
  });

  if (!created || !(created instanceof PublicKeyCredential)) {
    throw new Error('Création de la Passkey annulée.');
  }

  const credentialId = new Uint8Array(created.rawId);
  const createExtResults = created.getClientExtensionResults();
  let prfBytes = extractPrfOutputBytes(createExtResults);

  if (!prfBytes && isPrfMarkedEnabled(createExtResults)) {
    prfBytes = await evaluatePrfViaGet(credentialId, prfSalt);
  }

  if (!prfBytes || prfBytes.byteLength < 16) {
    throw new Error(
      'Votre navigateur ou appareil ne prend pas encore en charge WebAuthn PRF. Votre phrase secrète reste active.'
    );
  }

  let derivedKey: Uint8Array | null = null;
  try {
    derivedKey = await deriveKeyFromPrf(prfBytes);
    const nonce = sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES);
    const payloadBytes = sodium.from_string(
      JSON.stringify({
        username: params.username,
        empreinte: params.empreinte,
        passphrase: params.passphrase
      })
    );
    const cipherBytes = sodium.crypto_secretbox_easy(payloadBytes, nonce, derivedKey);
    sodium.memzero(payloadBytes);

    const record: StoredPasskeyPrfRecord = {
      version: 1,
      username: params.username,
      empreinte: params.empreinte,
      credentialIdB64: sodium.to_base64(credentialId, sodium.base64_variants.ORIGINAL),
      prfSaltB64: sodium.to_base64(prfSalt, sodium.base64_variants.ORIGINAL),
      nonceB64: sodium.to_base64(nonce, sodium.base64_variants.ORIGINAL),
      cipherB64: sodium.to_base64(cipherBytes, sodium.base64_variants.ORIGINAL),
      enrolledAt: new Date().toISOString()
    };

    localStorage.setItem(
      `${WEBAUTHN_PRF_STORAGE_PREFIX}${normalizeUserKey(params.username)}`,
      JSON.stringify(record)
    );
    return record;
  } finally {
    sodium.memzero(prfBytes);
    if (derivedKey) sodium.memzero(derivedKey);
  }
}

export async function unlockWithPasskeyPrf(username: string): Promise<{
  username: string;
  empreinte: string;
  passphrase: string;
}> {
  if (!isWebAuthnPrfEnvironmentSupported()) {
    throw new Error('WebAuthn n’est pas disponible sur ce navigateur.');
  }
  const record = getStoredPasskeyPrfForUser(username);
  if (!record) {
    throw new Error('Aucune Passkey locale associée à ce nom d’utilisateur sur cet appareil.');
  }

  const sodium = await getSodium();
  const credentialId = sodium.from_base64(record.credentialIdB64, sodium.base64_variants.ORIGINAL);
  const prfSalt = sodium.from_base64(record.prfSaltB64, sodium.base64_variants.ORIGINAL);
  const nonce = sodium.from_base64(record.nonceB64, sodium.base64_variants.ORIGINAL);
  const cipher = sodium.from_base64(record.cipherB64, sodium.base64_variants.ORIGINAL);

  const prfBytes = await evaluatePrfViaGet(credentialId, prfSalt);
  if (!prfBytes || prfBytes.byteLength < 16) {
    throw new Error(
      'Extension PRF indisponible lors de la vérification. Connectez-vous avec votre phrase secrète.'
    );
  }

  let derivedKey: Uint8Array | null = null;
  let plainBytes: Uint8Array | null = null;
  try {
    derivedKey = await deriveKeyFromPrf(prfBytes);
    plainBytes = sodium.crypto_secretbox_open_easy(cipher, nonce, derivedKey);
    const parsed = JSON.parse(sodium.to_string(plainBytes)) as {
      username?: string;
      empreinte?: string;
      passphrase?: string;
    };
    if (!parsed.username || !parsed.passphrase || !parsed.empreinte) {
      throw new Error('Données de session Passkey invalides.');
    }
    return {
      username: parsed.username,
      empreinte: parsed.empreinte,
      passphrase: parsed.passphrase
    };
  } catch {
    throw new Error('Déverrouillage Passkey refusé. Utilisez votre phrase secrète.');
  } finally {
    sodium.memzero(prfBytes);
    if (derivedKey) sodium.memzero(derivedKey);
    if (plainBytes) sodium.memzero(plainBytes);
  }
}
