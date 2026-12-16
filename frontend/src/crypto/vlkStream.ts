import type { IdentiteVerifiable } from './cryptoService';
import { getSodium } from './sodium';

export const VLK3_MAGIC = new Uint8Array([0x56, 0x4c, 0x4b, 0x33]); // "VLK3"
export const VLK3_ARMOR_PREFIX = 'VLK3:';
export const VLK3_DEFAULT_BLOCK_SIZE = 1024 * 1024; // 1 Mio
export const VLK3_MIN_BLOCK_SIZE = 1024; // 1 Kio
export const VLK3_MAX_BLOCK_SIZE = 8 * 1024 * 1024; // 8 Mio
export const VLK3_MAX_HEADER_BYTES = 4096; // 4 Kio max
export const VLK3_MAX_PADME_EXTRA_BYTES = 1024 * 1024; // +1 Mio max
export const VLK3_SIGNATURE_BYTES = 64;
export const VLK3_END_SENTINEL = 0x00000000;

const HEX_64_REGEX = /^[0-9a-f]{64}$/;
const HEX_32_REGEX = /^[0-9a-f]{32}$/;

export interface Vlk3Header {
  v: 3;
  expediteur: string;
  destinataire: string;
  msgId: string;
  ts: number;
  bloc: number;
  ss: string;
  cleScellee: string;
}

export interface Vlk3PayloadMetadata {
  t: 'message' | 'file';
  msg: string;
  name?: string;
  mimeType?: string;
  size?: number;
}

export interface Vlk3EncryptResult {
  bytes: Uint8Array;
  header: Vlk3Header;
  msgId: string;
}

export interface Vlk3DecryptResult<T extends IdentiteVerifiable = IdentiteVerifiable> {
  contact: T;
  header: Vlk3Header;
  meta: Vlk3PayloadMetadata;
  data: Uint8Array;
  totalDataBytes: number;
}

export interface Vlk3StagingAdapter {
  writeFrame: (index: number, rawFrameWithLen: Uint8Array) => Promise<void>;
  readFrame: (index: number) => Promise<Uint8Array>;
  cleanup: () => Promise<void>;
}

export type Vlk3InputSource =
  | Uint8Array
  | Blob
  | ReadableStream<Uint8Array>
  | (() => ReadableStream<Uint8Array> | AsyncIterable<Uint8Array>);

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Opération cryptographique annulée.', 'AbortError');
  }
}

export function computePadmePadding(
  payloadSize: number,
  maxExtra = VLK3_MAX_PADME_EXTRA_BYTES
): number {
  if (!Number.isFinite(payloadSize) || payloadSize <= 0) {
    return 0;
  }
  const e = Math.floor(Math.log2(payloadSize));
  if (e <= 0) {
    return 0;
  }
  const s = Math.floor(Math.log2(e)) + 1;
  const lastBits = e - s;
  if (lastBits <= 0) {
    return 0;
  }
  const step = 2 ** lastBits;
  const bitMask = step - 1;
  const padded = Math.floor((payloadSize + bitMask) / step) * step;
  const extra = Math.max(0, padded - payloadSize);
  return Math.min(extra, maxExtra);
}

export function isVlk3Binary(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === VLK3_MAGIC[0] &&
    bytes[1] === VLK3_MAGIC[1] &&
    bytes[2] === VLK3_MAGIC[2] &&
    bytes[3] === VLK3_MAGIC[3]
  );
}

export async function wrapVlk3Armor(bytes: Uint8Array): Promise<string> {
  const sodium = await getSodium();
  return `${VLK3_ARMOR_PREFIX}${sodium.to_base64(bytes, sodium.base64_variants.ORIGINAL)}`;
}

export async function unwrapVlk3Armor(armored: string): Promise<Uint8Array> {
  const trimmed = armored.trim();
  if (!trimmed.startsWith(VLK3_ARMOR_PREFIX)) {
    throw new Error('Format VLK3 invalide.');
  }
  const sodium = await getSodium();
  try {
    return sodium.from_base64(
      trimmed.slice(VLK3_ARMOR_PREFIX.length),
      sodium.base64_variants.ORIGINAL
    );
  } catch {
    throw new Error('Contenu VLK3 encodé invalide ou tronqué.');
  }
}

function uint32ToBe(value: number): Uint8Array {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setUint32(0, value >>> 0, false);
  return buf;
}

function readUint32Be(bytes: Uint8Array, offset = 0): number {
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, false);
}

function computeVlk3Ad(
  headerLenBytes: Uint8Array,
  headerBytes: Uint8Array,
  sodium: Awaited<ReturnType<typeof getSodium>>
): Uint8Array {
  const prefix = sodium.from_string('VERROU-AD-V1\n');
  const adInput = new Uint8Array(prefix.length + headerLenBytes.length + headerBytes.length);
  adInput.set(prefix, 0);
  adInput.set(headerLenBytes, prefix.length);
  adInput.set(headerBytes, prefix.length + headerLenBytes.length);
  return sodium.crypto_generichash(32, adInput, null);
}

function parseAndValidateHeader(
  headerBytes: Uint8Array,
  sodium: Awaited<ReturnType<typeof getSodium>>
): { header: Vlk3Header; ssBytes: Uint8Array; sealedKeyBytes: Uint8Array } {
  let raw: unknown;
  try {
    raw = JSON.parse(sodium.to_string(headerBytes));
  } catch {
    throw new Error('En-tête VLK3 illisible (JSON invalide).');
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('En-tête VLK3 invalide.');
  }

  const obj = raw as Record<string, unknown>;
  if (
    obj.v !== 3 ||
    typeof obj.expediteur !== 'string' ||
    typeof obj.destinataire !== 'string' ||
    typeof obj.msgId !== 'string' ||
    typeof obj.ts !== 'number' ||
    !Number.isFinite(obj.ts) ||
    obj.ts <= 0 ||
    typeof obj.bloc !== 'number' ||
    !Number.isInteger(obj.bloc) ||
    obj.bloc < VLK3_MIN_BLOCK_SIZE ||
    obj.bloc > VLK3_MAX_BLOCK_SIZE ||
    typeof obj.ss !== 'string' ||
    typeof obj.cleScellee !== 'string'
  ) {
    throw new Error('Champs d’en-tête VLK3 invalides ou manquants.');
  }

  const expediteur = obj.expediteur.toLowerCase();
  const destinataire = obj.destinataire.toLowerCase();
  const msgId = obj.msgId.toLowerCase();
  if (!HEX_64_REGEX.test(expediteur) || !HEX_64_REGEX.test(destinataire)) {
    throw new Error('Empreintes d’identité invalides dans l’en-tête VLK3.');
  }
  if (!HEX_32_REGEX.test(msgId)) {
    throw new Error('Identifiant de message (msgId) invalide dans l’en-tête VLK3.');
  }

  let ssBytes: Uint8Array;
  let sealedKeyBytes: Uint8Array;
  try {
    ssBytes = sodium.from_base64(obj.ss, sodium.base64_variants.ORIGINAL);
    sealedKeyBytes = sodium.from_base64(obj.cleScellee, sodium.base64_variants.ORIGINAL);
  } catch {
    throw new Error('Paramètres cryptographiques base64 invalides dans l’en-tête VLK3.');
  }

  if (ssBytes.length !== sodium.crypto_secretstream_xchacha20poly1305_HEADERBYTES) {
    throw new Error('En-tête secretstream VLK3 de taille invalide.');
  }
  if (sealedKeyBytes.length !== 32 + sodium.crypto_box_SEALBYTES) {
    throw new Error('Clé de session scellée VLK3 de taille invalide.');
  }

  return {
    header: {
      v: 3,
      expediteur,
      destinataire,
      msgId,
      ts: obj.ts,
      bloc: obj.bloc,
      ss: obj.ss,
      cleScellee: obj.cleScellee
    },
    ssBytes,
    sealedKeyBytes
  };
}

class BufferedByteReader {
  private buffer = new Uint8Array(0);
  private offset = 0;
  private eof = false;
  private iterator: AsyncIterator<Uint8Array>;

  constructor(iterable: AsyncIterable<Uint8Array>) {
    this.iterator = iterable[Symbol.asyncIterator]();
  }

  private compactIfNeeded() {
    if (this.offset > 0 && this.offset >= this.buffer.length) {
      this.buffer = new Uint8Array(0);
      this.offset = 0;
    } else if (this.offset > 65536) {
      this.buffer = this.buffer.slice(this.offset);
      this.offset = 0;
    }
  }

  async readExact(length: number, signal?: AbortSignal): Promise<Uint8Array | null> {
    if (length === 0) return new Uint8Array(0);
    while (this.buffer.length - this.offset < length) {
      throwIfAborted(signal);
      if (this.eof) {
        return null;
      }
      const next = await this.iterator.next();
      if (next.done) {
        this.eof = true;
        break;
      }
      const chunk = next.value;
      if (!chunk || chunk.byteLength === 0) continue;
      const remaining = this.buffer.length - this.offset;
      const merged = new Uint8Array(remaining + chunk.byteLength);
      if (remaining > 0) {
        merged.set(this.buffer.subarray(this.offset), 0);
      }
      merged.set(chunk, remaining);
      this.buffer = merged;
      this.offset = 0;
    }

    if (this.buffer.length - this.offset < length) {
      return null;
    }

    const out = this.buffer.slice(this.offset, this.offset + length);
    this.offset += length;
    this.compactIfNeeded();
    return out;
  }

  async assertEof(signal?: AbortSignal): Promise<void> {
    if (this.buffer.length - this.offset > 0) {
      throw new Error('Conteneur VLK3 corrompu : données excédentaires après la signature.');
    }
    while (!this.eof) {
      throwIfAborted(signal);
      const next = await this.iterator.next();
      if (next.done) {
        this.eof = true;
        return;
      }
      if (next.value && next.value.byteLength > 0) {
        throw new Error('Conteneur VLK3 corrompu : données excédentaires après la signature.');
      }
    }
  }
}

async function* iterateBlob(blob: Blob, chunkSize = 256 * 1024): AsyncIterable<Uint8Array> {
  let pos = 0;
  while (pos < blob.size) {
    const end = Math.min(blob.size, pos + chunkSize);
    const ab = await blob.slice(pos, end).arrayBuffer();
    yield new Uint8Array(ab);
    pos = end;
  }
}

async function* iterateUint8Array(bytes: Uint8Array, chunkSize = 256 * 1024): AsyncIterable<Uint8Array> {
  let pos = 0;
  while (pos < bytes.byteLength) {
    const end = Math.min(bytes.byteLength, pos + chunkSize);
    yield bytes.subarray(pos, end);
    pos = end;
  }
}

async function* iterateReadableStream(stream: ReadableStream<Uint8Array>): AsyncIterable<Uint8Array> {
  const reader = stream.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) yield value;
    }
  } finally {
    reader.releaseLock();
  }
}

function sourceToIterable(source: Vlk3InputSource): {
  iterable: AsyncIterable<Uint8Array>;
  reReadable: boolean;
  totalBytesHint?: number;
} {
  if (source instanceof Uint8Array) {
    return {
      iterable: iterateUint8Array(source),
      reReadable: true,
      totalBytesHint: source.byteLength
    };
  }
  if (typeof Blob !== 'undefined' && source instanceof Blob) {
    return {
      iterable: iterateBlob(source),
      reReadable: true,
      totalBytesHint: source.size
    };
  }
  if (typeof source === 'function') {
    const produced = source();
    if (typeof ReadableStream !== 'undefined' && produced instanceof ReadableStream) {
      return { iterable: iterateReadableStream(produced), reReadable: true };
    }
    return { iterable: produced as AsyncIterable<Uint8Array>, reReadable: true };
  }
  return {
    iterable: iterateReadableStream(source as ReadableStream<Uint8Array>),
    reReadable: false
  };
}

function createInMemoryStagingAdapter(): Vlk3StagingAdapter {
  const frames = new Map<number, Uint8Array>();
  return {
    async writeFrame(index, rawFrameWithLen) {
      frames.set(index, rawFrameWithLen);
    },
    async readFrame(index) {
      const frame = frames.get(index);
      if (!frame) {
        throw new Error(`Bloc temporaire manquant lors de la passe 2 (#${index}).`);
      }
      return frame;
    },
    async cleanup() {
      frames.clear();
    }
  };
}

export async function chiffrerFluxVLK3(options: {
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
  sink?: (chunk: Uint8Array) => Promise<void> | void;
}): Promise<Vlk3EncryptResult> {
  const sodium = await getSodium();
  throwIfAborted(options.signal);

  const expediteur = options.expediteurEmpreinte.trim().toLowerCase();
  const destinataire = options.destinataireEmpreinte.trim().toLowerCase();
  if (!HEX_64_REGEX.test(expediteur) || !HEX_64_REGEX.test(destinataire)) {
    throw new Error('Empreinte émetteur ou destinataire invalide pour VLK3.');
  }

  const blockSize = options.blockSize ?? VLK3_DEFAULT_BLOCK_SIZE;
  if (!Number.isInteger(blockSize) || blockSize < VLK3_MIN_BLOCK_SIZE || blockSize > VLK3_MAX_BLOCK_SIZE) {
    throw new Error('Taille de bloc VLK3 hors bornes.');
  }

  const isFile = Boolean(options.file || options.rawData);
  const payloadSize = options.file
    ? options.file.size
    : options.rawData
      ? options.rawData.byteLength
      : sodium.from_string(options.message).byteLength;

  const metaPayload: Vlk3PayloadMetadata = isFile
    ? {
        t: 'file',
        msg: options.message,
        name: options.fileName || (options.file && 'name' in options.file ? String(options.file.name) : 'fichier'),
        mimeType: options.mimeType || options.file?.type || 'application/octet-stream',
        size: payloadSize
      }
    : {
        t: 'message',
        msg: '',
        size: payloadSize
      };

  const msgIdBytes = sodium.randombytes_buf(16);
  const msgId = sodium.to_hex(msgIdBytes);
  const cleFlux = sodium.crypto_secretstream_xchacha20poly1305_keygen();

  try {
    const pushSession = sodium.crypto_secretstream_xchacha20poly1305_init_push(cleFlux);
    const cleScellee = sodium.crypto_box_seal(cleFlux, options.clePubDestinataire);

    const header: Vlk3Header = {
      v: 3,
      expediteur,
      destinataire,
      msgId,
      ts: Date.now(),
      bloc: blockSize,
      ss: sodium.to_base64(pushSession.header, sodium.base64_variants.ORIGINAL),
      cleScellee: sodium.to_base64(cleScellee, sodium.base64_variants.ORIGINAL)
    };

    const headerBytes = sodium.from_string(JSON.stringify(header));
    if (headerBytes.byteLength === 0 || headerBytes.byteLength > VLK3_MAX_HEADER_BYTES) {
      throw new Error('En-tête VLK3 dépasse la taille maximale de 4 Kio.');
    }
    const headerLenBytes = uint32ToBe(headerBytes.byteLength);
    const adBytes = computeVlk3Ad(headerLenBytes, headerBytes, sodium);

    const outputChunks: Uint8Array[] = [];
    let totalOutputBytes = 0;
    const streamHasher = sodium.crypto_generichash_init(null, VLK3_SIGNATURE_BYTES);

    const emit = async (chunk: Uint8Array) => {
      sodium.crypto_generichash_update(streamHasher, chunk);
      if (options.sink) {
        await options.sink(chunk);
      } else {
        outputChunks.push(chunk);
        totalOutputBytes += chunk.byteLength;
      }
    };

    const emitFrame = async (cipherFrame: Uint8Array) => {
      const frameLenBytes = uint32ToBe(cipherFrame.byteLength);
      const combined = new Uint8Array(4 + cipherFrame.byteLength);
      combined.set(frameLenBytes, 0);
      combined.set(cipherFrame, 4);
      await emit(combined);
    };

    options.onProgress?.(2, 'Préparation de l’en-tête VLK3…');
    await emit(VLK3_MAGIC);
    await emit(headerLenBytes);
    await emit(headerBytes);

    // Block 0: Encrypted metadata
    const metaBytes = sodium.from_string(JSON.stringify(metaPayload));
    const frame0 = sodium.crypto_secretstream_xchacha20poly1305_push(
      pushSession.state,
      metaBytes,
      adBytes,
      sodium.crypto_secretstream_xchacha20poly1305_TAG_PUSH
    );
    sodium.memzero(metaBytes);
    await emitFrame(frame0);

    // Blocks 1..N: Data payload chunks
    if (options.file) {
      let processed = 0;
      const total = Math.max(1, options.file.size);
      for await (const chunk of iterateBlob(options.file, blockSize)) {
        throwIfAborted(options.signal);
        const encryptedChunk = sodium.crypto_secretstream_xchacha20poly1305_push(
          pushSession.state,
          chunk,
          adBytes,
          sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE
        );
        await emitFrame(encryptedChunk);
        processed += chunk.byteLength;
        options.onProgress?.(Math.min(92, Math.round((processed / total) * 88) + 4), 'Chiffrement en flux…');
      }
    } else if (options.rawData) {
      let offset = 0;
      const total = Math.max(1, options.rawData.byteLength);
      while (offset < options.rawData.byteLength) {
        throwIfAborted(options.signal);
        const end = Math.min(options.rawData.byteLength, offset + blockSize);
        const slice = options.rawData.subarray(offset, end);
        const encryptedChunk = sodium.crypto_secretstream_xchacha20poly1305_push(
          pushSession.state,
          slice,
          adBytes,
          sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE
        );
        await emitFrame(encryptedChunk);
        offset = end;
        options.onProgress?.(Math.min(92, Math.round((offset / total) * 88) + 4), 'Chiffrement en flux…');
      }
    } else {
      const msgBytes = sodium.from_string(options.message);
      let offset = 0;
      while (offset < msgBytes.byteLength) {
        throwIfAborted(options.signal);
        const end = Math.min(msgBytes.byteLength, offset + blockSize);
        const slice = msgBytes.subarray(offset, end);
        const encryptedChunk = sodium.crypto_secretstream_xchacha20poly1305_push(
          pushSession.state,
          slice,
          adBytes,
          sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE
        );
        await emitFrame(encryptedChunk);
        offset = end;
      }
      sodium.memzero(msgBytes);
    }

    // Final block: Padmé padding capped at +1 MiB max zeros with TAG_FINAL
    const padLength = computePadmePadding(payloadSize, VLK3_MAX_PADME_EXTRA_BYTES);
    const padBytes = new Uint8Array(padLength);
    const finalFrame = sodium.crypto_secretstream_xchacha20poly1305_push(
      pushSession.state,
      padBytes,
      adBytes,
      sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL
    );
    await emitFrame(finalFrame);

    // End-of-frames sentinel (uint32 0)
    await emit(uint32ToBe(VLK3_END_SENTINEL));

    // Footer Ed25519 signature over VERROU-MSG-V1\n + BLAKE2b(stream)
    const streamDigest = sodium.crypto_generichash_final(streamHasher, VLK3_SIGNATURE_BYTES);
    const sigDomain = sodium.from_string('VERROU-MSG-V1\n');
    const sigInput = new Uint8Array(sigDomain.length + streamDigest.length);
    sigInput.set(sigDomain, 0);
    sigInput.set(streamDigest, sigDomain.length);
    const signature = sodium.crypto_sign_detached(sigInput, options.clePriveeExpediteur);

    if (options.sink) {
      await options.sink(signature);
    } else {
      outputChunks.push(signature);
      totalOutputBytes += signature.byteLength;
    }

    options.onProgress?.(100, 'Enveloppe VLK3 scellée.');

    if (options.sink) {
      return { bytes: new Uint8Array(0), header, msgId };
    }

    const result = new Uint8Array(totalOutputBytes);
    let cursor = 0;
    for (const part of outputChunks) {
      result.set(part, cursor);
      cursor += part.byteLength;
    }
    return { bytes: result, header, msgId };
  } finally {
    sodium.memzero(cleFlux);
  }
}

export async function dechiffrerFluxVLK3<T extends IdentiteVerifiable>(options: {
  source: Vlk3InputSource;
  clePubDestinataire: Uint8Array;
  clePriveeDestinataire: Uint8Array;
  contacts: readonly T[];
  blockedFingerprints: ReadonlySet<string>;
  verifyContactActive: (contact: T) => Promise<void>;
  expectedRecipientFingerprint?: string;
  signal?: AbortSignal;
  onProgress?: (percent: number, stage: string) => void;
  stagingFactory?: () => Promise<Vlk3StagingAdapter>;
  onDecryptedChunk?: (
    chunk: Uint8Array,
    meta: Vlk3PayloadMetadata,
    chunkIndex: number
  ) => Promise<void> | void;
}): Promise<Vlk3DecryptResult<T>> {
  const sodium = await getSodium();
  throwIfAborted(options.signal);

  const descriptor = sourceToIterable(options.source);
  const staging = !descriptor.reReadable
    ? await (options.stagingFactory ? options.stagingFactory() : Promise.resolve(createInMemoryStagingAdapter()))
    : null;

  try {
    // =========================================================================
    // PASSE 1 : Lecture intégrale + vérification signature Ed25519 + statut registre
    //           Aucun octet en clair n'est déchiffré lors de la passe 1.
    // =========================================================================
    options.onProgress?.(5, 'Passe 1/2 : vérification de l’intégrité et de la signature…');
    const reader1 = new BufferedByteReader(descriptor.iterable);
    const pass1Hasher = sodium.crypto_generichash_init(null, VLK3_SIGNATURE_BYTES);

    const magic1 = await reader1.readExact(4, options.signal);
    if (!magic1 || !isVlk3Binary(magic1)) {
      throw new Error('En-tête magique VLK3 manquant ou invalide.');
    }
    sodium.crypto_generichash_update(pass1Hasher, magic1);

    const headerLenBytes1 = await reader1.readExact(4, options.signal);
    if (!headerLenBytes1) {
      throw new Error('Conteneur VLK3 tronqué (longueur d’en-tête manquante).');
    }
    const headerLen1 = readUint32Be(headerLenBytes1, 0);
    if (headerLen1 === 0 || headerLen1 > VLK3_MAX_HEADER_BYTES) {
      throw new Error('Taille d’en-tête VLK3 invalide ou supérieure à 4 Kio.');
    }
    sodium.crypto_generichash_update(pass1Hasher, headerLenBytes1);

    const headerBytes1 = await reader1.readExact(headerLen1, options.signal);
    if (!headerBytes1) {
      throw new Error('Conteneur VLK3 tronqué (en-tête incomplet).');
    }
    sodium.crypto_generichash_update(pass1Hasher, headerBytes1);

    const { header: header1, ssBytes, sealedKeyBytes } = parseAndValidateHeader(headerBytes1, sodium);

    if (
      options.expectedRecipientFingerprint &&
      header1.destinataire !== options.expectedRecipientFingerprint.trim().toLowerCase()
    ) {
      throw new Error(
        'Identité du récepteur non conforme : ce flux VLK3 est chiffré pour un autre destinataire.'
      );
    }

    const matchedContact = options.contacts.find(
      c => c.empreinte.toLowerCase() === header1.expediteur
    );
    if (!matchedContact) {
      if (options.contacts.length === 0) {
        throw new Error(
          'Aucun contact enregistré dans votre répertoire. Ajoutez d’abord l’expéditeur avant de déchiffrer.'
        );
      }
      throw new Error(
        'Expéditeur non reconnu : ajoutez la carte de cet expéditeur à vos contacts avant de déchiffrer.'
      );
    }

    if (options.blockedFingerprints.has(matchedContact.empreinte)) {
      throw new Error(
        `Le contact « ${matchedContact.name} » est bloqué dans Paramètres > Clés & Confidentialité.`
      );
    }

    const maxFrameCipherBytes =
      header1.bloc + sodium.crypto_secretstream_xchacha20poly1305_ABYTES + VLK3_MAX_HEADER_BYTES;
    let frameCount1 = 0;
    let pass1BytesRead = 8 + headerLen1;

    while (true) {
      throwIfAborted(options.signal);
      const lenBuf = await reader1.readExact(4, options.signal);
      if (!lenBuf) {
        throw new Error('Conteneur VLK3 tronqué avant le marqueur de fin.');
      }
      sodium.crypto_generichash_update(pass1Hasher, lenBuf);
      pass1BytesRead += 4;

      const frameLen = readUint32Be(lenBuf, 0);
      if (frameLen === VLK3_END_SENTINEL) {
        break;
      }
      if (frameLen > maxFrameCipherBytes || frameLen < sodium.crypto_secretstream_xchacha20poly1305_ABYTES) {
        throw new Error('Taille de bloc chiffré VLK3 incohérente ou corrompue.');
      }

      const cipherFrame = await reader1.readExact(frameLen, options.signal);
      if (!cipherFrame) {
        throw new Error(`Conteneur VLK3 tronqué au bloc #${frameCount1}.`);
      }
      sodium.crypto_generichash_update(pass1Hasher, cipherFrame);
      pass1BytesRead += frameLen;

      if (staging) {
        const combined = new Uint8Array(4 + frameLen);
        combined.set(lenBuf, 0);
        combined.set(cipherFrame, 4);
        await staging.writeFrame(frameCount1, combined);
      }

      frameCount1 += 1;
      if (descriptor.totalBytesHint && descriptor.totalBytesHint > 0) {
        const pct = Math.min(45, Math.round((pass1BytesRead / descriptor.totalBytesHint) * 40) + 5);
        options.onProgress?.(pct, 'Passe 1/2 : vérification du flux chiffré…');
      }
    }

    if (frameCount1 < 2) {
      throw new Error('Conteneur VLK3 incomplet : blocs obligatoires manquants.');
    }

    const signature1 = await reader1.readExact(VLK3_SIGNATURE_BYTES, options.signal);
    if (!signature1) {
      throw new Error('Conteneur VLK3 tronqué : signature Ed25519 manquante.');
    }
    await reader1.assertEof(options.signal);

    const pass1Digest = sodium.crypto_generichash_final(pass1Hasher, VLK3_SIGNATURE_BYTES);
    const sigDomain = sodium.from_string('VERROU-MSG-V1\n');
    const sigMsg1 = new Uint8Array(sigDomain.length + pass1Digest.length);
    sigMsg1.set(sigDomain, 0);
    sigMsg1.set(pass1Digest, sigDomain.length);

    let sigOk = false;
    try {
      sigOk = sodium.crypto_sign_verify_detached(
        signature1,
        sigMsg1,
        matchedContact.clePubSignature
      );
    } catch {
      sigOk = false;
    }
    if (!sigOk) {
      throw new Error(
        'ALERTE : la signature Ed25519 du flux VLK3 est invalide ou le conteneur a été altéré.'
      );
    }

    // Contact revocation check against signed registry
    await options.verifyContactActive(matchedContact);

    // =========================================================================
    // PASSE 2 : Relecture authentifiée + secretstream_pull avec AD VERROU-AD-V1
    // =========================================================================
    options.onProgress?.(50, 'Passe 2/2 : déchiffrement authentifié des blocs…');

    let cleFlux: Uint8Array;
    try {
      cleFlux = sodium.crypto_box_seal_open(
        sealedKeyBytes,
        options.clePubDestinataire,
        options.clePriveeDestinataire
      );
    } catch {
      throw new Error('Ce flux VLK3 ne peut pas être ouvert avec votre clé privée.');
    }

    const dataChunks: Uint8Array[] = [];
    let totalDataBytes = 0;

    try {
      if (cleFlux.length !== sodium.crypto_secretstream_xchacha20poly1305_KEYBYTES) {
        throw new Error('Clé de session VLK3 de taille invalide.');
      }

      const pullState = sodium.crypto_secretstream_xchacha20poly1305_init_pull(ssBytes, cleFlux);
      const pass2Hasher = sodium.crypto_generichash_init(null, VLK3_SIGNATURE_BYTES);
      let meta: Vlk3PayloadMetadata | null = null;
      let seenFinal = false;

      if (staging) {
        sodium.crypto_generichash_update(pass2Hasher, magic1);
        sodium.crypto_generichash_update(pass2Hasher, headerLenBytes1);
        sodium.crypto_generichash_update(pass2Hasher, headerBytes1);
        const adBytes = computeVlk3Ad(headerLenBytes1, headerBytes1, sodium);

        for (let idx = 0; idx < frameCount1; idx += 1) {
          throwIfAborted(options.signal);
          const rawFrame = await staging.readFrame(idx);
          sodium.crypto_generichash_update(pass2Hasher, rawFrame);
          const cipherFrame = rawFrame.subarray(4);

          const pulled = sodium.crypto_secretstream_xchacha20poly1305_pull(
            pullState,
            cipherFrame,
            adBytes
          );
          if (!pulled) {
            throw new Error(`Échec d’authentification AEAD au bloc #${idx}.`);
          }

          if (idx === 0) {
            if (pulled.tag !== sodium.crypto_secretstream_xchacha20poly1305_TAG_PUSH) {
              throw new Error('Bloc 0 invalide dans le flux VLK3.');
            }
            meta = parsePayloadMetadata(pulled.message, sodium);
          } else if (pulled.tag === sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL) {
            if (idx !== frameCount1 - 1) {
              throw new Error('Marqueur TAG_FINAL détecté avant la fin du flux.');
            }
            validatePadmePaddingBlock(pulled.message);
            seenFinal = true;
          } else if (pulled.tag === sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE) {
            if (!meta) {
              throw new Error('Bloc de données reçu avant les métadonnées.');
            }
            totalDataBytes += pulled.message.byteLength;
            if (options.onDecryptedChunk) {
              await options.onDecryptedChunk(pulled.message, meta, idx - 1);
            } else {
              dataChunks.push(pulled.message);
            }
          } else {
            throw new Error('Tag secretstream inattendu dans le flux VLK3.');
          }
          options.onProgress?.(
            50 + Math.min(48, Math.round(((idx + 1) / frameCount1) * 48)),
            'Passe 2/2 : déchiffrement authentifié…'
          );
        }
        sodium.crypto_generichash_update(pass2Hasher, uint32ToBe(VLK3_END_SENTINEL));
      } else {
        // Re-open original source for independent Pass 2 check (catches source mutation between passes!)
        const descriptor2 = sourceToIterable(options.source);
        const reader2 = new BufferedByteReader(descriptor2.iterable);

        const magic2 = await reader2.readExact(4, options.signal);
        const headerLenBytes2 = await reader2.readExact(4, options.signal);
        if (
          !magic2 ||
          !headerLenBytes2 ||
          !sodium.memcmp(magic1, magic2) ||
          !sodium.memcmp(headerLenBytes1, headerLenBytes2)
        ) {
          throw new Error(
            'Alerte : la source a été modifiée entre les deux passes de vérification.'
          );
        }
        const headerBytes2 = await reader2.readExact(headerLen1, options.signal);
        if (!headerBytes2 || !sodium.memcmp(headerBytes1, headerBytes2)) {
          throw new Error(
            'Alerte : l’en-tête de la source a été modifié entre les deux passes.'
          );
        }

        sodium.crypto_generichash_update(pass2Hasher, magic2);
        sodium.crypto_generichash_update(pass2Hasher, headerLenBytes2);
        sodium.crypto_generichash_update(pass2Hasher, headerBytes2);
        const adBytes = computeVlk3Ad(headerLenBytes2, headerBytes2, sodium);

        let idx = 0;
        while (true) {
          throwIfAborted(options.signal);
          const lenBuf2 = await reader2.readExact(4, options.signal);
          if (!lenBuf2) {
            throw new Error('Source tronquée pendant la seconde passe.');
          }
          sodium.crypto_generichash_update(pass2Hasher, lenBuf2);
          const frameLen2 = readUint32Be(lenBuf2, 0);
          if (frameLen2 === VLK3_END_SENTINEL) {
            break;
          }
          if (
            frameLen2 > maxFrameCipherBytes ||
            frameLen2 < sodium.crypto_secretstream_xchacha20poly1305_ABYTES
          ) {
            throw new Error('Taille de bloc invalide détectée lors de la passe 2.');
          }
          const cipherFrame2 = await reader2.readExact(frameLen2, options.signal);
          if (!cipherFrame2) {
            throw new Error('Source modifiée ou tronquée pendant la passe 2.');
          }
          sodium.crypto_generichash_update(pass2Hasher, cipherFrame2);

          const pulled = sodium.crypto_secretstream_xchacha20poly1305_pull(
            pullState,
            cipherFrame2,
            adBytes
          );
          if (!pulled) {
            throw new Error(`Échec d’authentification AEAD au bloc #${idx}.`);
          }

          if (idx === 0) {
            if (pulled.tag !== sodium.crypto_secretstream_xchacha20poly1305_TAG_PUSH) {
              throw new Error('Bloc 0 invalide dans le flux VLK3.');
            }
            meta = parsePayloadMetadata(pulled.message, sodium);
          } else if (pulled.tag === sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL) {
            validatePadmePaddingBlock(pulled.message);
            seenFinal = true;
          } else if (pulled.tag === sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE) {
            if (seenFinal || !meta) {
              throw new Error('Ordre des blocs invalide dans le flux VLK3.');
            }
            totalDataBytes += pulled.message.byteLength;
            if (options.onDecryptedChunk) {
              await options.onDecryptedChunk(pulled.message, meta, idx - 1);
            } else {
              dataChunks.push(pulled.message);
            }
          } else {
            throw new Error('Tag secretstream inattendu dans le flux VLK3.');
          }

          idx += 1;
          options.onProgress?.(
            50 + Math.min(48, Math.round((idx / frameCount1) * 48)),
            'Passe 2/2 : déchiffrement authentifié…'
          );
        }

        if (idx !== frameCount1) {
          throw new Error(
            'Alerte : le nombre de blocs de la source a changé entre les deux passes.'
          );
        }
        const signature2 = await reader2.readExact(VLK3_SIGNATURE_BYTES, options.signal);
        if (!signature2 || !sodium.memcmp(signature1, signature2)) {
          throw new Error(
            'Alerte : la signature de la source a été modifiée entre les deux passes.'
          );
        }
        await reader2.assertEof(options.signal);
      }

      if (!seenFinal || !meta) {
        throw new Error('Flux VLK3 incomplet : bloc final TAG_FINAL manquant.');
      }

      const pass2Digest = sodium.crypto_generichash_final(pass2Hasher, VLK3_SIGNATURE_BYTES);
      if (!sodium.memcmp(pass1Digest, pass2Digest)) {
        throw new Error(
          'Alerte : l’empreinte du flux a changé entre la passe 1 et la passe 2.'
        );
      }

      if (meta.t === 'file' && typeof meta.size === 'number' && meta.size !== totalDataBytes) {
        throw new Error(
          'La taille déchiffrée du fichier ne correspond pas aux métadonnées signées.'
        );
      }

      let data: Uint8Array = new Uint8Array(0);
      if (!options.onDecryptedChunk) {
        if (meta.t === 'message' && dataChunks.length === 0 && meta.msg) {
          data = sodium.from_string(meta.msg);
        } else {
          data = new Uint8Array(totalDataBytes);
          let pos = 0;
          for (const chunk of dataChunks) {
            data.set(chunk, pos);
            pos += chunk.byteLength;
          }
        }
      }

      options.onProgress?.(100, 'Flux VLK3 vérifié et déchiffré.');
      return {
        contact: matchedContact,
        header: header1,
        meta,
        data,
        totalDataBytes
      };
    } finally {
      sodium.memzero(cleFlux);
    }
  } finally {
    if (staging) {
      await staging.cleanup().catch(() => undefined);
    }
  }
}

function parsePayloadMetadata(
  bytes: Uint8Array,
  sodium: Awaited<ReturnType<typeof getSodium>>
): Vlk3PayloadMetadata {
  let raw: unknown;
  try {
    raw = JSON.parse(sodium.to_string(bytes));
  } catch {
    throw new Error('Métadonnées déchiffrées du bloc 0 invalides.');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Structure des métadonnées du bloc 0 invalide.');
  }
  const obj = raw as Record<string, unknown>;
  if (
    (obj.t !== 'message' && obj.t !== 'file') ||
    typeof obj.msg !== 'string'
  ) {
    throw new Error('Champs de métadonnées VLK3 manquants.');
  }
  if (obj.t === 'file') {
    if (
      typeof obj.name !== 'string' ||
      typeof obj.mimeType !== 'string' ||
      typeof obj.size !== 'number' ||
      !Number.isInteger(obj.size) ||
      obj.size < 0
    ) {
      throw new Error('Métadonnées de fichier VLK3 invalides.');
    }
    return {
      t: 'file',
      msg: obj.msg,
      name: obj.name,
      mimeType: obj.mimeType,
      size: obj.size
    };
  }
  return {
    t: 'message',
    msg: obj.msg
  };
}

function validatePadmePaddingBlock(paddingBytes: Uint8Array): void {
  if (paddingBytes.byteLength > VLK3_MAX_PADME_EXTRA_BYTES) {
    throw new Error('Bloc de remplissage Padmé dépasse le plafond autorisé (1 Mio).');
  }
  for (let i = 0; i < paddingBytes.byteLength; i += 1) {
    if (paddingBytes[i] !== 0) {
      throw new Error('Bloc de remplissage Padmé corrompu (octets non nuls détectés).');
    }
  }
}
