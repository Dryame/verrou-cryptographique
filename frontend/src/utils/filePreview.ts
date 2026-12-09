import type { VaultCategory } from '../crypto/vaultStore';
import type { FichierPrevisualisable, PreviewKind } from '../types/workspace';

export function inferMimeType(fileName: string, providedMime?: string): string {
  const cleaned = providedMime?.trim().toLowerCase() ?? '';
  if (cleaned && cleaned !== 'application/octet-stream') return cleaned;
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.txt') || lower.endsWith('.log') || lower.endsWith('.md')) return 'text/plain';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return cleaned || 'application/octet-stream';
}

export function getPreviewKind(file: Pick<FichierPrevisualisable, 'name' | 'mimeType'>): PreviewKind {
  const mime = inferMimeType(file.name, file.mimeType);
  if (mime === 'image/svg+xml' || /\.svg$/i.test(file.name)) return 'text';
  if (mime === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(file.name)) return 'image';
  if (mime.startsWith('text/') || mime === 'application/json' || /\.(txt|md|csv|json|log)$/i.test(file.name)) return 'text';
  return 'document';
}

export function getVaultCategoryFromFile(fileName: string, mimeType?: string): VaultCategory {
  const kind = getPreviewKind({ name: fileName, mimeType: inferMimeType(fileName, mimeType) });
  if (kind === 'image') return 'image';
  if (kind === 'text') return 'text';
  return 'document';
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}
