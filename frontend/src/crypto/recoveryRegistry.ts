import { getSodium } from './sodium';
import {
  computeRecoveryCodeChecksumHex,
  sanitizeDisplayName,
  type ProfilLocal
} from './cryptoService';

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 16 * 1024;
const HEX_8_REGEX = /^[0-9a-f]{8}$/i;
const HEX_32_REGEX = /^[0-9a-f]{32}$/i;
const HEX_64_REGEX = /^[0-9a-f]{64}$/i;
const HEX_128_REGEX = /^[0-9a-f]{128}$/i;

export interface RegistryVerificationOptions {
  apiBaseUrl?: string;
  registryPubKeyHex?: string;
}

interface ContactKeys {
  empreinte: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
}

export function getApiBaseUrl(override?: string): string {
  return (override ?? import.meta.env.VITE_API_BASE_URL ?? '').trim();
}

export function isRegistryConfigured(override?: string): boolean {
  return Boolean(getApiBaseUrl(override));
}

const PLACEHOLDER_PUBKEY_HEX = '0'.repeat(64);

export function isRegistryActive(options?: RegistryVerificationOptions): boolean {
  const base = getApiBaseUrl(options?.apiBaseUrl);
  if (!base) return false;
  const pub = (options?.registryPubKeyHex ?? import.meta.env.VITE_REGISTRY_PUBKEY_HEX ?? '')
    .trim()
    .toLowerCase();
  if (!HEX_64_REGEX.test(pub) || pub === PLACEHOLDER_PUBKEY_HEX) return false;
  try {
    const origin =
      typeof globalThis.location !== 'undefined' && globalThis.location?.origin
        ? globalThis.location.origin
        : 'http://localhost';
    const parsed = new URL(base, origin);
    if (parsed.hostname.endsWith('.example')) return false;
  } catch {
    return false;
  }
  return true;
}

export function getPinnedRegistryPubKeyHex(override?: string): string {
  const raw = (override ?? import.meta.env.VITE_REGISTRY_PUBKEY_HEX ?? '').trim().toLowerCase();
  if (!HEX_64_REGEX.test(raw)) {
    throw new Error(
      'Clé publique épinglée du registre absente ou invalide (VITE_REGISTRY_PUBKEY_HEX).'
    );
  }
  return raw;
}

export function apiUrl(pathWithQuery: string, overrideBaseUrl?: string): string {
  const configuredBase = getApiBaseUrl(overrideBaseUrl);
  if (!configuredBase) {
    throw new Error('Le registre de sécurité n’est pas configuré pour cette application.');
  }
  const origin =
    typeof globalThis.location !== 'undefined' && globalThis.location?.origin
      ? globalThis.location.origin
      : 'http://localhost';
  const baseUrl = new URL(configuredBase, origin);
  if (
    baseUrl.protocol !== 'https:' &&
    baseUrl.hostname !== 'localhost' &&
    baseUrl.hostname !== '127.0.0.1'
  ) {
    throw new Error('Le registre doit être servi en HTTPS en dehors du développement local.');
  }
  return `${baseUrl.toString().replace(/\/+$/, '')}${pathWithQuery}`;
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  networkErrorMessage: string,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      credentials: 'omit',
      signal: controller.signal
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Délai d’attente dépassé lors de la communication avec le registre.');
    }
    throw new Error(networkErrorMessage);
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

async function readLimitedText(
  response: Response,
  maxBytes = MAX_RESPONSE_BYTES
): Promise<string> {
  const declaredLength = response.headers.get('content-length');
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new Error('La réponse du registre dépasse la taille maximale autorisée.');
    }
  }

  if (!response.body) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      throw new Error('La réponse du registre dépasse la taille maximale autorisée.');
    }
    return text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error('La réponse du registre dépasse la taille maximale autorisée.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

export async function parseAndVerifySignedResponse(
  response: Response,
  expectedPath: string,
  expectedNonce: string,
  pinnedPubKeyHex: string,
  maxBytes = MAX_RESPONSE_BYTES
): Promise<Record<string, unknown>> {
  const rawBody = await readLimitedText(response, maxBytes);
  const sigHex = (response.headers.get('x-registry-signature') ?? '').trim();
  if (!HEX_128_REGEX.test(sigHex)) {
    throw new Error(
      'Réponse du registre non signée ou signature manquante (rejet par sécurité).'
    );
  }

  const sodium = await getSodium();
  const pinnedPubKey = sodium.from_hex(pinnedPubKeyHex);
  const canonicalMessage = sodium.from_string(
    `VERROU-REGISTRY-RESP-V1\n${expectedPath}\n${response.status}\n${rawBody}`
  );

  let validSig = false;
  try {
    validSig = sodium.crypto_sign_verify_detached(
      sodium.from_hex(sigHex),
      canonicalMessage,
      pinnedPubKey
    );
  } catch {
    validSig = false;
  }

  if (!validSig) {
    throw new Error(
      'ALERTE : signature Ed25519 du registre invalide ou réponse falsifiée.'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new Error('La réponse signée du registre n’est pas un JSON valide.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('La réponse signée du registre a une structure invalide.');
  }

  const rec = parsed as Record<string, unknown>;
  if (typeof rec.nonce !== 'string' || rec.nonce.toLowerCase() !== expectedNonce.toLowerCase()) {
    throw new Error('Nonce absent ou discordant dans la réponse du registre (rejeu suspecté).');
  }
  if (typeof rec.server_ts !== 'number' || !Number.isFinite(rec.server_ts)) {
    throw new Error('Horodatage serveur invalide dans la réponse signée du registre.');
  }

  return rec;
}

export async function extractUnsignedErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const text = await readLimitedText(response);
    const body = JSON.parse(text);
    if (body && typeof body === 'object') {
      if ('detail' in body) {
        if (typeof body.detail === 'string' && body.detail.trim()) {
          return body.detail;
        }
        if (Array.isArray(body.detail) && body.detail.length > 0) {
          const messages = body.detail
            .map((item: unknown) =>
              item && typeof item === 'object' && 'msg' in item && typeof item.msg === 'string'
                ? item.msg
                : ''
            )
            .filter(Boolean);
          if (messages.length > 0) {
            return messages.join(' ');
          }
        }
      }
      if ('message' in body && typeof body.message === 'string' && body.message.trim()) {
        return body.message;
      }
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return fallback;
}

export async function enregistrerIdentite(
  profil: ProfilLocal,
  options?: RegistryVerificationOptions
): Promise<void> {
  const pinnedPubKeyHex = getPinnedRegistryPubKeyHex(options?.registryPubKeyHex);
  const sodium = await getSodium();
  const empreinte = profil.empreinte.toLowerCase();
  const clePubChiffrementHex = sodium.to_hex(profil.clePubChiffrement);
  const clePubSignatureHex = sodium.to_hex(profil.clePubSignature);
  const clePubRevoquationHex = sodium.to_hex(profil.clePubRevoquation);
  const prenomClean = sanitizeDisplayName(profil.prenom);
  if (!prenomClean) {
    throw new Error('Le prénom est invalide pour l’enregistrement au registre.');
  }
  const prenomHex = sodium.to_hex(sodium.from_string(prenomClean));
  const nonce = sodium.to_hex(sodium.randombytes_buf(16));
  const ts = Math.floor(Date.now() / 1000);

  const message = sodium.from_string(
    `VERROU-REGISTER-V2\n${empreinte}\n${prenomHex}\n${clePubChiffrementHex}\n${clePubSignatureHex}\n${clePubRevoquationHex}\n${nonce}\n${ts}`
  );
  const signature = sodium.crypto_sign_detached(message, profil.clePriveeSignature);
  const payload = {
    prenom: prenomClean,
    cle_pub_chiffrement_hex: clePubChiffrementHex,
    cle_pub_signature_hex: clePubSignatureHex,
    cle_pub_revoquation_hex: clePubRevoquationHex,
    empreinte,
    nonce,
    ts,
    signature_enregistrement_hex: sodium.to_hex(signature)
  };

  const path = '/api/v1/profils';
  const response = await fetchWithTimeout(
    apiUrl(path, options?.apiBaseUrl),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    },
    'Impossible de joindre le registre de sécurité.'
  );

  if (!response.ok) {
    throw new Error(
      await extractUnsignedErrorMessage(
        response,
        'Impossible d’enregistrer l’identité dans le registre.'
      )
    );
  }

  const verifiedBody = await parseAndVerifySignedResponse(
    response,
    path,
    nonce,
    pinnedPubKeyHex
  );
  if (verifiedBody.statut === 'revoquee') {
    throw new Error('Cette empreinte est révoquée dans le registre.');
  }
}

export async function verifierIdentiteActive(
  contact: ContactKeys,
  options?: RegistryVerificationOptions
): Promise<void> {
  const pinnedPubKeyHex = getPinnedRegistryPubKeyHex(options?.registryPubKeyHex);
  const expectedFingerprint = contact.empreinte.trim().toLowerCase();
  if (!HEX_64_REGEX.test(expectedFingerprint)) {
    throw new Error('Empreinte de contact invalide.');
  }

  const sodium = await getSodium();
  const nonce = sodium.to_hex(sodium.randombytes_buf(16));
  if (!HEX_32_REGEX.test(nonce)) {
    throw new Error('Génération du nonce de vérification impossible.');
  }

  const path = `/api/v1/annuaire/${encodeURIComponent(expectedFingerprint)}`;
  const response = await fetchWithTimeout(
    apiUrl(`${path}?nonce=${nonce}`, options?.apiBaseUrl),
    { method: 'GET' },
    'Impossible de vérifier le statut de cette identité.'
  );

  // Vérification obligatoire de la signature serveur même sur 404 ou réponse révoquée
  const rec = await parseAndVerifySignedResponse(
    response,
    path,
    nonce,
    pinnedPubKeyHex
  );

  if (response.status === 404 || rec.statut === 'introuvable') {
    throw new Error('Cette identité est absente du registre de confiance (404 signé).');
  }

  if (!response.ok) {
    throw new Error(
      typeof rec.detail === 'string' && rec.detail
        ? rec.detail
        : 'Impossible de vérifier le statut de cette identité.'
    );
  }

  if (rec.statut === 'revoquee') {
    throw new Error('ALERTE : cette identité a été révoquée dans le registre signé.');
  }

  if (
    typeof rec.empreinte !== 'string' ||
    typeof rec.cle_pub_chiffrement_hex !== 'string' ||
    typeof rec.cle_pub_signature_hex !== 'string' ||
    rec.statut !== 'active' ||
    rec.empreinte.toLowerCase() !== expectedFingerprint ||
    rec.cle_pub_chiffrement_hex.toLowerCase() !== sodium.to_hex(contact.clePubChiffrement) ||
    rec.cle_pub_signature_hex.toLowerCase() !== sodium.to_hex(contact.clePubSignature)
  ) {
    throw new Error('Les clés du contact ne correspondent pas au registre de confiance.');
  }
}

export type SelfRegistryStatus = 'ok' | 'revoked' | 'mismatch_or_missing' | 'offline';

export interface SelfRegistryCheckResult {
  status: SelfRegistryStatus;
  message?: string;
}

export async function verifierPropreIdentiteRegistre(
  profil: Pick<ProfilLocal, 'empreinte' | 'clePubChiffrement' | 'clePubSignature'>,
  options?: RegistryVerificationOptions
): Promise<SelfRegistryCheckResult> {
  try {
    await verifierIdentiteActive(profil, options);
    return { status: 'ok' };
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.includes('révoquée')) {
      return {
        status: 'revoked',
        message: 'ALERTE CRITIQUE : votre propre identité est marquée comme révoquée dans le registre.'
      };
    }
    if (
      msg.includes('absente du registre') ||
      msg.includes('ne correspondent pas') ||
      msg.includes('signature Ed25519 du registre invalide') ||
      msg.includes('Nonce absent')
    ) {
      return {
        status: 'mismatch_or_missing',
        message: `ALERTE REGISTRE : ${msg}`
      };
    }
    return { status: 'offline' };
  }
}

export function parseAndValidateRecoveryCode(
  codeRecuperation: string,
  sodium: Awaited<ReturnType<typeof getSodium>>
): { version: 1 | 2; empreinte: string; seedHex: string } {
  const parts = codeRecuperation.trim().split(':');
  const [prefix, empreinte, seedHex, checksumOrExtra, ...rest] = parts;

  if (prefix === 'VLK-RECOVERY-V2') {
    if (
      rest.length > 0 ||
      typeof empreinte !== 'string' ||
      typeof seedHex !== 'string' ||
      typeof checksumOrExtra !== 'string' ||
      !HEX_64_REGEX.test(empreinte) ||
      !HEX_64_REGEX.test(seedHex) ||
      !HEX_8_REGEX.test(checksumOrExtra)
    ) {
      throw new Error('Le code de récupération V2 est incomplet ou invalide.');
    }
    const expectedChecksum = computeRecoveryCodeChecksumHex(empreinte, seedHex, sodium);
    if (!sodium.memcmp(sodium.from_hex(expectedChecksum), sodium.from_hex(checksumOrExtra.toLowerCase()))) {
      throw new Error('Erreur de saisie dans le code de révocation (somme de contrôle invalide).');
    }
    return {
      version: 2,
      empreinte: empreinte.toLowerCase(),
      seedHex: seedHex.toLowerCase()
    };
  }

  if (prefix === 'VLK-RECOVERY-V1') {
    if (
      checksumOrExtra !== undefined ||
      typeof empreinte !== 'string' ||
      typeof seedHex !== 'string' ||
      !HEX_64_REGEX.test(empreinte) ||
      !HEX_64_REGEX.test(seedHex)
    ) {
      throw new Error('Le code de récupération est incomplet ou invalide.');
    }
    return {
      version: 1,
      empreinte: empreinte.toLowerCase(),
      seedHex: seedHex.toLowerCase()
    };
  }

  throw new Error('Le code de récupération est incomplet ou invalide.');
}

export async function revoquerIdentite(
  codeRecuperation: string,
  options?: RegistryVerificationOptions
): Promise<string> {
  const pinnedPubKeyHex = getPinnedRegistryPubKeyHex(options?.registryPubKeyHex);
  const sodium = await getSodium();
  const parsed = parseAndValidateRecoveryCode(codeRecuperation, sodium);
  const normalizedFingerprint = parsed.empreinte;
  const cleRevoquation = sodium.crypto_sign_seed_keypair(sodium.from_hex(parsed.seedHex));
  const nonce = sodium.to_hex(sodium.randombytes_buf(16));
  const ts = Math.floor(Date.now() / 1000);
  const message = sodium.from_string(
    `VERROU-REVOKE-V2\n${normalizedFingerprint}\n${nonce}\n${ts}`
  );
  const signature = sodium.crypto_sign_detached(message, cleRevoquation.privateKey);
  sodium.memzero(cleRevoquation.privateKey);

  const path = `/api/v1/annuaire/${encodeURIComponent(normalizedFingerprint)}/revoquer`;
  const response = await fetchWithTimeout(
    apiUrl(path, options?.apiBaseUrl),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nonce,
        ts,
        signature_hex: sodium.to_hex(signature)
      })
    },
    'Impossible de joindre le registre pour révoquer cette identité.'
  );

  if (response.status === 404) {
    await parseAndVerifySignedResponse(response, path, nonce, pinnedPubKeyHex);
    throw new Error('Profil introuvable dans le registre.');
  }

  if (!response.ok) {
    throw new Error(
      await extractUnsignedErrorMessage(response, 'La révocation de cette identité a échoué.')
    );
  }

  const verified = await parseAndVerifySignedResponse(
    response,
    path,
    nonce,
    pinnedPubKeyHex
  );
  if (verified.statut !== 'revoquee') {
    throw new Error('Confirmation de révocation invalide reçue du registre.');
  }
  return normalizedFingerprint;
}
