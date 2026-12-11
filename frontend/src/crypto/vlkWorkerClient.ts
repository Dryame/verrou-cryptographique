import type { IdentiteVerifiable } from './cryptoService';
import {
  chiffrerFluxVLK3,
  dechiffrerFluxVLK3,
  type Vlk3DecryptResult,
  type Vlk3EncryptResult,
  type Vlk3InputSource
} from './vlkStream';
import type {
  WorkerDecryptRequest,
  WorkerEncryptRequest,
  WorkerIncomingMessage,
  WorkerOutgoingMessage
} from './vlkWorker';

function canUseWebWorker(): boolean {
  return typeof Worker !== 'undefined' && typeof window !== 'undefined';
}

function createVlkWorker(): Worker {
  return new Worker(new URL('./vlkWorker.ts', import.meta.url), { type: 'module' });
}

export async function chiffrerFluxVLK3DansWorker(options: {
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
  signal?: AbortSignal;
  onProgress?: (percent: number, stage: string) => void;
}): Promise<Vlk3EncryptResult> {
  if (!canUseWebWorker()) {
    return chiffrerFluxVLK3(options);
  }

  const worker = createVlkWorker();
  const id = crypto.randomUUID();
  const skCopy = options.clePriveeExpediteur.slice();

  return new Promise<Vlk3EncryptResult>((resolve, reject) => {
    const cleanup = () => {
      skCopy.fill(0);
      options.signal?.removeEventListener('abort', onAbort);
      worker.terminate();
    };

    const onAbort = () => {
      const abortMsg: WorkerIncomingMessage = { type: 'abort', id };
      worker.postMessage(abortMsg);
      cleanup();
      reject(new DOMException('Chiffrement annulé par l’utilisateur.', 'AbortError'));
    };

    if (options.signal?.aborted) {
      cleanup();
      reject(new DOMException('Chiffrement annulé par l’utilisateur.', 'AbortError'));
      return;
    }
    options.signal?.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = (event: MessageEvent<WorkerOutgoingMessage>) => {
      const msg = event.data;
      if (!msg || msg.id !== id) return;
      if (msg.type === 'progress') {
        options.onProgress?.(msg.percent, msg.stage);
        return;
      }
      if (msg.type === 'encryptSuccess') {
        cleanup();
        resolve({ bytes: msg.bytes, header: msg.header, msgId: msg.msgId });
        return;
      }
      if (msg.type === 'error') {
        cleanup();
        reject(
          msg.aborted
            ? new DOMException(msg.message, 'AbortError')
            : new Error(msg.message)
        );
      }
    };

    worker.onerror = () => {
      cleanup();
      reject(new Error('Le Web Worker cryptographique a rencontré une erreur interne.'));
    };

    const req: WorkerEncryptRequest = {
      type: 'encrypt',
      id,
      expediteurEmpreinte: options.expediteurEmpreinte,
      destinataireEmpreinte: options.destinataireEmpreinte,
      clePubDestinataire: options.clePubDestinataire.slice(),
      clePriveeExpediteur: skCopy,
      message: options.message,
      file: options.file,
      fileName: options.fileName,
      mimeType: options.mimeType,
      rawData: options.rawData ? options.rawData.slice() : undefined,
      blockSize: options.blockSize
    };
    worker.postMessage(req, [req.clePriveeExpediteur.buffer]);
  });
}

export async function dechiffrerFluxVLK3DansWorker<T extends IdentiteVerifiable>(options: {
  source: Vlk3InputSource;
  clePubDestinataire: Uint8Array;
  clePriveeDestinataire: Uint8Array;
  contacts: readonly T[];
  blockedFingerprints: ReadonlySet<string>;
  verifyContactActive: (contact: T) => Promise<void>;
  expectedRecipientFingerprint?: string;
  signal?: AbortSignal;
  onProgress?: (percent: number, stage: string) => void;
}): Promise<Vlk3DecryptResult<T>> {
  const canTransferSource =
    options.source instanceof Uint8Array ||
    (typeof Blob !== 'undefined' && options.source instanceof Blob);

  if (!canUseWebWorker() || !canTransferSource) {
    return dechiffrerFluxVLK3(options);
  }

  const worker = createVlkWorker();
  const id = crypto.randomUUID();
  const skCopy = options.clePriveeDestinataire.slice();

  return new Promise<Vlk3DecryptResult<T>>((resolve, reject) => {
    const cleanup = () => {
      skCopy.fill(0);
      options.signal?.removeEventListener('abort', onAbort);
      worker.terminate();
    };

    const onAbort = () => {
      const abortMsg: WorkerIncomingMessage = { type: 'abort', id };
      worker.postMessage(abortMsg);
      cleanup();
      reject(new DOMException('Déchiffrement annulé par l’utilisateur.', 'AbortError'));
    };

    if (options.signal?.aborted) {
      cleanup();
      reject(new DOMException('Déchiffrement annulé par l’utilisateur.', 'AbortError'));
      return;
    }
    options.signal?.addEventListener('abort', onAbort, { once: true });

    worker.onmessage = async (event: MessageEvent<WorkerOutgoingMessage>) => {
      const msg = event.data;
      if (!msg || msg.id !== id) return;

      if (msg.type === 'progress') {
        options.onProgress?.(msg.percent, msg.stage);
        return;
      }

      if (msg.type === 'verifyContact') {
        const contact = options.contacts.find(
          c => c.empreinte.toLowerCase() === msg.contactFingerprint.toLowerCase()
        );
        if (!contact) {
          const reply: WorkerIncomingMessage = {
            type: 'verifyContactResult',
            id,
            ok: false,
            error: 'Contact introuvable lors de la vérification au registre.'
          };
          worker.postMessage(reply);
          return;
        }
        try {
          await options.verifyContactActive(contact);
          const reply: WorkerIncomingMessage = { type: 'verifyContactResult', id, ok: true };
          worker.postMessage(reply);
        } catch (err) {
          const reply: WorkerIncomingMessage = {
            type: 'verifyContactResult',
            id,
            ok: false,
            error: err instanceof Error ? err.message : 'Vérification du contact échouée.'
          };
          worker.postMessage(reply);
        }
        return;
      }

      if (msg.type === 'decryptSuccess') {
        cleanup();
        const contact = options.contacts.find(
          c => c.empreinte.toLowerCase() === msg.contactFingerprint.toLowerCase()
        );
        if (!contact) {
          reject(new Error('Contact introuvable après déchiffrement.'));
          return;
        }
        resolve({
          contact,
          header: msg.header,
          meta: msg.meta,
          data: msg.data,
          totalDataBytes: msg.totalDataBytes
        });
        return;
      }

      if (msg.type === 'error') {
        cleanup();
        reject(
          msg.aborted
            ? new DOMException(msg.message, 'AbortError')
            : new Error(msg.message)
        );
      }
    };

    worker.onerror = () => {
      cleanup();
      reject(new Error('Le Web Worker de déchiffrement a rencontré une erreur interne.'));
    };

    const req: WorkerDecryptRequest = {
      type: 'decrypt',
      id,
      source: options.source instanceof Uint8Array ? options.source.slice() : (options.source as Blob),
      clePubDestinataire: options.clePubDestinataire.slice(),
      clePriveeDestinataire: skCopy,
      contacts: options.contacts.map(c => ({
        id: c.id,
        name: c.name,
        empreinte: c.empreinte,
        sasCode: c.sasCode,
        clePubChiffrement: c.clePubChiffrement.slice(),
        clePubSignature: c.clePubSignature.slice()
      })),
      blockedFingerprints: Array.from(options.blockedFingerprints),
      expectedRecipientFingerprint: options.expectedRecipientFingerprint
    };
    worker.postMessage(req, [req.clePriveeDestinataire.buffer]);
  });
}
