import { getSodium } from './sodium';

export interface ProfilLocal {
  prenom: string;
  clePubChiffrement: Uint8Array;
  clePriveeChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
  clePriveeSignature: Uint8Array;
  clePubRevoquation: Uint8Array;
  clePriveeRevoquationSeed: Uint8Array;
  empreinte: string;
  sasCode: string;
}

export interface CarteContact {
  prenom: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
  empreinte: string;
  sasCode: string;
}

export function isDisallowedControlOrBidiCode(code: number): boolean {
  return (
    code < 0x20 ||
    (code >= 0x7f && code <= 0x9f) ||
    code === 0x200e ||
    code === 0x200f ||
    (code >= 0x202a && code <= 0x202e) ||
    (code >= 0x2066 && code <= 0x2069) ||
    code === 0xfeff
  );
}

export function stripDisallowedControlAndBidiChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (!isDisallowedControlOrBidiCode(code)) {
      out += input[i];
    }
  }
  return out;
}

export function sanitizeDisplayName(rawName: string, maxLength = 50): string {
  if (typeof rawName !== 'string') return '';
  const nfc = rawName.normalize('NFC');
  const stripped = stripDisallowedControlAndBidiChars(nfc);
  return stripped.replace(/\s+/g, ' ').trim().slice(0, maxLength).trim();
}

const SAS_MODULUS = 100_000;
const SAS_UNBIASED_LIMIT = Math.floor(0x1_0000_0000 / SAS_MODULUS) * SAS_MODULUS;

export function calculerEmpreinteEtSas(
  clePubChiffrement: Uint8Array,
  clePubSignature: Uint8Array,
  sodium: Awaited<ReturnType<typeof getSodium>>
) {
  const clesPubliques = new Uint8Array(clePubChiffrement.length + clePubSignature.length);
  clesPubliques.set(clePubChiffrement);
  clesPubliques.set(clePubSignature, clePubChiffrement.length);
  const empreinteBytes = sodium.crypto_generichash(32, clesPubliques, null);

  const groups: string[] = [];
  let attempt = 0;
  while (groups.length < 4) {
    const label = attempt === 0 ? 'VERROU-SAS-V1\n' : `VERROU-SAS-V1-RETRY:${attempt}\n`;
    const prefix = sodium.from_string(label);
    const sasInput = new Uint8Array(prefix.length + clesPubliques.length);
    sasInput.set(prefix, 0);
    sasInput.set(clesPubliques, prefix.length);
    const digest = sodium.crypto_generichash(64, sasInput, null);
    const view = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);

    for (let offset = 0; offset + 4 <= digest.byteLength && groups.length < 4; offset += 4) {
      const value = view.getUint32(offset, false);
      if (value < SAS_UNBIASED_LIMIT) {
        groups.push(String(value % SAS_MODULUS).padStart(5, '0'));
      }
    }
    attempt += 1;
  }

  return {
    empreinte: sodium.to_hex(empreinteBytes),
    sasCode: groups.join(' - ')
  };
}

export async function genererIdentite(prenom: string): Promise<ProfilLocal> {
  const sodium = await getSodium();
  const cleanPrenom = sanitizeDisplayName(prenom);
  if (!cleanPrenom) {
    throw new Error('Veuillez renseigner un nom d’utilisateur valide.');
  }
  const paireBox = sodium.crypto_box_keypair();
  const paireSign = sodium.crypto_sign_keypair();
  const clePriveeRevoquationSeed = sodium.randombytes_buf(sodium.crypto_sign_SEEDBYTES);
  const paireRevoquation = sodium.crypto_sign_seed_keypair(clePriveeRevoquationSeed);
  const { empreinte, sasCode } = calculerEmpreinteEtSas(paireBox.publicKey, paireSign.publicKey, sodium);

  return {
    prenom: cleanPrenom,
    clePubChiffrement: paireBox.publicKey,
    clePriveeChiffrement: paireBox.privateKey,
    clePubSignature: paireSign.publicKey,
    clePriveeSignature: paireSign.privateKey,
    clePubRevoquation: paireRevoquation.publicKey,
    clePriveeRevoquationSeed,
    empreinte,
    sasCode
  };
}

export function computeRecoveryCodeChecksumHex(
  empreinte: string,
  seedHex: string,
  sodium: Awaited<ReturnType<typeof getSodium>>
): string {
  const input = sodium.from_string(
    `VERROU-RECOVERY-CHK-V2\n${empreinte.toLowerCase()}\n${seedHex.toLowerCase()}`
  );
  return sodium.to_hex(sodium.crypto_generichash(4, input, null)).toLowerCase();
}

export async function creerCodeRecuperation(profil: ProfilLocal): Promise<string> {
  const sodium = await getSodium();
  const empreinte = profil.empreinte.toLowerCase();
  const seedHex = sodium.to_hex(profil.clePriveeRevoquationSeed).toLowerCase();
  const checksum = computeRecoveryCodeChecksumHex(empreinte, seedHex, sodium);
  return `VLK-RECOVERY-V2:${empreinte}:${seedHex}:${checksum}`;
}

export async function creerCarteContact(profil: ProfilLocal): Promise<string> {
  const sodium = await getSodium();
  const safeName = sanitizeDisplayName(profil.prenom).replace(/:/g, ' ') || 'Utilisateur';
  return `VERROU-CARTE:${safeName}:${sodium.to_base64(profil.clePubChiffrement)}:${sodium.to_base64(profil.clePubSignature)}`;
}

export async function lireCarteContact(carte: string): Promise<CarteContact> {
  const sodium = await getSodium();
  const trimmedCard = carte.trim();
  const prefixe = 'VERROU-CARTE:';
  if (!trimmedCard.startsWith(prefixe)) {
    throw new Error('Carte invalide : le format VERROU-CARTE est requis.');
  }

  const separateurSignature = trimmedCard.lastIndexOf(':');
  const separateurChiffrement = trimmedCard.lastIndexOf(':', separateurSignature - 1);
  if (separateurChiffrement <= prefixe.length || separateurSignature <= separateurChiffrement + 1) {
    throw new Error('Carte contact invalide ou incomplète.');
  }
  const prenom = sanitizeDisplayName(trimmedCard.slice(prefixe.length, separateurChiffrement));
  const cleChiffrementEncodee = trimmedCard.slice(separateurChiffrement + 1, separateurSignature).trim();
  const cleSignatureEncodee = trimmedCard.slice(separateurSignature + 1).trim();
  if (!prenom || !cleChiffrementEncodee || !cleSignatureEncodee) {
    throw new Error('Carte contact invalide ou incomplète.');
  }

  let clePubChiffrement: Uint8Array;
  let clePubSignature: Uint8Array;
  try {
    clePubChiffrement = sodium.from_base64(cleChiffrementEncodee);
    clePubSignature = sodium.from_base64(cleSignatureEncodee);
  } catch {
    throw new Error('Les clés publiques de la carte sont invalides.');
  }
  if (
    clePubChiffrement.length !== sodium.crypto_box_PUBLICKEYBYTES ||
    clePubSignature.length !== sodium.crypto_sign_PUBLICKEYBYTES
  ) {
    throw new Error('Les clés publiques de la carte ont une taille invalide.');
  }

  const { empreinte, sasCode } = calculerEmpreinteEtSas(clePubChiffrement, clePubSignature, sodium);
  return {
    prenom,
    clePubChiffrement,
    clePubSignature,
    empreinte,
    sasCode
  };
}

const AES_GCM_IV_BYTES = 12;
const AES_GCM_KEY_BYTES = 32;

function copierEnArrayBuffer(donnees: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(donnees.byteLength);
  new Uint8Array(buffer).set(donnees);
  return buffer;
}

export interface RouteIdentitesVlk2 {
  emetteurEmpreinte: string;
  recepteurEmpreinte: string;
  emetteurNom?: string;
  recepteurNom?: string;
}

export async function chiffrerDonnees(
  donneesClaires: Uint8Array,
  clePubDestinataire: Uint8Array,
  clePriveeExpediteur: Uint8Array,
  routeIdentites?: RouteIdentitesVlk2
): Promise<string> {
  const sodium = await getSodium();
  const cleContenu = sodium.randombytes_buf(AES_GCM_KEY_BYTES);
  const cleContenuScellee = sodium.crypto_box_seal(cleContenu, clePubDestinataire);
  const iv = sodium.randombytes_buf(AES_GCM_IV_BYTES);
  const cleAes = await crypto.subtle.importKey(
    'raw',
    copierEnArrayBuffer(cleContenu),
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );
  const donneesChiffrees = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: copierEnArrayBuffer(iv), tagLength: 128 },
    cleAes,
    copierEnArrayBuffer(donneesClaires)
  ));
  const paquet: Record<string, unknown> = {
    version: 2,
    algorithme: 'AES-256-GCM',
    iv: sodium.to_base64(iv),
    cleScellee: sodium.to_base64(cleContenuScellee),
    donnees: sodium.to_base64(donneesChiffrees)
  };
  if (routeIdentites) {
    paquet.emetteurEmpreinte = routeIdentites.emetteurEmpreinte;
    paquet.recepteurEmpreinte = routeIdentites.recepteurEmpreinte;
    if (routeIdentites.emetteurNom?.trim()) {
      paquet.emetteurNom = routeIdentites.emetteurNom.trim().slice(0, 60);
    }
    if (routeIdentites.recepteurNom?.trim()) {
      paquet.recepteurNom = routeIdentites.recepteurNom.trim().slice(0, 60);
    }
  }
  const octetsPaquet = sodium.from_string(JSON.stringify(paquet));
  const signature = sodium.crypto_sign_detached(octetsPaquet, clePriveeExpediteur);
  const enveloppe = JSON.stringify({
    paquet: sodium.to_base64(octetsPaquet),
    signature: sodium.to_base64(signature)
  });

  return `VLK2:${sodium.to_base64(sodium.from_string(enveloppe))}`;
}

export async function chiffrerMessage(
  texteClair: string,
  clePubDestinataire: Uint8Array,
  clePriveeExpediteur: Uint8Array,
  routeIdentites?: RouteIdentitesVlk2
): Promise<string> {
  const sodium = await getSodium();
  return chiffrerDonnees(
    sodium.from_string(texteClair),
    clePubDestinataire,
    clePriveeExpediteur,
    routeIdentites
  );
}

interface ParsedVlk2Envelope {
  octetsPaquet: Uint8Array;
  signature: Uint8Array;
  paquet: {
    version: 2;
    algorithme: 'AES-256-GCM';
    iv: string;
    cleScellee: string;
    donnees: string;
    emetteurEmpreinte?: string;
    recepteurEmpreinte?: string;
    emetteurNom?: string;
    recepteurNom?: string;
  };
}

const HEX_FINGERPRINT_REGEX = /^[0-9a-f]{64}$/i;

function parseVlk2Envelope(
  messageVLK2: string,
  sodium: Awaited<ReturnType<typeof getSodium>>
): ParsedVlk2Envelope {
  if (!messageVLK2.startsWith('VLK2:')) {
    throw new Error('Format de message Verrou invalide.');
  }

  let enveloppe: unknown;
  try {
    enveloppe = JSON.parse(sodium.to_string(sodium.from_base64(messageVLK2.slice(5))));
  } catch {
    throw new Error('Le message chiffré est invalide ou incomplet.');
  }
  if (
    !enveloppe ||
    typeof enveloppe !== 'object' ||
    !('paquet' in enveloppe) ||
    !('signature' in enveloppe) ||
    typeof enveloppe.paquet !== 'string' ||
    typeof enveloppe.signature !== 'string'
  ) {
    throw new Error('Le message chiffré ne contient pas les données attendues.');
  }

  let octetsPaquet: Uint8Array;
  let signature: Uint8Array;
  let paquet: unknown;
  try {
    octetsPaquet = sodium.from_base64(enveloppe.paquet);
    signature = sodium.from_base64(enveloppe.signature);
    paquet = JSON.parse(sodium.to_string(octetsPaquet));
  } catch {
    throw new Error('Les données du message chiffré sont invalides.');
  }

  if (
    !paquet ||
    typeof paquet !== 'object' ||
    !('iv' in paquet) ||
    !('cleScellee' in paquet) ||
    !('donnees' in paquet) ||
    !('version' in paquet) ||
    !('algorithme' in paquet) ||
    typeof paquet.iv !== 'string' ||
    typeof paquet.cleScellee !== 'string' ||
    typeof paquet.donnees !== 'string' ||
    paquet.version !== 2 ||
    paquet.algorithme !== 'AES-256-GCM'
  ) {
    throw new Error('Le paquet chiffré ne contient pas les données attendues.');
  }

  const record = paquet as Record<string, unknown>;
  const emetteurEmpreinte =
    typeof record.emetteurEmpreinte === 'string' ? record.emetteurEmpreinte.trim() : undefined;
  const recepteurEmpreinte =
    typeof record.recepteurEmpreinte === 'string' ? record.recepteurEmpreinte.trim() : undefined;

  if (emetteurEmpreinte !== undefined && !HEX_FINGERPRINT_REGEX.test(emetteurEmpreinte)) {
    throw new Error("L'identifiant d'émetteur dans l'enveloppe est invalide.");
  }
  if (recepteurEmpreinte !== undefined && !HEX_FINGERPRINT_REGEX.test(recepteurEmpreinte)) {
    throw new Error("L'identifiant de récepteur dans l'enveloppe est invalide.");
  }

  return {
    octetsPaquet,
    signature,
    paquet: {
      version: 2,
      algorithme: 'AES-256-GCM',
      iv: paquet.iv,
      cleScellee: paquet.cleScellee,
      donnees: paquet.donnees,
      emetteurEmpreinte,
      recepteurEmpreinte,
      emetteurNom: typeof record.emetteurNom === 'string' ? record.emetteurNom : undefined,
      recepteurNom: typeof record.recepteurNom === 'string' ? record.recepteurNom : undefined
    }
  };
}

async function unsealAndDecryptVlk2Packet(
  paquet: ParsedVlk2Envelope['paquet'],
  clePubDestinataire: Uint8Array,
  clePriveeDestinataire: Uint8Array,
  sodium: Awaited<ReturnType<typeof getSodium>>
): Promise<Uint8Array> {
  let cleContenu: Uint8Array;
  try {
    cleContenu = sodium.crypto_box_seal_open(
      sodium.from_base64(paquet.cleScellee),
      clePubDestinataire,
      clePriveeDestinataire
    );
  } catch {
    throw new Error('Ce message ne peut pas être ouvert avec votre clé privée.');
  }

  if (cleContenu.length !== AES_GCM_KEY_BYTES) {
    throw new Error('La clé de contenu du message est invalide.');
  }
  try {
    const cleAes = await crypto.subtle.importKey(
      'raw',
      copierEnArrayBuffer(cleContenu),
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );
    return new Uint8Array(await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: copierEnArrayBuffer(sodium.from_base64(paquet.iv)), tagLength: 128 },
      cleAes,
      copierEnArrayBuffer(sodium.from_base64(paquet.donnees))
    ));
  } catch {
    throw new Error('Échec du déchiffrement : données altérées ou message incomplet.');
  }
}

export async function dechiffrerDonnees(
  messageVLK2: string,
  clePubDestinataire: Uint8Array,
  clePriveeDestinataire: Uint8Array,
  clePubExpediteur: Uint8Array
): Promise<Uint8Array> {
  const sodium = await getSodium();
  const parsed = parseVlk2Envelope(messageVLK2, sodium);

  if (!sodium.crypto_sign_verify_detached(parsed.signature, parsed.octetsPaquet, clePubExpediteur)) {
    throw new Error("ALERTE : la signature de l'expéditeur est fausse ou le message a été modifié.");
  }

  return unsealAndDecryptVlk2Packet(
    parsed.paquet,
    clePubDestinataire,
    clePriveeDestinataire,
    sodium
  );
}

export interface IdentiteVerifiable {
  id: string;
  name: string;
  empreinte: string;
  sasCode: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
}

export interface IdentitesAuthentifiees {
  emetteurNom: string;
  emetteurEmpreinte: string;
  emetteurSas: string;
  recepteurEmpreinte: string;
  lieeDansSignature: boolean;
}

export async function identifierEtDechiffrerDonnees<T extends IdentiteVerifiable>(
  messageVLK2: string,
  clePubDestinataire: Uint8Array,
  clePriveeDestinataire: Uint8Array,
  contacts: readonly T[],
  blockedFingerprints: ReadonlySet<string>,
  verifierContactActif: (contact: T) => Promise<void>,
  recepteurEmpreinteAttendue?: string
): Promise<{ contact: T; donnees: Uint8Array; identitesAuthentifiees: IdentitesAuthentifiees }> {
  const sodium = await getSodium();
  const parsed = parseVlk2Envelope(messageVLK2, sodium);

  const matchedContact = contacts.find(contact => {
    try {
      return sodium.crypto_sign_verify_detached(
        parsed.signature,
        parsed.octetsPaquet,
        contact.clePubSignature
      );
    } catch {
      return false;
    }
  });

  if (!matchedContact) {
    if (contacts.length === 0) {
      throw new Error(
        'Aucun contact enregistré dans votre répertoire. Ajoutez d’abord l’expéditeur pour vérifier sa signature et déchiffrer ce message.'
      );
    }
    throw new Error(
      "Expéditeur non reconnu ou signature altérée : ajoutez la carte de cet expéditeur à vos contacts avant de déchiffrer."
    );
  }

  if (
    parsed.paquet.emetteurEmpreinte &&
    parsed.paquet.emetteurEmpreinte.toLowerCase() !== matchedContact.empreinte.toLowerCase()
  ) {
    throw new Error(
      "ALERTE : l'identifiant d'émetteur signé ne correspond pas à la clé vérifiée de ce contact."
    );
  }

  if (
    parsed.paquet.recepteurEmpreinte &&
    recepteurEmpreinteAttendue &&
    parsed.paquet.recepteurEmpreinte.toLowerCase() !== recepteurEmpreinteAttendue.toLowerCase()
  ) {
    throw new Error(
      "Identité du récepteur non conforme : cette enveloppe est authentifiée pour un autre destinataire."
    );
  }

  if (blockedFingerprints.has(matchedContact.empreinte)) {
    throw new Error(
      `Le contact « ${matchedContact.name} » est bloqué dans Paramètres > Clés & Confidentialité.`
    );
  }

  await verifierContactActif(matchedContact);

  const donnees = await unsealAndDecryptVlk2Packet(
    parsed.paquet,
    clePubDestinataire,
    clePriveeDestinataire,
    sodium
  );

  return {
    contact: matchedContact,
    donnees,
    identitesAuthentifiees: {
      emetteurNom: matchedContact.name,
      emetteurEmpreinte: matchedContact.empreinte,
      emetteurSas: matchedContact.sasCode,
      recepteurEmpreinte: parsed.paquet.recepteurEmpreinte ?? recepteurEmpreinteAttendue ?? '',
      lieeDansSignature: Boolean(parsed.paquet.emetteurEmpreinte && parsed.paquet.recepteurEmpreinte)
    }
  };
}

export async function dechiffrerMessage(
  messageVLK2: string,
  clePubDestinataire: Uint8Array,
  clePriveeDestinataire: Uint8Array,
  clePubExpediteur: Uint8Array
): Promise<string> {
  const sodium = await getSodium();
  const donnees = await dechiffrerDonnees(
    messageVLK2,
    clePubDestinataire,
    clePriveeDestinataire,
    clePubExpediteur
  );
  return sodium.to_string(donnees);
}
