export const MAX_OPEN_CIPHER_LENGTH = 3500;
const MAX_INVITE_FRAGMENT_LENGTH = 2048;
const MAX_OPEN_FRAGMENT_LENGTH = 8192;

export type ParsedMagicFragment =
  | { kind: 'invite'; cardText: string }
  | { kind: 'open'; cipherText: string };

function getAppBaseUrl(): string {
  const rawBase = import.meta.env.BASE_URL || '/';
  const resolved = new URL(rawBase, window.location.origin);
  return resolved.toString().replace(/\/+$/, '');
}

export function createInviteUrl(publicCard: string): string {
  const trimmed = publicCard.trim();
  if (!trimmed.startsWith('VERROU-CARTE:')) {
    throw new Error('Carte publique invalide pour générer un lien d’invitation.');
  }
  const baseUrl = getAppBaseUrl();
  return `${baseUrl}/#invite=${encodeURIComponent(trimmed)}`;
}

export function canCreateOpenMessageUrl(cipherOutput: string): boolean {
  const trimmed = cipherOutput.trim();
  return (
    (trimmed.startsWith('VLK3:') || trimmed.startsWith('VLK2:')) &&
    trimmed.length <= MAX_OPEN_CIPHER_LENGTH
  );
}

export function createOpenMessageUrl(cipherOutput: string): string | null {
  const trimmed = cipherOutput.trim();
  if (!canCreateOpenMessageUrl(trimmed)) {
    return null;
  }
  const baseUrl = getAppBaseUrl();
  return `${baseUrl}/#open=${encodeURIComponent(trimmed)}`;
}

export function extractCardFromScannedPayload(rawPayload: string): string {
  const trimmed = rawPayload.trim();
  if (!trimmed) {
    throw new Error('Le QR Code scanné est vide.');
  }
  if (trimmed.startsWith('VERROU-CARTE:')) {
    if (trimmed.length > MAX_INVITE_FRAGMENT_LENGTH) {
      throw new Error('La carte détectée dépasse la taille autorisée.');
    }
    return trimmed;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    throw new Error('QR Code non reconnu : aucune carte ou invitation FASOLOCK détectée.');
  }

  const parsed = parseMagicFragment(parsedUrl.hash);
  if (parsed?.kind === 'invite') {
    return parsed.cardText;
  }

  throw new Error('Ce QR Code ne contient pas d’invitation contact FASOLOCK.');
}

export function parseMagicFragment(hash: string): ParsedMagicFragment | null {
  if (!hash || !hash.startsWith('#')) {
    return null;
  }

  const raw = hash.slice(1).trim();
  if (!raw) {
    return null;
  }

  if (raw.startsWith('invite=')) {
    if (raw.length > MAX_INVITE_FRAGMENT_LENGTH) {
      return null;
    }
    try {
      const cardText = decodeURIComponent(raw.slice('invite='.length)).trim();
      if (!cardText.startsWith('VERROU-CARTE:')) {
        return null;
      }
      return { kind: 'invite', cardText };
    } catch {
      return null;
    }
  }

  if (raw.startsWith('open=')) {
    if (raw.length > MAX_OPEN_FRAGMENT_LENGTH) {
      return null;
    }
    try {
      const cipherText = decodeURIComponent(raw.slice('open='.length)).trim();
      if (!cipherText.startsWith('VLK3:') && !cipherText.startsWith('VLK2:')) {
        return null;
      }
      return { kind: 'open', cipherText };
    } catch {
      return null;
    }
  }

  return null;
}

export function clearMagicFragmentFromUrl(): void {
  try {
    if (window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
  } catch {
    // Ignore history API errors in restricted contexts
  }
}
