import type { VaultCategory } from '../crypto/vaultStore';
import { stripDisallowedControlAndBidiChars } from '../crypto/cryptoService';
import type { FichierPrevisualisable, PreviewKind } from '../types/workspace';

export type VerifiedRasterMime = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';

const VERIFIED_RASTER_MIMES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp'
]);

const UNSAFE_MARKUP_OR_ACTIVE_EXT = /\.(svg|svgz|html?|xhtml|xml|mhtml|pdf)$/i;
const UNSAFE_MARKUP_OR_ACTIVE_MIME = new Set<string>([
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'application/xml',
  'text/xml',
  'application/pdf'
]);

const SAFE_TEXT_EXT = /\.(txt|md|csv|json|log)$/i;
const SAFE_TEXT_MIME = new Set<string>([
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json'
]);

export function detectVerifiedRasterMime(bytes: Uint8Array): VerifiedRasterMime | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'image/gif';
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export function isTextLikelyBinary(bytes: Uint8Array): boolean {
  const sampleLimit = Math.min(bytes.length, 4096);
  for (let i = 0; i < sampleLimit; i += 1) {
    if (bytes[i] === 0) {
      return true;
    }
  }
  return false;
}

export function sanitizeDownloadFilename(rawName: string): string {
  const withoutPaths = rawName.split(/[\\/]/).pop() ?? '';
  const cleaned = stripDisallowedControlAndBidiChars(withoutPaths.normalize('NFC'))
    .replace(/[<>:"|?*]/g, '_')
    .replace(/^\.+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

  return cleaned || 'fichier-dechiffre.bin';
}

export function isSafePlainTextFile(fileName: string, providedMime?: string): boolean {
  const cleanedMime = providedMime?.trim().toLowerCase() ?? '';
  if (UNSAFE_MARKUP_OR_ACTIVE_EXT.test(fileName) || UNSAFE_MARKUP_OR_ACTIVE_MIME.has(cleanedMime)) {
    return false;
  }
  return SAFE_TEXT_EXT.test(fileName) || SAFE_TEXT_MIME.has(cleanedMime);
}

export function inferMimeType(fileName: string, providedMime?: string): string {
  const cleaned = providedMime?.trim().toLowerCase() ?? '';
  if (cleaned && cleaned !== 'application/octet-stream') return cleaned;
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.txt') || lower.endsWith('.log') || lower.endsWith('.md')) return 'text/plain';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.json')) return 'application/json';
  return 'application/octet-stream';
}

export function getPreviewKind(
  file: Pick<FichierPrevisualisable, 'name' | 'mimeType'>,
  bytes?: Uint8Array
): PreviewKind {
  if (bytes) {
    if (detectVerifiedRasterMime(bytes)) {
      return 'image';
    }
    if (isSafePlainTextFile(file.name, file.mimeType) && !isTextLikelyBinary(bytes)) {
      return 'text';
    }
    return 'document';
  }

  const mime = (file.mimeType || '').trim().toLowerCase();
  if (VERIFIED_RASTER_MIMES.has(mime)) {
    return 'image';
  }
  if (isSafePlainTextFile(file.name, mime)) {
    return 'text';
  }
  return 'document';
}

export function getVaultCategoryFromFile(fileName: string, mimeType?: string): VaultCategory {
  const mime = (mimeType || '').trim().toLowerCase();
  if (VERIFIED_RASTER_MIMES.has(mime)) return 'image';
  if (isSafePlainTextFile(fileName, mime)) return 'text';
  return 'document';
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}
