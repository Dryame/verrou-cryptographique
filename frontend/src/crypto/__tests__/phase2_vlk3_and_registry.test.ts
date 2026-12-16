import 'fake-indexeddb/auto';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { getSodium } from '../sodium';
import {
  chiffrerFluxVLK3,
  computePadmePadding,
  dechiffrerFluxVLK3,
  isVlk3Binary,
  unwrapVlk3Armor,
  VLK3_END_SENTINEL,
  VLK3_MAX_PADME_EXTRA_BYTES,
  wrapVlk3Armor,
  type Vlk3InputSource
} from '../vlkStream';
import { chiffrerFluxVLK3DansWorker, dechiffrerFluxVLK3DansWorker } from '../vlkWorkerClient';
import {
  assertMessageNotReplayed,
  commitMessageSeenAtomically,
  createIndexedDbStagingAdapter,
  openVaultV2Db
} from '../vaultDatabaseV2';
import {
  deleteVaultEntry,
  listVaultEntries,
  readChunkedFileFromVault,
  saveChunkedFileVaultEntry,
  saveVaultEntry
} from '../vaultStore';
import {
  enregistrerIdentite,
  revoquerIdentite,
  verifierIdentiteActive
} from '../recoveryRegistry';
import type { IdentiteVerifiable, ProfilLocal } from '../cryptoService';

interface TestActor extends IdentiteVerifiable {
  clePriveeChiffrement: Uint8Array;
  clePriveeSignature: Uint8Array;
  clePubRevoquation: Uint8Array;
  clePriveeRevoquation: Uint8Array;
}

interface ParsedVlk3Frames {
  magic: Uint8Array;
  headerLenBytes: Uint8Array;
  headerBytes: Uint8Array;
  headerObj: Record<string, unknown>;
  frames: Uint8Array[]; // each without 4-byte length prefix
  sentinel: Uint8Array;
  signature: Uint8Array;
}

function uint32Be(n: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n >>> 0, false);
  return out;
}

function readU32Be(buf: Uint8Array, offset: number): number {
  return new DataView(buf.buffer, buf.byteOffset + offset, 4).getUint32(0, false);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.byteLength, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of parts) {
    out.set(part, pos);
    pos += part.byteLength;
  }
  return out;
}

function parseVlk3Bytes(raw: Uint8Array): ParsedVlk3Frames {
  const magic = raw.slice(0, 4);
  const headerLenBytes = raw.slice(4, 8);
  const headerLen = readU32Be(headerLenBytes, 0);
  const headerBytes = raw.slice(8, 8 + headerLen);
  const headerObj = JSON.parse(new TextDecoder().decode(headerBytes)) as Record<string, unknown>;
  let pos = 8 + headerLen;
  const frames: Uint8Array[] = [];
  while (pos < raw.byteLength) {
    const flen = readU32Be(raw, pos);
    pos += 4;
    if (flen === VLK3_END_SENTINEL) {
      break;
    }
    frames.push(raw.slice(pos, pos + flen));
    pos += flen;
  }
  const sentinel = raw.slice(pos - 4, pos);
  const signature = raw.slice(pos, pos + 64);
  return { magic, headerLenBytes, headerBytes, headerObj, frames, sentinel, signature };
}

function rebuildAndSignVlk3(
  parsed: ParsedVlk3Frames,
  signerPrivKey: Uint8Array,
  sodium: Awaited<ReturnType<typeof getSodium>>,
  newHeaderObj?: Record<string, unknown>
): Uint8Array {
  const headerBytes = newHeaderObj
    ? sodium.from_string(JSON.stringify(newHeaderObj))
    : parsed.headerBytes;
  const headerLenBytes = uint32Be(headerBytes.byteLength);
  const frameChunks = parsed.frames.map(f => concatBytes([uint32Be(f.byteLength), f]));
  const body = concatBytes([
    parsed.magic,
    headerLenBytes,
    headerBytes,
    ...frameChunks,
    uint32Be(VLK3_END_SENTINEL)
  ]);
  const digest = sodium.crypto_generichash(64, body, null);
  const domain = sodium.from_string('VERROU-MSG-V1\n');
  const sigInput = concatBytes([domain, digest]);
  const signature = sodium.crypto_sign_detached(sigInput, signerPrivKey);
  return concatBytes([body, signature]);
}

async function createTestActor(id: string, name: string): Promise<TestActor> {
  const sodium = await getSodium();
  const boxKp = sodium.crypto_box_keypair();
  const signKp = sodium.crypto_sign_keypair();
  const revKp = sodium.crypto_sign_keypair();
  const fpInput = concatBytes([boxKp.publicKey, signKp.publicKey]);
  const empreinte = sodium.to_hex(sodium.crypto_generichash(32, fpInput, null));
  return {
    id,
    name,
    empreinte,
    sasCode: '123 - 456',
    clePubChiffrement: boxKp.publicKey,
    clePubSignature: signKp.publicKey,
    clePriveeChiffrement: boxKp.privateKey,
    clePriveeSignature: signKp.privateKey,
    clePubRevoquation: revKp.publicKey,
    clePriveeRevoquation: revKp.privateKey
  };
}

let alice: TestActor;
let bob: TestActor;
let mallory: TestActor;
let bobVaultKey: Uint8Array;
let bobFilesKey: Uint8Array;
let sodiumRef: Awaited<ReturnType<typeof getSodium>>;
let sampleStreamBytes: Uint8Array;
let sampleParsed: ParsedVlk3Frames;
let samplePayloadBytes: Uint8Array;

beforeAll(async () => {
  sodiumRef = await getSodium();
  alice = await createTestActor('alice-1', 'Alice');
  bob = await createTestActor('bob-1', 'Bob');
  mallory = await createTestActor('mallory-1', 'Mallory');
  bobVaultKey = sodiumRef.randombytes_buf(32);
  bobFilesKey = sodiumRef.randombytes_buf(32);

  // 3.2 KiB payload with 1 KiB block size => produces block 0 (meta) + 4 data blocks + Padmé block
  samplePayloadBytes = new Uint8Array(3300);
  for (let i = 0; i < samplePayloadBytes.length; i += 1) {
    samplePayloadBytes[i] = (i * 31 + 7) & 0xff;
  }

  const enc = await chiffrerFluxVLK3({
    expediteurEmpreinte: alice.empreinte,
    destinataireEmpreinte: bob.empreinte,
    clePubDestinataire: bob.clePubChiffrement,
    clePriveeExpediteur: alice.clePriveeSignature,
    message: 'Note test VLK3',
    fileName: 'rapport.bin',
    mimeType: 'application/octet-stream',
    rawData: samplePayloadBytes,
    blockSize: 1024
  });
  sampleStreamBytes = enc.bytes;
  sampleParsed = parseVlk3Bytes(sampleStreamBytes);
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function attemptDecryptAsBob(
  source: Vlk3InputSource,
  overrides?: Partial<Parameters<typeof dechiffrerFluxVLK3<TestActor>>[0]>
) {
  return dechiffrerFluxVLK3<TestActor>({
    source,
    clePubDestinataire: bob.clePubChiffrement,
    clePriveeDestinataire: bob.clePriveeChiffrement,
    contacts: [alice],
    blockedFingerprints: new Set(),
    verifyContactActive: async () => undefined,
    expectedRecipientFingerprint: bob.empreinte,
    ...overrides
  });
}

describe('Phase 2 — Batterie de tests d’attaque VLK3, coffre par blocs & registre signé', () => {
  // 1) 36 byte-modification attack test cases across every container region
  const headerLen = readU32Be(new Uint8Array([0, 0, 1, 0]), 0); // unused placeholder
  void headerLen;

  const byteAttackTargets: Array<{ label: string; resolveOffset: (p: ParsedVlk3Frames, raw: Uint8Array) => number }> = [
    { label: 'magic octet 0', resolveOffset: () => 0 },
    { label: 'magic octet 1', resolveOffset: () => 1 },
    { label: 'magic octet 2', resolveOffset: () => 2 },
    { label: 'magic octet 3', resolveOffset: () => 3 },
    { label: 'headerLen MSB', resolveOffset: () => 4 },
    { label: 'headerLen byte 1', resolveOffset: () => 5 },
    { label: 'headerLen byte 2', resolveOffset: () => 6 },
    { label: 'headerLen LSB', resolveOffset: () => 7 },
    { label: 'header JSON début', resolveOffset: () => 9 },
    { label: 'header JSON 15%', resolveOffset: p => 8 + Math.floor(p.headerBytes.length * 0.15) },
    { label: 'header JSON 30%', resolveOffset: p => 8 + Math.floor(p.headerBytes.length * 0.3) },
    { label: 'header JSON 45%', resolveOffset: p => 8 + Math.floor(p.headerBytes.length * 0.45) },
    { label: 'header JSON 60%', resolveOffset: p => 8 + Math.floor(p.headerBytes.length * 0.6) },
    { label: 'header JSON 75%', resolveOffset: p => 8 + Math.floor(p.headerBytes.length * 0.75) },
    { label: 'header JSON 90%', resolveOffset: p => 8 + Math.floor(p.headerBytes.length * 0.9) },
    { label: 'header JSON fin', resolveOffset: p => 8 + p.headerBytes.length - 2 },
    { label: 'bloc 0 longueur', resolveOffset: p => 8 + p.headerBytes.length + 3 },
    { label: 'bloc 0 ciphertext début', resolveOffset: p => 8 + p.headerBytes.length + 5 },
    { label: 'bloc 0 ciphertext milieu', resolveOffset: p => 8 + p.headerBytes.length + 4 + Math.floor(p.frames[0].length / 2) },
    { label: 'bloc 0 tag poly1305', resolveOffset: p => 8 + p.headerBytes.length + 4 + p.frames[0].length - 2 },
    { label: 'bloc 1 longueur', resolveOffset: p => 8 + p.headerBytes.length + 4 + p.frames[0].length + 3 },
    { label: 'bloc 1 ciphertext début', resolveOffset: p => 8 + p.headerBytes.length + 4 + p.frames[0].length + 6 },
    { label: 'bloc 1 ciphertext milieu', resolveOffset: p => 8 + p.headerBytes.length + 4 + p.frames[0].length + 4 + 512 },
    { label: 'bloc 1 tag poly1305', resolveOffset: p => 8 + p.headerBytes.length + 4 + p.frames[0].length + 4 + p.frames[1].length - 1 },
    { label: 'bloc 2 ciphertext milieu', resolveOffset: (p, r) => r.length - 64 - 4 - p.frames[p.frames.length - 1].length - 4 - p.frames[p.frames.length - 2].length - 10 },
    { label: 'bloc Padmé longueur', resolveOffset: (p, r) => r.length - 64 - 4 - p.frames[p.frames.length - 1].length - 1 },
    { label: 'bloc Padmé ciphertext début', resolveOffset: (p, r) => r.length - 64 - 4 - p.frames[p.frames.length - 1].length + 2 },
    { label: 'bloc Padmé tag', resolveOffset: (_p, r) => r.length - 64 - 4 - 2 },
    { label: 'sentinelle fin octet 0', resolveOffset: (_p, r) => r.length - 64 - 4 },
    { label: 'sentinelle fin octet 3', resolveOffset: (_p, r) => r.length - 64 - 1 },
    { label: 'signature Ed25519 octet 0', resolveOffset: (_p, r) => r.length - 64 },
    { label: 'signature Ed25519 octet 15', resolveOffset: (_p, r) => r.length - 49 },
    { label: 'signature Ed25519 octet 31', resolveOffset: (_p, r) => r.length - 33 },
    { label: 'signature Ed25519 octet 47', resolveOffset: (_p, r) => r.length - 17 },
    { label: 'signature Ed25519 octet 55', resolveOffset: (_p, r) => r.length - 9 },
    { label: 'signature Ed25519 dernier octet', resolveOffset: (_p, r) => r.length - 1 }
  ];

  it.each(byteAttackTargets)(
    'rejette la corruption d’un seul octet ($label)',
    async ({ resolveOffset }) => {
      const mutated = sampleStreamBytes.slice();
      const idx = resolveOffset(sampleParsed, mutated);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(mutated.byteLength);
      mutated[idx] ^= 0x5a;
      await expect(attemptDecryptAsBob(mutated)).rejects.toThrow();
    }
  );

  // 2) 18 truncation attack test cases
  const truncationTargets: Array<{ label: string; resolveLen: (p: ParsedVlk3Frames, r: Uint8Array) => number }> = [
    { label: 'flux vide (0 octet)', resolveLen: () => 0 },
    { label: 'magic partiel (1 octet)', resolveLen: () => 1 },
    { label: 'magic partiel (3 octets)', resolveLen: () => 3 },
    { label: 'magic seul (4 octets)', resolveLen: () => 4 },
    { label: 'headerLen incomplet (7 octets)', resolveLen: () => 7 },
    { label: 'header absent (8 octets)', resolveLen: () => 8 },
    { label: 'header JSON tronqué à moitié', resolveLen: p => 8 + Math.floor(p.headerBytes.length / 2) },
    { label: 'header sans blocs', resolveLen: p => 8 + p.headerBytes.length },
    { label: 'bloc 0 longueur incomplète', resolveLen: p => 8 + p.headerBytes.length + 2 },
    { label: 'bloc 0 ciphertext tronqué', resolveLen: p => 8 + p.headerBytes.length + 12 },
    { label: 'bloc 1 absent après bloc 0', resolveLen: p => 8 + p.headerBytes.length + 4 + p.frames[0].length },
    { label: 'bloc 1 tronqué au milieu', resolveLen: p => 8 + p.headerBytes.length + 4 + p.frames[0].length + 200 },
    { label: 'avant dernier bloc tronqué', resolveLen: (_p, r) => r.length - 180 },
    { label: 'sans sentinelle ni signature', resolveLen: (_p, r) => r.length - 68 },
    { label: 'sentinelle tronquée à 2 octets', resolveLen: (_p, r) => r.length - 66 },
    { label: 'signature Ed25519 totalement absente', resolveLen: (_p, r) => r.length - 64 },
    { label: 'signature Ed25519 tronquée à 32 octets', resolveLen: (_p, r) => r.length - 32 },
    { label: 'signature Ed25519 tronquée du dernier octet', resolveLen: (_p, r) => r.length - 1 }
  ];

  it.each(truncationTargets)(
    'rejette la troncature du flux VLK3 ($label)',
    async ({ resolveLen }) => {
      const len = resolveLen(sampleParsed, sampleStreamBytes);
      const truncated = sampleStreamBytes.slice(0, len);
      await expect(attemptDecryptAsBob(truncated)).rejects.toThrow();
    }
  );

  // 3) 4 trailing garbage extension tests
  it.each([1, 2, 64, 1024])(
    'rejette %i octet(s) excédentaire(s) ajouté(s) après la signature Ed25519',
    async extraBytes => {
      const extended = new Uint8Array(sampleStreamBytes.byteLength + extraBytes);
      extended.set(sampleStreamBytes, 0);
      extended.fill(0xaa, sampleStreamBytes.byteLength);
      await expect(attemptDecryptAsBob(extended)).rejects.toThrow(/données excédentaires/i);
    }
  );

  // 4) 14 structural / permutation / duplication / deletion / header / AD / Padmé attacks
  it('rejette la permutation de deux blocs de données même si l’attaquant re-signe avec une autre clé', async () => {
    const cloned = parseVlk3Bytes(sampleStreamBytes);
    const tmp = cloned.frames[1];
    cloned.frames[1] = cloned.frames[2];
    cloned.frames[2] = tmp;
    const rebuilt = rebuildAndSignVlk3(cloned, mallory.clePriveeSignature, sodiumRef);
    await expect(attemptDecryptAsBob(rebuilt)).rejects.toThrow();
  });

  it('rejette la permutation de deux blocs même si la signature d’Alice était rejouée impossiblement (AD + secretstream ordre)', async () => {
    const cloned = parseVlk3Bytes(sampleStreamBytes);
    const tmp = cloned.frames[1];
    cloned.frames[1] = cloned.frames[2];
    cloned.frames[2] = tmp;
    const tamperedSignedByAlice = rebuildAndSignVlk3(cloned, alice.clePriveeSignature, sodiumRef);
    await expect(attemptDecryptAsBob(tamperedSignedByAlice)).rejects.toThrow(/AEAD/i);
  });

  it('rejette la duplication d’un bloc de données même re-signé par Alice', async () => {
    const cloned = parseVlk3Bytes(sampleStreamBytes);
    cloned.frames.splice(1, 0, cloned.frames[1].slice());
    const dupStream = rebuildAndSignVlk3(cloned, alice.clePriveeSignature, sodiumRef);
    await expect(attemptDecryptAsBob(dupStream)).rejects.toThrow(/AEAD/i);
  });

  it('rejette la suppression d’un bloc de données même re-signé par Alice', async () => {
    const cloned = parseVlk3Bytes(sampleStreamBytes);
    cloned.frames.splice(1, 1);
    const droppedStream = rebuildAndSignVlk3(cloned, alice.clePriveeSignature, sodiumRef);
    await expect(attemptDecryptAsBob(droppedStream)).rejects.toThrow(/AEAD/i);
  });

  it('rejette un bloc TAG_FINAL déplacé avant la fin du flux même re-signé par Alice', async () => {
    const cloned = parseVlk3Bytes(sampleStreamBytes);
    const finalFrame = cloned.frames[cloned.frames.length - 1];
    cloned.frames.splice(cloned.frames.length - 1, 1);
    cloned.frames.splice(1, 0, finalFrame);
    const reordered = rebuildAndSignVlk3(cloned, alice.clePriveeSignature, sodiumRef);
    await expect(attemptDecryptAsBob(reordered)).rejects.toThrow(/AEAD|Ordre|TAG_FINAL/i);
  });

  it('rejette un bloc supplémentaire injecté après TAG_FINAL', async () => {
    const cloned = parseVlk3Bytes(sampleStreamBytes);
    cloned.frames.push(cloned.frames[1].slice());
    const injected = rebuildAndSignVlk3(cloned, alice.clePriveeSignature, sodiumRef);
    await expect(attemptDecryptAsBob(injected)).rejects.toThrow(/AEAD|Ordre|TAG_FINAL/i);
  });

  it('rejette l’échange d’en-tête entre deux enveloppes VLK3 valides (liaison AD VERROU-AD-V1)', async () => {
    const enc2 = await chiffrerFluxVLK3({
      expediteurEmpreinte: alice.empreinte,
      destinataireEmpreinte: bob.empreinte,
      clePubDestinataire: bob.clePubChiffrement,
      clePriveeExpediteur: alice.clePriveeSignature,
      message: 'Deuxième message',
      rawData: samplePayloadBytes,
      blockSize: 1024
    });
    const parsed2 = parseVlk3Bytes(enc2.bytes);
    const cloned = parseVlk3Bytes(sampleStreamBytes);
    const swapped = rebuildAndSignVlk3(cloned, alice.clePriveeSignature, sodiumRef, parsed2.headerObj);
    await expect(attemptDecryptAsBob(swapped)).rejects.toThrow(/AEAD/i);
  });

  it('rejette l’échange du seul champ ss (en-tête secretstream) entre deux enveloppes', async () => {
    const enc2 = await chiffrerFluxVLK3({
      expediteurEmpreinte: alice.empreinte,
      destinataireEmpreinte: bob.empreinte,
      clePubDestinataire: bob.clePubChiffrement,
      clePriveeExpediteur: alice.clePriveeSignature,
      message: 'Autre flux',
      rawData: samplePayloadBytes,
      blockSize: 1024
    });
    const parsed2 = parseVlk3Bytes(enc2.bytes);
    const cloned = parseVlk3Bytes(sampleStreamBytes);
    const newHdr = { ...cloned.headerObj, ss: parsed2.headerObj.ss };
    const swapped = rebuildAndSignVlk3(cloned, alice.clePriveeSignature, sodiumRef, newHdr);
    await expect(attemptDecryptAsBob(swapped)).rejects.toThrow(/AEAD/i);
  });

  it('rejette un en-tête dépassant 4 Kio (VLK3_MAX_HEADER_BYTES = 4096)', async () => {
    const huge = concatBytes([
      new Uint8Array([0x56, 0x4c, 0x4b, 0x33]),
      uint32Be(4097),
      new Uint8Array(4097)
    ]);
    await expect(attemptDecryptAsBob(huge)).rejects.toThrow(/4 Kio/i);
  });

  it('rejette une taille d’en-tête nulle (0)', async () => {
    const zeroHdr = concatBytes([new Uint8Array([0x56, 0x4c, 0x4b, 0x33]), uint32Be(0)]);
    await expect(attemptDecryptAsBob(zeroHdr)).rejects.toThrow(/4 Kio|invalide/i);
  });

  it.each([512, 16 * 1024 * 1024])(
    'rejette une taille de bloc hors bornes dans l’en-tête (%i octets)',
    async badBlockSize => {
      const cloned = parseVlk3Bytes(sampleStreamBytes);
      const tampered = rebuildAndSignVlk3(cloned, alice.clePriveeSignature, sodiumRef, {
        ...cloned.headerObj,
        bloc: badBlockSize
      });
      await expect(attemptDecryptAsBob(tampered)).rejects.toThrow(/en-tête VLK3/i);
    }
  );

  it('rejette un msgId malformé dans l’en-tête', async () => {
    const cloned = parseVlk3Bytes(sampleStreamBytes);
    const tampered = rebuildAndSignVlk3(cloned, alice.clePriveeSignature, sodiumRef, {
      ...cloned.headerObj,
      msgId: 'not-hex'
    });
    await expect(attemptDecryptAsBob(tampered)).rejects.toThrow(/msgId/i);
  });

  it('rejette un horodatage ts <= 0 dans l’en-tête', async () => {
    const cloned = parseVlk3Bytes(sampleStreamBytes);
    const tampered = rebuildAndSignVlk3(cloned, alice.clePriveeSignature, sodiumRef, {
      ...cloned.headerObj,
      ts: 0
    });
    await expect(attemptDecryptAsBob(tampered)).rejects.toThrow(/en-tête VLK3/i);
  });

  it('rejette un bloc Padmé contenant des octets non nuls', async () => {
    // Construct a stream whose final TAG_FINAL frame carries a non-zero byte
    const cleFlux = sodiumRef.crypto_secretstream_xchacha20poly1305_keygen();
    const push = sodiumRef.crypto_secretstream_xchacha20poly1305_init_push(cleFlux);
    const sealed = sodiumRef.crypto_box_seal(cleFlux, bob.clePubChiffrement);
    const headerObj = {
      v: 3,
      expediteur: alice.empreinte,
      destinataire: bob.empreinte,
      msgId: sodiumRef.to_hex(sodiumRef.randombytes_buf(16)),
      ts: Date.now(),
      bloc: 1024,
      ss: sodiumRef.to_base64(push.header, sodiumRef.base64_variants.ORIGINAL),
      cleScellee: sodiumRef.to_base64(sealed, sodiumRef.base64_variants.ORIGINAL)
    };
    const headerBytes = sodiumRef.from_string(JSON.stringify(headerObj));
    const headerLenBytes = uint32Be(headerBytes.byteLength);
    const adInput = concatBytes([sodiumRef.from_string('VERROU-AD-V1\n'), headerLenBytes, headerBytes]);
    const adBytes = sodiumRef.crypto_generichash(32, adInput, null);

    const frame0 = sodiumRef.crypto_secretstream_xchacha20poly1305_push(
      push.state,
      sodiumRef.from_string(JSON.stringify({ t: 'message', msg: '', size: 4 })),
      adBytes,
      sodiumRef.crypto_secretstream_xchacha20poly1305_TAG_PUSH
    );
    const frame1 = sodiumRef.crypto_secretstream_xchacha20poly1305_push(
      push.state,
      sodiumRef.from_string('test'),
      adBytes,
      sodiumRef.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE
    );
    const nonZeroPad = new Uint8Array([0, 0, 1, 0]);
    const frameFinal = sodiumRef.crypto_secretstream_xchacha20poly1305_push(
      push.state,
      nonZeroPad,
      adBytes,
      sodiumRef.crypto_secretstream_xchacha20poly1305_TAG_FINAL
    );

    const body = concatBytes([
      new Uint8Array([0x56, 0x4c, 0x4b, 0x33]),
      headerLenBytes,
      headerBytes,
      uint32Be(frame0.byteLength),
      frame0,
      uint32Be(frame1.byteLength),
      frame1,
      uint32Be(frameFinal.byteLength),
      frameFinal,
      uint32Be(VLK3_END_SENTINEL)
    ]);
    const digest = sodiumRef.crypto_generichash(64, body, null);
    const sig = sodiumRef.crypto_sign_detached(
      concatBytes([sodiumRef.from_string('VERROU-MSG-V1\n'), digest]),
      alice.clePriveeSignature
    );
    const forged = concatBytes([body, sig]);
    await expect(attemptDecryptAsBob(forged)).rejects.toThrow(/Padmé/i);
  });

  // 5) 8 Identity, re-signature & revocation / blocklist tests
  it('rejette un flux destiné à un autre destinataire (vérification destinataire)', async () => {
    await expect(
      dechiffrerFluxVLK3<TestActor>({
        source: sampleStreamBytes,
        clePubDestinataire: mallory.clePubChiffrement,
        clePriveeDestinataire: mallory.clePriveeChiffrement,
        contacts: [alice],
        blockedFingerprints: new Set(),
        verifyContactActive: async () => undefined,
        expectedRecipientFingerprint: mallory.empreinte
      })
    ).rejects.toThrow(/autre destinataire/i);
  });

  it('rejette l’ouverture avec une mauvaise clé privée même si destinataire correspond dans l’en-tête', async () => {
    await expect(
      dechiffrerFluxVLK3<TestActor>({
        source: sampleStreamBytes,
        clePubDestinataire: mallory.clePubChiffrement,
        clePriveeDestinataire: mallory.clePriveeChiffrement,
        contacts: [alice],
        blockedFingerprints: new Set(),
        verifyContactActive: async () => undefined,
        expectedRecipientFingerprint: bob.empreinte
      })
    ).rejects.toThrow(/clé privée/i);
  });

  it('rejette un expéditeur bloqué localement', async () => {
    await expect(
      attemptDecryptAsBob(sampleStreamBytes, {
        blockedFingerprints: new Set([alice.empreinte])
      })
    ).rejects.toThrow(/bloqué/i);
  });

  it('rejette un expéditeur inconnu non présent dans les contacts', async () => {
    await expect(
      attemptDecryptAsBob(sampleStreamBytes, {
        contacts: [mallory]
      })
    ).rejects.toThrow(/Expéditeur non reconnu/i);
  });

  it('rejette un répertoire de contacts vide', async () => {
    await expect(
      attemptDecryptAsBob(sampleStreamBytes, {
        contacts: []
      })
    ).rejects.toThrow(/Aucun contact enregistré/i);
  });

  it('rejette un expéditeur révoqué au registre AVANT le déchiffrement de passe 2', async () => {
    const onChunkSpy = vi.fn();
    await expect(
      attemptDecryptAsBob(sampleStreamBytes, {
        verifyContactActive: async () => {
          throw new Error('ALERTE : cette identité a été révoquée.');
        },
        onDecryptedChunk: onChunkSpy
      })
    ).rejects.toThrow(/révoquée/i);
    expect(onChunkSpy).not.toHaveBeenCalled();
  });

  it('rejette une re-signature par Mallory sans changer l’en-tête expediteur', async () => {
    const parsed = parseVlk3Bytes(sampleStreamBytes);
    const resigned = rebuildAndSignVlk3(parsed, mallory.clePriveeSignature, sodiumRef);
    await expect(
      attemptDecryptAsBob(resigned, { contacts: [alice, mallory] })
    ).rejects.toThrow(/signature Ed25519/i);
  });

  it('rejette une usurpation où Mallory remplace expediteur par sa propre empreinte et re-signe (liaison AD VERROU-AD-V1)', async () => {
    const parsed = parseVlk3Bytes(sampleStreamBytes);
    const spoofed = rebuildAndSignVlk3(parsed, mallory.clePriveeSignature, sodiumRef, {
      ...parsed.headerObj,
      expediteur: mallory.empreinte
    });
    await expect(
      attemptDecryptAsBob(spoofed, { contacts: [alice, mallory] })
    ).rejects.toThrow(/AEAD/i);
  });

  // 6) 10 Pass-1/Pass-2 mutation, ReadableStream staging, Padmé & Abort tests
  it('détecte une mutation d’en-tête de la source entre la passe 1 et la passe 2', async () => {
    let passCount = 0;
    const mutatingSource: Vlk3InputSource = () => {
      passCount += 1;
      const bytes = sampleStreamBytes.slice();
      if (passCount === 2) {
        bytes[12] ^= 0x01;
      }
      return (async function* () {
        yield bytes;
      })();
    };
    await expect(attemptDecryptAsBob(mutatingSource)).rejects.toThrow(/modifié|changé/i);
  });

  it('détecte une mutation d’un bloc chiffré entre la passe 1 et la passe 2', async () => {
    let passCount = 0;
    const mutatingSource: Vlk3InputSource = () => {
      passCount += 1;
      const bytes = sampleStreamBytes.slice();
      if (passCount === 2) {
        bytes[8 + sampleParsed.headerBytes.length + 25] ^= 0x01;
      }
      return (async function* () {
        yield bytes;
      })();
    };
    await expect(attemptDecryptAsBob(mutatingSource)).rejects.toThrow(/AEAD|modifié|changé/i);
  });

  it('détecte une mutation de signature entre la passe 1 et la passe 2', async () => {
    let passCount = 0;
    const mutatingSource: Vlk3InputSource = () => {
      passCount += 1;
      const bytes = sampleStreamBytes.slice();
      if (passCount === 2) {
        bytes[bytes.length - 1] ^= 0x01;
      }
      return (async function* () {
        yield bytes;
      })();
    };
    await expect(attemptDecryptAsBob(mutatingSource)).rejects.toThrow(/signature de la source a été modifiée/i);
  });

  it('détecte une troncature entre la passe 1 et la passe 2', async () => {
    let passCount = 0;
    const mutatingSource: Vlk3InputSource = () => {
      passCount += 1;
      const bytes =
        passCount === 1
          ? sampleStreamBytes.slice()
          : sampleStreamBytes.slice(0, sampleStreamBytes.length - 20);
      return (async function* () {
        yield bytes;
      })();
    };
    await expect(attemptDecryptAsBob(mutatingSource)).rejects.toThrow(/passe 2|tronqué|modifié/i);
  });

  it('déchiffre un ReadableStream non-rejouable via le staging mémoire sans fuite', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        // Slice into irregular fragments to test BufferedByteReader reassembly
        controller.enqueue(sampleStreamBytes.subarray(0, 7));
        controller.enqueue(sampleStreamBytes.subarray(7, 300));
        controller.enqueue(sampleStreamBytes.subarray(300));
        controller.close();
      }
    });

    const decrypted = await attemptDecryptAsBob(stream);
    expect(decrypted.data).toEqual(samplePayloadBytes);
    expect(decrypted.meta.name).toBe('rapport.bin');
    expect(decrypted.meta.msg).toBe('Note test VLK3');
  });

  it('déchiffre un ReadableStream via IndexedDB staging et efface tous les blocs temporaires __stage__ en finally', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(sampleStreamBytes);
        controller.close();
      }
    });

    const decrypted = await attemptDecryptAsBob(stream, {
      stagingFactory: async () => createIndexedDbStagingAdapter(bob.empreinte)
    });
    expect(decrypted.data).toEqual(samplePayloadBytes);

    const db = await openVaultV2Db(bob.empreinte);
    const remainingKeys = (await db.getAllKeys('blocs')).map(String).filter(k => k.startsWith('__stage__:'));
    expect(remainingKeys).toHaveLength(0);
  });

  it('efface tous les blocs IndexedDB __stage__ en finally même si le flux échoue en passe 1', async () => {
    const tampered = sampleStreamBytes.slice();
    tampered[tampered.length - 5] ^= 0xff; // bad signature at end after staging frames
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(tampered);
        controller.close();
      }
    });

    await expect(
      attemptDecryptAsBob(stream, {
        stagingFactory: async () => createIndexedDbStagingAdapter(bob.empreinte)
      })
    ).rejects.toThrow(/signature Ed25519/i);

    const db = await openVaultV2Db(bob.empreinte);
    const remainingKeys = (await db.getAllKeys('blocs')).map(String).filter(k => k.startsWith('__stage__:'));
    expect(remainingKeys).toHaveLength(0);
  });

  it('annule proprement le chiffrement VLK3 via AbortSignal', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      chiffrerFluxVLK3({
        expediteurEmpreinte: alice.empreinte,
        destinataireEmpreinte: bob.empreinte,
        clePubDestinataire: bob.clePubChiffrement,
        clePriveeExpediteur: alice.clePriveeSignature,
        message: 'Test',
        signal: controller.signal
      })
    ).rejects.toThrow(/annulée/i);
  });

  it('annule proprement le déchiffrement VLK3 via AbortSignal pendant la lecture', async () => {
    const controller = new AbortController();
    await expect(
      attemptDecryptAsBob(sampleStreamBytes, {
        signal: controller.signal,
        onProgress: pct => {
          if (pct >= 5) controller.abort();
        }
      })
    ).rejects.toThrow(/annulée/i);
  });

  it('respecte le plafond Padmé (+1 Mio max) et assure le round-trip d’un fichier vide (0 octet)', async () => {
    expect(computePadmePadding(0)).toBe(0);
    expect(computePadmePadding(1024 * 1024 * 500)).toBeLessThanOrEqual(VLK3_MAX_PADME_EXTRA_BYTES);
    expect(computePadmePadding(12345) + 12345).toBeGreaterThanOrEqual(12345);

    const emptyEnc = await chiffrerFluxVLK3({
      expediteurEmpreinte: alice.empreinte,
      destinataireEmpreinte: bob.empreinte,
      clePubDestinataire: bob.clePubChiffrement,
      clePriveeExpediteur: alice.clePriveeSignature,
      message: '',
      fileName: 'vide.txt',
      mimeType: 'text/plain',
      rawData: new Uint8Array(0)
    });
    const emptyDec = await attemptDecryptAsBob(emptyEnc.bytes);
    expect(emptyDec.meta.t).toBe('file');
    expect(emptyDec.meta.size).toBe(0);
    expect(emptyDec.data.byteLength).toBe(0);
  });

  // 7) 9 Vault V2 VLKFILES chunking, atomic anti-replay & Vault-reopen tests
  it('chiffre et déchiffre un message texte VLK3 via armure VLK3: et Worker fallback', async () => {
    const enc = await chiffrerFluxVLK3DansWorker({
      expediteurEmpreinte: alice.empreinte,
      destinataireEmpreinte: bob.empreinte,
      clePubDestinataire: bob.clePubChiffrement,
      clePriveeExpediteur: alice.clePriveeSignature,
      message: 'Salut depuis Fasolock VLK3 🚀'
    });
    expect(isVlk3Binary(enc.bytes)).toBe(true);
    const armored = await wrapVlk3Armor(enc.bytes);
    expect(armored.startsWith('VLK3:')).toBe(true);
    const unwrapped = await unwrapVlk3Armor(armored);
    const dec = await dechiffrerFluxVLK3DansWorker<TestActor>({
      source: unwrapped,
      clePubDestinataire: bob.clePubChiffrement,
      clePriveeDestinataire: bob.clePriveeChiffrement,
      contacts: [alice],
      blockedFingerprints: new Set(),
      verifyContactActive: async () => undefined,
      expectedRecipientFingerprint: bob.empreinte
    });
    expect(dec.meta.t).toBe('message');
    expect(new TextDecoder().decode(dec.data)).toBe('Salut depuis Fasolock VLK3 🚀');
  });

  it('supporte un flux Blob multi-blocs > 2.2 Mio avec progression monotone', async () => {
    const bigBytes = new Uint8Array(2 * 1024 * 1024 + 250_000);
    for (let i = 0; i < bigBytes.length; i += 4096) {
      bigBytes[i] = (i >> 12) & 0xff;
    }
    const blob = new Blob([bigBytes], { type: 'application/octet-stream' });
    const progressEvents: number[] = [];
    const enc = await chiffrerFluxVLK3({
      expediteurEmpreinte: alice.empreinte,
      destinataireEmpreinte: bob.empreinte,
      clePubDestinataire: bob.clePubChiffrement,
      clePriveeExpediteur: alice.clePriveeSignature,
      message: 'Gros fichier',
      file: blob,
      fileName: 'gros.bin',
      mimeType: 'application/octet-stream',
      onProgress: p => progressEvents.push(p)
    });
    expect(progressEvents.length).toBeGreaterThan(2);
    expect(progressEvents[progressEvents.length - 1]).toBe(100);

    const encBlob = new Blob([new Uint8Array(enc.bytes)], { type: 'application/octet-stream' });
    const dec = await attemptDecryptAsBob(encBlob);
    expect(dec.data).toEqual(bigBytes);
    expect(dec.meta.size).toBe(bigBytes.byteLength);
  });

  it('archive un fichier par blocs chiffrés sous VLKFILES et enregistre atomiquement msgId dans vus', async () => {
    const msgId = sodiumRef.to_hex(sodiumRef.randombytes_buf(16));
    const fileBytes = new Uint8Array(2 * 1024 * 1024 + 123);
    fileBytes[0] = 0x42;
    fileBytes[fileBytes.length - 1] = 0x99;

    const { entry, created } = await saveChunkedFileVaultEntry({
      identityFingerprint: bob.empreinte,
      fileData: fileBytes,
      metadata: {
        direction: 'received',
        contactName: alice.name,
        contactFingerprint: alice.empreinte,
        fileName: 'archive-multi.bin',
        mimeType: 'application/octet-stream',
        protocol: 'VLK3',
        msgId,
        ts: Date.now()
      },
      markReceivedSeen: true,
      explicitVaultKey: bobVaultKey,
      explicitFilesKey: bobFilesKey
    });

    expect(created).toBe(true);
    expect(entry.chunked).toBe(true);
    expect(entry.chunkCount).toBe(3);

    const db = await openVaultV2Db(bob.empreinte);
    expect(await db.get('vus', msgId)).toBeDefined();

    const reopened = await readChunkedFileFromVault(bob.empreinte, entry, bobFilesKey);
    expect(reopened).toEqual(fileBytes);
  });

  it('bloque tout rejeu d’un msgId déjà présent dans vus', async () => {
    const msgId = sodiumRef.to_hex(sodiumRef.randombytes_buf(16));

    await commitMessageSeenAtomically(
      bob.empreinte,
      { msgId, senderFingerprint: alice.empreinte, ts: Date.now() },
      bobVaultKey
    );

    await expect(assertMessageNotReplayed(bob.empreinte, msgId)).rejects.toThrow(/Rejeu bloqué/i);
    await expect(
      saveVaultEntry(
        bob.empreinte,
        'VLK3:abc',
        {
          direction: 'received',
          contactFingerprint: alice.empreinte,
          protocol: 'VLK3',
          msgId,
          ts: Date.now()
        },
        bobVaultKey
      )
    ).rejects.toThrow(/Rejeu bloqué/i);
  });

  it('résiste à une course critique (rejeu concurrent sur le même msgId)', async () => {
    const msgId = sodiumRef.to_hex(sodiumRef.randombytes_buf(16));

    const results = await Promise.allSettled([
      commitMessageSeenAtomically(
        bob.empreinte,
        { msgId, senderFingerprint: alice.empreinte, ts: Date.now() },
        bobVaultKey
      ),
      commitMessageSeenAtomically(
        bob.empreinte,
        { msgId, senderFingerprint: alice.empreinte, ts: Date.now() },
        bobVaultKey
      )
    ]);

    const fulfilled = results.filter(r => r.status === 'fulfilled');
    const rejected = results.filter(r => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });

  it('permet de rouvrir indéfiniment une archive VLK3 du coffre sans passer par vus', async () => {
    const msgId = sodiumRef.to_hex(sodiumRef.randombytes_buf(16));
    const payload = new Uint8Array([1, 2, 3, 4, 5]);

    const { entry } = await saveChunkedFileVaultEntry({
      identityFingerprint: bob.empreinte,
      fileData: payload,
      metadata: {
        direction: 'received',
        contactName: alice.name,
        contactFingerprint: alice.empreinte,
        fileName: 'reopen.bin',
        mimeType: 'application/octet-stream',
        protocol: 'VLK3',
        msgId,
        ts: Date.now()
      },
      markReceivedSeen: true,
      explicitVaultKey: bobVaultKey,
      explicitFilesKey: bobFilesKey
    });

    // External replay is blocked by vus
    await expect(assertMessageNotReplayed(bob.empreinte, msgId)).rejects.toThrow(/Rejeu bloqué/i);

    // Direct vault reopen succeeds repeatedly offline
    const open1 = await readChunkedFileFromVault(bob.empreinte, entry, bobFilesKey);
    const open2 = await readChunkedFileFromVault(bob.empreinte, entry, bobFilesKey);
    expect(open1).toEqual(payload);
    expect(open2).toEqual(payload);
  });

  it('autorise l’archivage manuel post-déchiffrement VLK3 (markReceivedSeen: false) après commit dans vus', async () => {
    const msgId = sodiumRef.to_hex(sodiumRef.randombytes_buf(16));

    // Step 1: Decrypt without auto-archive commits msgId into vus
    await commitMessageSeenAtomically(
      bob.empreinte,
      { msgId, senderFingerprint: alice.empreinte, ts: Date.now() },
      bobVaultKey
    );

    // Step 2: User later clicks "Archiver" manually with markReceivedSeen: false
    const { entry, created } = await saveChunkedFileVaultEntry({
      identityFingerprint: bob.empreinte,
      fileData: new Uint8Array([9, 8, 7]),
      metadata: {
        direction: 'received',
        contactName: alice.name,
        contactFingerprint: alice.empreinte,
        fileName: 'manuel.bin',
        mimeType: 'application/octet-stream',
        protocol: 'VLK3',
        msgId,
        ts: Date.now()
      },
      markReceivedSeen: false,
      explicitVaultKey: bobVaultKey,
      explicitFilesKey: bobFilesKey
    });

    expect(created).toBe(true);
    const entries = await listVaultEntries(bob.empreinte, bobVaultKey);
    expect(entries.some(e => e.id === entry.id)).toBe(true);
  });

  it('détecte toute altération AEAD d’un bloc dans IndexedDB lors de la réouverture', async () => {
    const msgId = sodiumRef.to_hex(sodiumRef.randombytes_buf(16));

    const { entry } = await saveChunkedFileVaultEntry({
      identityFingerprint: bob.empreinte,
      fileData: new Uint8Array([10, 20, 30, 40]),
      metadata: {
        direction: 'sent',
        contactName: bob.name,
        contactFingerprint: bob.empreinte,
        fileName: 'tamper.bin',
        mimeType: 'application/octet-stream',
        protocol: 'VLK3',
        msgId,
        ts: Date.now()
      },
      explicitVaultKey: bobVaultKey,
      explicitFilesKey: bobFilesKey
    });

    const db = await openVaultV2Db(bob.empreinte);
    const blk = await db.get('blocs', `${entry.id}:0`);
    expect(blk).toBeDefined();
    if (blk) {
      blk.ciphertext[0] ^= 0x7f;
      await db.put('blocs', blk);
    }

    await expect(readChunkedFileFromVault(bob.empreinte, entry, bobFilesKey)).rejects.toThrow(
      /déchiffrement authentifié/i
    );
  });

  it('supprime le fichier ET tous ses blocs associés dans IndexedDB lors de deleteVaultEntry', async () => {
    const { entry } = await saveChunkedFileVaultEntry({
      identityFingerprint: bob.empreinte,
      fileData: new Uint8Array(1024 * 1024 + 50),
      metadata: {
        direction: 'sent',
        contactName: bob.name,
        contactFingerprint: bob.empreinte,
        fileName: 'purge.bin',
        mimeType: 'application/octet-stream',
        protocol: 'VLK3'
      },
      explicitVaultKey: bobVaultKey,
      explicitFilesKey: bobFilesKey
    });

    const db = await openVaultV2Db(bob.empreinte);
    expect(await db.get('blocs', `${entry.id}:0`)).toBeDefined();
    expect(await db.get('blocs', `${entry.id}:1`)).toBeDefined();

    await deleteVaultEntry(bob.empreinte, entry.id);
    expect(await db.get('fichiers', entry.id)).toBeUndefined();
    expect(await db.get('blocs', `${entry.id}:0`)).toBeUndefined();
    expect(await db.get('blocs', `${entry.id}:1`)).toBeUndefined();
  });

  // 8) 11 Signed Ed25519 Registry Client tests
  function signServerBody(
    registrySignPriv: Uint8Array,
    path: string,
    status: number,
    bodyObj: Record<string, unknown>
  ): Response {
    const rawBody = JSON.stringify(bodyObj);
    const canonical = sodiumRef.from_string(`VERROU-REGISTRY-RESP-V1\n${path}\n${status}\n${rawBody}`);
    const sigHex = sodiumRef.to_hex(sodiumRef.crypto_sign_detached(canonical, registrySignPriv));
    return new Response(rawBody, {
      status,
      headers: {
        'Content-Type': 'application/json',
        'X-Registry-Signature': sigHex
      }
    });
  }

  it('échoue en fail-closed si la clé épinglée du registre est absente ou invalide', async () => {
    await expect(
      verifierIdentiteActive(alice, { apiBaseUrl: 'https://registry.example', registryPubKeyHex: 'bad' })
    ).rejects.toThrow(/épinglée/i);
  });

  it('refuse une URL HTTP non locale pour le registre', async () => {
    const regKp = sodiumRef.crypto_sign_keypair();
    await expect(
      verifierIdentiteActive(alice, {
        apiBaseUrl: 'http://insecure.example.com',
        registryPubKeyHex: sodiumRef.to_hex(regKp.publicKey)
      })
    ).rejects.toThrow(/HTTPS/i);
  });

  it('valide une réponse 200 active correctement signée et liée au nonce aléatoire', async () => {
    const regKp = sodiumRef.crypto_sign_keypair();
    const expectedPath = `/api/v1/annuaire/${alice.empreinte}`;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = new URL(String(input));
      const nonce = url.searchParams.get('nonce') ?? '';
      return signServerBody(regKp.privateKey, expectedPath, 200, {
        empreinte: alice.empreinte,
        prenom: alice.name,
        cle_pub_chiffrement_hex: sodiumRef.to_hex(alice.clePubChiffrement),
        cle_pub_signature_hex: sodiumRef.to_hex(alice.clePubSignature),
        statut: 'active',
        nonce,
        server_ts: Math.floor(Date.now() / 1000)
      });
    });

    await expect(
      verifierIdentiteActive(alice, {
        apiBaseUrl: 'https://registry.example',
        registryPubKeyHex: sodiumRef.to_hex(regKp.publicKey)
      })
    ).resolves.toBeUndefined();
  });

  it('rejette une réponse non signée (en-tête X-Registry-Signature absent)', async () => {
    const regKp = sodiumRef.crypto_sign_keypair();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          empreinte: alice.empreinte,
          statut: 'active',
          nonce: 'aa'.repeat(16),
          server_ts: 1700000000
        }),
        { status: 200 }
      )
    );

    await expect(
      verifierIdentiteActive(alice, {
        apiBaseUrl: 'https://registry.example',
        registryPubKeyHex: sodiumRef.to_hex(regKp.publicKey)
      })
    ).rejects.toThrow(/non signée/i);
  });

  it('rejette une signature Ed25519 du registre forgée avec une mauvaise clé', async () => {
    const regKp = sodiumRef.crypto_sign_keypair();
    const attackerKp = sodiumRef.crypto_sign_keypair();
    const expectedPath = `/api/v1/annuaire/${alice.empreinte}`;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const nonce = new URL(String(input)).searchParams.get('nonce') ?? '';
      return signServerBody(attackerKp.privateKey, expectedPath, 200, {
        empreinte: alice.empreinte,
        prenom: alice.name,
        cle_pub_chiffrement_hex: sodiumRef.to_hex(alice.clePubChiffrement),
        cle_pub_signature_hex: sodiumRef.to_hex(alice.clePubSignature),
        statut: 'active',
        nonce,
        server_ts: Math.floor(Date.now() / 1000)
      });
    });

    await expect(
      verifierIdentiteActive(alice, {
        apiBaseUrl: 'https://registry.example',
        registryPubKeyHex: sodiumRef.to_hex(regKp.publicKey)
      })
    ).rejects.toThrow(/signature Ed25519 du registre invalide/i);
  });

  it('rejette un corps JSON altéré après signature du registre', async () => {
    const regKp = sodiumRef.crypto_sign_keypair();
    const expectedPath = `/api/v1/annuaire/${alice.empreinte}`;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const nonce = new URL(String(input)).searchParams.get('nonce') ?? '';
      const valid = signServerBody(regKp.privateKey, expectedPath, 200, {
        empreinte: alice.empreinte,
        prenom: alice.name,
        cle_pub_chiffrement_hex: sodiumRef.to_hex(alice.clePubChiffrement),
        cle_pub_signature_hex: sodiumRef.to_hex(alice.clePubSignature),
        statut: 'active',
        nonce,
        server_ts: Math.floor(Date.now() / 1000)
      });
      const sig = valid.headers.get('X-Registry-Signature')!;
      const body = await valid.text();
      return new Response(body.replace('active', 'tamper'), {
        status: 200,
        headers: { 'X-Registry-Signature': sig }
      });
    });

    await expect(
      verifierIdentiteActive(alice, {
        apiBaseUrl: 'https://registry.example',
        registryPubKeyHex: sodiumRef.to_hex(regKp.publicKey)
      })
    ).rejects.toThrow(/signature Ed25519 du registre invalide/i);
  });

  it('rejette un nonce rejoué ou discordant dans une réponse pourtant signée', async () => {
    const regKp = sodiumRef.crypto_sign_keypair();
    const expectedPath = `/api/v1/annuaire/${alice.empreinte}`;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      signServerBody(regKp.privateKey, expectedPath, 200, {
        empreinte: alice.empreinte,
        prenom: alice.name,
        cle_pub_chiffrement_hex: sodiumRef.to_hex(alice.clePubChiffrement),
        cle_pub_signature_hex: sodiumRef.to_hex(alice.clePubSignature),
        statut: 'active',
        nonce: '00'.repeat(16),
        server_ts: Math.floor(Date.now() / 1000)
      })
    );

    await expect(
      verifierIdentiteActive(alice, {
        apiBaseUrl: 'https://registry.example',
        registryPubKeyHex: sodiumRef.to_hex(regKp.publicKey)
      })
    ).rejects.toThrow(/Nonce absent ou discordant/i);
  });

  it('vérifie la signature serveur même sur un statut 404 introuvable', async () => {
    const regKp = sodiumRef.crypto_sign_keypair();
    const expectedPath = `/api/v1/annuaire/${alice.empreinte}`;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const nonce = new URL(String(input)).searchParams.get('nonce') ?? '';
      return signServerBody(regKp.privateKey, expectedPath, 404, {
        empreinte: alice.empreinte,
        statut: 'introuvable',
        nonce,
        server_ts: Math.floor(Date.now() / 1000)
      });
    });

    await expect(
      verifierIdentiteActive(alice, {
        apiBaseUrl: 'https://registry.example',
        registryPubKeyHex: sodiumRef.to_hex(regKp.publicKey)
      })
    ).rejects.toThrow(/404 signé/i);
  });

  it('bloque une identité signalée révoquée par le registre signé', async () => {
    const regKp = sodiumRef.crypto_sign_keypair();
    const expectedPath = `/api/v1/annuaire/${alice.empreinte}`;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const nonce = new URL(String(input)).searchParams.get('nonce') ?? '';
      return signServerBody(regKp.privateKey, expectedPath, 200, {
        empreinte: alice.empreinte,
        prenom: alice.name,
        cle_pub_chiffrement_hex: sodiumRef.to_hex(alice.clePubChiffrement),
        cle_pub_signature_hex: sodiumRef.to_hex(alice.clePubSignature),
        statut: 'revoquee',
        nonce,
        server_ts: Math.floor(Date.now() / 1000)
      });
    });

    await expect(
      verifierIdentiteActive(alice, {
        apiBaseUrl: 'https://registry.example',
        registryPubKeyHex: sodiumRef.to_hex(regKp.publicKey)
      })
    ).rejects.toThrow(/révoquée/i);
  });

  it('rejette des clés publiques divergentes entre le registre signé et le contact local', async () => {
    const regKp = sodiumRef.crypto_sign_keypair();
    const expectedPath = `/api/v1/annuaire/${alice.empreinte}`;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const nonce = new URL(String(input)).searchParams.get('nonce') ?? '';
      return signServerBody(regKp.privateKey, expectedPath, 200, {
        empreinte: alice.empreinte,
        prenom: alice.name,
        cle_pub_chiffrement_hex: sodiumRef.to_hex(mallory.clePubChiffrement),
        cle_pub_signature_hex: sodiumRef.to_hex(alice.clePubSignature),
        statut: 'active',
        nonce,
        server_ts: Math.floor(Date.now() / 1000)
      });
    });

    await expect(
      verifierIdentiteActive(alice, {
        apiBaseUrl: 'https://registry.example',
        registryPubKeyHex: sodiumRef.to_hex(regKp.publicKey)
      })
    ).rejects.toThrow(/ne correspondent pas/i);
  });

  it('signe VERROU-REGISTER-V2 et VERROU-REVOKE-V2 et valide les réponses signées du serveur', async () => {
    const regKp = sodiumRef.crypto_sign_keypair();
    const profil: ProfilLocal = {
      prenom: alice.name,
      empreinte: alice.empreinte,
      sasCode: alice.sasCode,
      clePubChiffrement: alice.clePubChiffrement,
      clePriveeChiffrement: alice.clePriveeChiffrement,
      clePubSignature: alice.clePubSignature,
      clePriveeSignature: alice.clePriveeSignature,
      clePubRevoquation: alice.clePubRevoquation,
      clePriveeRevoquationSeed: alice.clePriveeRevoquation.slice(0, 32)
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      if (url.pathname === '/api/v1/profils') {
        expect(typeof body.nonce).toBe('string');
        expect(typeof body.ts).toBe('number');
        const msg = sodiumRef.from_string(
          `VERROU-REGISTER-V2\n${alice.empreinte}\n${sodiumRef.to_hex(sodiumRef.from_string(alice.name))}\n${sodiumRef.to_hex(alice.clePubChiffrement)}\n${sodiumRef.to_hex(alice.clePubSignature)}\n${sodiumRef.to_hex(alice.clePubRevoquation)}\n${body.nonce}\n${body.ts}`
        );
        expect(
          sodiumRef.crypto_sign_verify_detached(
            sodiumRef.from_hex(String(body.signature_enregistrement_hex)),
            msg,
            alice.clePubSignature
          )
        ).toBe(true);
        return signServerBody(regKp.privateKey, '/api/v1/profils', 201, {
          empreinte: alice.empreinte,
          prenom: alice.name,
          cle_pub_chiffrement_hex: sodiumRef.to_hex(alice.clePubChiffrement),
          cle_pub_signature_hex: sodiumRef.to_hex(alice.clePubSignature),
          statut: 'active',
          nonce: body.nonce,
          server_ts: Math.floor(Date.now() / 1000)
        });
      }

      const revokePath = `/api/v1/annuaire/${alice.empreinte}/revoquer`;
      expect(url.pathname).toBe(revokePath);
      const revMsg = sodiumRef.from_string(
        `VERROU-REVOKE-V2\n${alice.empreinte}\n${body.nonce}\n${body.ts}`
      );
      expect(
        sodiumRef.crypto_sign_verify_detached(
          sodiumRef.from_hex(String(body.signature_hex)),
          revMsg,
          alice.clePubRevoquation
        )
      ).toBe(true);
      return signServerBody(regKp.privateKey, revokePath, 200, {
        empreinte: alice.empreinte,
        statut: 'revoquee',
        nonce: body.nonce,
        server_ts: Math.floor(Date.now() / 1000)
      });
    });

    await enregistrerIdentite(profil, {
      apiBaseUrl: 'https://registry.example',
      registryPubKeyHex: sodiumRef.to_hex(regKp.publicKey)
    });

    const recoveryCode = `VLK-RECOVERY-V1:${alice.empreinte}:${sodiumRef.to_hex(
      alice.clePriveeRevoquation.slice(0, 32)
    )}`;
    const revokedFp = await revoquerIdentite(recoveryCode, {
      apiBaseUrl: 'https://registry.example',
      registryPubKeyHex: sodiumRef.to_hex(regKp.publicKey)
    });

    expect(revokedFp).toBe(alice.empreinte);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
