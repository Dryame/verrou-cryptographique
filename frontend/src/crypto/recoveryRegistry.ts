import { getSodium } from './sodium';
import type { ProfilLocal } from './cryptoService';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/';
const LOCAL_REGISTRY_STORAGE_KEY = 'verrou_local_registry_v1';

interface ContactKeys {
  empreinte: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
}

interface LocalRegistryRecord {
  prenom: string;
  empreinte: string;
  cle_pub_chiffrement_hex: string;
  cle_pub_signature_hex: string;
  cle_pub_revoquation_hex: string;
  statut: 'active' | 'revoquee';
}

function apiUrl(path: string): string {
  if (!API_BASE_URL) {
    throw new Error('Le registre de sécurité n’est pas configuré pour cette application.');
  }
  const baseUrl = new URL(API_BASE_URL, window.location.origin);
  if (
    baseUrl.protocol !== 'https:' &&
    baseUrl.hostname !== 'localhost' &&
    baseUrl.hostname !== '127.0.0.1'
  ) {
    throw new Error('Le registre doit être servi en HTTPS en dehors du développement local.');
  }
  return `${baseUrl.toString().replace(/\/+$/, '')}${path}`;
}

function shouldUseLocalRegistryFallback(response: Response): boolean {
  if (API_BASE_URL !== '/') {
    return false;
  }
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const isJson = contentType.includes('application/json');
  if (isJson) {
    return false;
  }
  return (
    response.ok ||
    response.status === 404 ||
    response.status === 405 ||
    response.status === 500 ||
    response.status === 501 ||
    response.status === 502 ||
    response.status === 503 ||
    response.status === 504
  );
}

function readLocalRegistry(): Record<string, LocalRegistryRecord> {
  try {
    const raw = window.localStorage.getItem(LOCAL_REGISTRY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalRegistry(records: Record<string, LocalRegistryRecord>): void {
  try {
    window.localStorage.setItem(LOCAL_REGISTRY_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignorer si le stockage local est restreint
  }
}

async function enregistrerIdentiteLocal(
  profil: ProfilLocal,
  clePubRevoquationHex: string
): Promise<void> {
  const sodium = await getSodium();
  const clePubChiffHex = sodium.to_hex(profil.clePubChiffrement);
  const clePubSigHex = sodium.to_hex(profil.clePubSignature);
  const empreinte = profil.empreinte.toLowerCase();
  const registry = readLocalRegistry();
  const existing = registry[empreinte];

  if (existing) {
    if (existing.statut === 'revoquee') {
      throw new Error('Cette identité a été révoquée. Créez un nouveau profil.');
    }
    if (
      existing.cle_pub_chiffrement_hex &&
      (existing.cle_pub_chiffrement_hex !== clePubChiffHex ||
        existing.cle_pub_signature_hex !== clePubSigHex)
    ) {
      throw new Error('Cette empreinte est déjà associée à d’autres clés.');
    }
  }

  registry[empreinte] = {
    prenom: profil.prenom,
    empreinte,
    cle_pub_chiffrement_hex: clePubChiffHex,
    cle_pub_signature_hex: clePubSigHex,
    cle_pub_revoquation_hex: clePubRevoquationHex,
    statut: 'active'
  };
  writeLocalRegistry(registry);
}

async function verifierIdentiteActiveLocal(contact: ContactKeys): Promise<void> {
  const sodium = await getSodium();
  const empreinte = contact.empreinte.toLowerCase();
  const registry = readLocalRegistry();
  const record = registry[empreinte];
  if (!record) {
    return;
  }
  if (record.statut !== 'active') {
    throw new Error('Cette identité est absente ou révoquée dans le registre.');
  }
  if (
    record.cle_pub_chiffrement_hex &&
    (record.cle_pub_chiffrement_hex !== sodium.to_hex(contact.clePubChiffrement) ||
      record.cle_pub_signature_hex !== sodium.to_hex(contact.clePubSignature))
  ) {
    throw new Error('Les clés du contact ne correspondent pas au registre de confiance.');
  }
}

function revoquerIdentiteLocal(
  empreinte: string,
  clePubRevoquationHex: string
): string {
  const normalized = empreinte.toLowerCase();
  const registry = readLocalRegistry();
  const existing = registry[normalized];
  if (existing && existing.statut === 'revoquee') {
    throw new Error('Cette identité est déjà révoquée.');
  }
  if (
    existing &&
    existing.cle_pub_revoquation_hex &&
    existing.cle_pub_revoquation_hex !== clePubRevoquationHex
  ) {
    throw new Error('Signature de révocation invalide.');
  }
  registry[normalized] = {
    prenom: existing?.prenom || '',
    empreinte: normalized,
    cle_pub_chiffrement_hex: existing?.cle_pub_chiffrement_hex || '',
    cle_pub_signature_hex: existing?.cle_pub_signature_hex || '',
    cle_pub_revoquation_hex: clePubRevoquationHex,
    statut: 'revoquee'
  };
  writeLocalRegistry(registry);
  return normalized;
}

async function messageErreur(response: Response, fallback: string): Promise<string> {
  try {
    const text = await response.text();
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
    // Si le serveur renvoie du HTML ou du texte brut, on ignore
  }
  return fallback;
}

export async function enregistrerIdentite(profil: ProfilLocal): Promise<void> {
  const sodium = await getSodium();
  const clePubRevoquationHex = sodium.to_hex(profil.clePubRevoquation);
  const message = sodium.from_string(
    `VERROU-REGISTER-V1\n${profil.empreinte}\n${clePubRevoquationHex}`
  );
  const signature = sodium.crypto_sign_detached(message, profil.clePriveeSignature);
  const payload = {
    prenom: profil.prenom,
    sel_derivation_hex: sodium.to_hex(sodium.randombytes_buf(sodium.crypto_pwhash_SALTBYTES)),
    cle_pub_chiffrement_hex: sodium.to_hex(profil.clePubChiffrement),
    cle_pub_signature_hex: sodium.to_hex(profil.clePubSignature),
    cle_pub_revoquation_hex: clePubRevoquationHex,
    empreinte: profil.empreinte,
    signature_enregistrement_hex: sodium.to_hex(signature)
  };

  let response: Response;
  try {
    response = await fetch(apiUrl('/api/v1/profils'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'omit'
    });
  } catch {
    if (API_BASE_URL === '/') {
      await enregistrerIdentiteLocal(profil, clePubRevoquationHex);
      return;
    }
    throw new Error('Impossible de joindre le registre de sécurité.');
  }

  if (shouldUseLocalRegistryFallback(response)) {
    await enregistrerIdentiteLocal(profil, clePubRevoquationHex);
    return;
  }

  if (!response.ok) {
    throw new Error(await messageErreur(response, 'Impossible d’enregistrer l’identité dans le registre.'));
  }
}

export async function verifierIdentiteActive(contact: ContactKeys): Promise<void> {
  let response: Response;
  try {
    response = await fetch(apiUrl(`/api/v1/annuaire/${encodeURIComponent(contact.empreinte)}`), {
      credentials: 'omit'
    });
  } catch {
    if (API_BASE_URL === '/') {
      await verifierIdentiteActiveLocal(contact);
      return;
    }
    throw new Error('Impossible de vérifier le statut de cette identité.');
  }

  if (shouldUseLocalRegistryFallback(response)) {
    await verifierIdentiteActiveLocal(contact);
    return;
  }

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('Cette identité est absente ou révoquée dans le registre.');
    }
    throw new Error(await messageErreur(response, 'Impossible de vérifier le statut de cette identité.'));
  }

  let registryContact: unknown;
  try {
    const text = await response.text();
    registryContact = JSON.parse(text);
  } catch {
    if (API_BASE_URL === '/') {
      await verifierIdentiteActiveLocal(contact);
      return;
    }
    throw new Error('La réponse du serveur est invalide (format non JSON).');
  }

  const sodium = await getSodium();
  const rec = registryContact as Record<string, unknown>;
  if (
    !rec ||
    typeof rec !== 'object' ||
    typeof rec.empreinte !== 'string' ||
    typeof rec.cle_pub_chiffrement_hex !== 'string' ||
    typeof rec.cle_pub_signature_hex !== 'string' ||
    rec.statut !== 'active' ||
    rec.empreinte !== contact.empreinte ||
    rec.cle_pub_chiffrement_hex !== sodium.to_hex(contact.clePubChiffrement) ||
    rec.cle_pub_signature_hex !== sodium.to_hex(contact.clePubSignature)
  ) {
    throw new Error('Les clés du contact ne correspondent pas au registre de confiance.');
  }
}

export async function revoquerIdentite(codeRecuperation: string): Promise<string> {
  const [prefix, empreinte, seedHex, extra] = codeRecuperation.trim().split(':');
  if (
    prefix !== 'VLK-RECOVERY-V1' ||
    typeof empreinte !== 'string' ||
    typeof seedHex !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(empreinte) ||
    !/^[0-9a-f]{64}$/i.test(seedHex) ||
    extra !== undefined
  ) {
    throw new Error('Le code de récupération est incomplet ou invalide.');
  }

  const sodium = await getSodium();
  const cleRevoquation = sodium.crypto_sign_seed_keypair(sodium.from_hex(seedHex));
  const clePubRevoquationHex = sodium.to_hex(cleRevoquation.publicKey);
  const message = sodium.from_string(`VERROU-REVOKE-V1\n${empreinte.toLowerCase()}`);
  const signature = sodium.crypto_sign_detached(message, cleRevoquation.privateKey);

  let response: Response;
  try {
    response = await fetch(
      apiUrl(`/api/v1/annuaire/${encodeURIComponent(empreinte.toLowerCase())}/revoquer`),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signature_hex: sodium.to_hex(signature) }),
        credentials: 'omit'
      }
    );
  } catch {
    if (API_BASE_URL === '/') {
      return revoquerIdentiteLocal(empreinte, clePubRevoquationHex);
    }
    throw new Error('Impossible de joindre le registre pour révoquer cette identité.');
  }

  if (shouldUseLocalRegistryFallback(response)) {
    return revoquerIdentiteLocal(empreinte, clePubRevoquationHex);
  }

  if (!response.ok) {
    throw new Error(await messageErreur(response, 'La révocation de cette identité a échoué.'));
  }
  return empreinte.toLowerCase();
}
