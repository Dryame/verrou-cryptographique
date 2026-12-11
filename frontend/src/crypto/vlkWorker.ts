import type { IdentiteVerifiable } from './cryptoService';
import { getSodium } from './sodium';
import {
  chiffrerFluxVLK3,
  dechiffrerFluxVLK3,
  type Vlk3Header,
  type Vlk3PayloadMetadata
} from './vlkStream';

export type WorkerEncryptRequest = {
  type: 'encrypt';
  id: string;
  expediteurEmpreinte: string;
  destinataireEmpreinte: string;
  clePubDestinataire: Uint8Array;
  clePriveeExpediteur: Uint8Array;
  message: string;
  file?: Blob;
  fileName?: string;
  mimeType?: string;
  rawData?: Uint8Array;
  blockSize?: number;
};

export type SerializedContact = {
  id: string;
  name: string;
  empreinte: string;
  sasCode: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
};

export type WorkerDecryptRequest = {
  type: 'decrypt';
  id: string;
  source: Uint8Array | Blob;
  clePubDestinataire: Uint8Array;
  clePriveeDestinataire: Uint8Array;
  contacts: SerializedContact[];
  blockedFingerprints: string[];
  expectedRecipientFingerprint?: string;
};

export type WorkerIncomingMessage =
  | WorkerEncryptRequest
  | WorkerDecryptRequest
  | { type: 'abort'; id: string }
  | { type: 'verifyContactResult'; id: string; ok: boolean; error?: string };

export type WorkerOutgoingMessage =
  | { type: 'progress'; id: string; percent: number; stage: string }
  | {
      type: 'encryptSuccess';
      id: string;
      bytes: Uint8Array;
      header: Vlk3Header;
      msgId: string;
    }
  | { type: 'verifyContact'; id: string; contactFingerprint: string }
  | {
      type: 'decryptSuccess';
      id: string;
      contactFingerprint: string;
      header: Vlk3Header;
      meta: Vlk3PayloadMetadata;
      data: Uint8Array;
      totalDataBytes: number;
    }
  | { type: 'error'; id: string; aborted: boolean; message: string };

const activeControllers = new Map<string, AbortController>();
const pendingVerifications = new Map<
  string,
  { resolve: () => void; reject: (err: Error) => void }
>();

self.addEventListener('message', async (event: MessageEvent<WorkerIncomingMessage>) => {
  const payload = event.data;
  if (!payload) return;

  if (payload.type === 'abort') {
    activeControllers.get(payload.id)?.abort();
    const pending = pendingVerifications.get(payload.id);
    if (pending) {
      pendingVerifications.delete(payload.id);
      pending.reject(new DOMException('Opération cryptographique annulée.', 'AbortError'));
    }
    return;
  }

  if (payload.type === 'verifyContactResult') {
    const pending = pendingVerifications.get(payload.id);
    if (pending) {
      pendingVerifications.delete(payload.id);
      if (payload.ok) {
        pending.resolve();
      } else {
        pending.reject(new Error(payload.error || 'Vérification du contact échouée.'));
      }
    }
    return;
  }

  const controller = new AbortController();
  activeControllers.set(payload.id, controller);
  const sodium = await getSodium().catch(() => null);

  try {
    if (payload.type === 'encrypt') {
      try {
        const result = await chiffrerFluxVLK3({
          expediteurEmpreinte: payload.expediteurEmpreinte,
          destinataireEmpreinte: payload.destinataireEmpreinte,
          clePubDestinataire: payload.clePubDestinataire,
          clePriveeExpediteur: payload.clePriveeExpediteur,
          message: payload.message,
          file: payload.file,
          fileName: payload.fileName,
          mimeType: payload.mimeType,
          rawData: payload.rawData,
          blockSize: payload.blockSize,
          signal: controller.signal,
          onProgress: (percent, stage) => {
            const msg: WorkerOutgoingMessage = {
              type: 'progress',
              id: payload.id,
              percent,
              stage
            };
            self.postMessage(msg);
          }
        });

        const out: WorkerOutgoingMessage = {
          type: 'encryptSuccess',
          id: payload.id,
          bytes: result.bytes,
          header: result.header,
          msgId: result.msgId
        };
        (self as unknown as { postMessage: (m: unknown, t?: Transferable[]) => void }).postMessage(
          out,
          [result.bytes.buffer]
        );
      } finally {
        if (sodium) {
          sodium.memzero(payload.clePriveeExpediteur);
        } else {
          payload.clePriveeExpediteur.fill(0);
        }
      }
      return;
    }

    if (payload.type === 'decrypt') {
      try {
        const result = await dechiffrerFluxVLK3<IdentiteVerifiable>({
          source: payload.source,
          clePubDestinataire: payload.clePubDestinataire,
          clePriveeDestinataire: payload.clePriveeDestinataire,
          contacts: payload.contacts,
          blockedFingerprints: new Set(payload.blockedFingerprints),
          expectedRecipientFingerprint: payload.expectedRecipientFingerprint,
          signal: controller.signal,
          onProgress: (percent, stage) => {
            const msg: WorkerOutgoingMessage = {
              type: 'progress',
              id: payload.id,
              percent,
              stage
            };
            self.postMessage(msg);
          },
          verifyContactActive: contact =>
            new Promise<void>((resolve, reject) => {
              pendingVerifications.set(payload.id, { resolve, reject });
              const req: WorkerOutgoingMessage = {
                type: 'verifyContact',
                id: payload.id,
                contactFingerprint: contact.empreinte
              };
              self.postMessage(req);
            })
        });

        const out: WorkerOutgoingMessage = {
          type: 'decryptSuccess',
          id: payload.id,
          contactFingerprint: result.contact.empreinte,
          header: result.header,
          meta: result.meta,
          data: result.data,
          totalDataBytes: result.totalDataBytes
        };
        (self as unknown as { postMessage: (m: unknown, t?: Transferable[]) => void }).postMessage(
          out,
          [result.data.buffer]
        );
      } finally {
        if (sodium) {
          sodium.memzero(payload.clePriveeDestinataire);
        } else {
          payload.clePriveeDestinataire.fill(0);
        }
      }
    }
  } catch (error) {
    const aborted =
      (error instanceof DOMException && error.name === 'AbortError') ||
      (error instanceof Error && error.name === 'AbortError');
    const errMsg: WorkerOutgoingMessage = {
      type: 'error',
      id: payload.id,
      aborted,
      message: error instanceof Error ? error.message : 'Erreur de traitement VLK3.'
    };
    self.postMessage(errMsg);
  } finally {
    activeControllers.delete(payload.id);
    pendingVerifications.delete(payload.id);
  }
});
