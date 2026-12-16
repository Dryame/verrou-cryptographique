export interface Contact {
  id: string;
  name: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
  empreinte: string;
  sasCode: string;
  verifiedOutOfBand?: boolean;
  verifiedAt?: string;
}

export interface FichierPrevisualisable {
  name: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  textContent?: string;
}

export type PreviewKind = 'pdf' | 'image' | 'text' | 'document';
