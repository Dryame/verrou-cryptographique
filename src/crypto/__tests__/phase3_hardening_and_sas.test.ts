import fs from 'node:fs';
import path from 'node:path';
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  calculerEmpreinteEtSas,
  creerCarteContact,
  creerCodeRecuperation,
  genererIdentite,
  lireCarteContact,
  sanitizeDisplayName,
  stripDisallowedControlAndBidiChars
} from '../cryptoService';
import {
  parseAndValidateRecoveryCode,
  verifierPropreIdentiteRegistre
} from '../recoveryRegistry';
import { getSodium } from '../sodium';
import {
  broadcastTabEvent,
  subscribeTabEvents,
  withTabLock
} from '../tabCoordination';
import { DEFAULT_WORKSPACE_SETTINGS } from '../../data/settingsStore';
import { buildContentSecurityPolicy } from '../../security/csp';
import { sanitizeDownloadFilename } from '../../utils/filePreview';

describe('Phase 3 — Durcissement Web, SAS 66 bits, Normalisation & Auto-surveillance', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('génère un code SAS 4x5 chiffres déterministe (~66 bits) et conserve l’empreinte BLAKE2b-256 hex', async () => {
    const sodium = await getSodium();
    const profil = await genererIdentite('Amina');

    expect(profil.empreinte).toMatch(/^[0-9a-f]{64}$/);
    expect(profil.sasCode).toMatch(/^\d{5} - \d{5} - \d{5} - \d{5}$/);

    const recomputed = calculerEmpreinteEtSas(
      profil.clePubChiffrement,
      profil.clePubSignature,
      sodium
    );
    expect(recomputed.empreinte).toBe(profil.empreinte);
    expect(recomputed.sasCode).toBe(profil.sasCode);

    const flippedBoxKey = new Uint8Array(profil.clePubChiffrement);
    flippedBoxKey[0] ^= 0x01;
    const different = calculerEmpreinteEtSas(flippedBoxKey, profil.clePubSignature, sodium);
    expect(different.empreinte).not.toBe(profil.empreinte);
    expect(different.sasCode).not.toBe(profil.sasCode);
    expect(different.sasCode).toMatch(/^\d{5} - \d{5} - \d{5} - \d{5}$/);
  });

  it('normalise NFC et supprime caractères Bidi (RLO/LRO/isolates) et contrôles C0/C1 sans casser le texte légitime', async () => {
    const decomposed = 'Idrissa\u0020Ya\u0301me\u0301ogo\u202e\u2066\u0007\u007f';
    const sanitized = sanitizeDisplayName(decomposed);
    expect(sanitized).toBe('Idrissa Ya\u0301me\u0301ogo'.normalize('NFC'));
    expect(sanitized).not.toContain('\u202e');
    expect(sanitized).not.toContain('\u2066');
    expect(sanitized).not.toContain('\u0007');

    expect(stripDisallowedControlAndBidiChars('abc\u200e\u202edef\u0000\u0085ghi')).toBe('abcdefghi');

    expect(sanitizeDownloadFilename('../../rapport\u202egnp.pdf\u0000')).toBe('rapportgnp.pdf');

    const profil = await genererIdentite('Koffi\u202e');
    expect(profil.prenom).toBe('Koffi');
    const card = await creerCarteContact(profil);
    const parsedCard = await lireCarteContact(card);
    expect(parsedCard.prenom).toBe('Koffi');
    expect(parsedCard.sasCode).toBe(profil.sasCode);
  });

  it('génère et valide VLK-RECOVERY-V2 avec somme de contrôle BLAKE2b et garde compatibilité V1', async () => {
    const sodium = await getSodium();
    const profil = await genererIdentite('Salif');
    const codeV2 = await creerCodeRecuperation(profil);
    expect(codeV2).toMatch(/^VLK-RECOVERY-V2:[0-9a-f]{64}:[0-9a-f]{64}:[0-9a-f]{8}$/);

    const parsedV2 = parseAndValidateRecoveryCode(codeV2, sodium);
    expect(parsedV2.version).toBe(2);
    expect(parsedV2.empreinte).toBe(profil.empreinte);

    // Altération d'un seul caractère dans le checksum -> rejet avant appel réseau
    const lastChar = codeV2.slice(-1);
    const corruptedChecksumCode = `${codeV2.slice(0, -1)}${lastChar === '0' ? '1' : '0'}`;
    expect(() => parseAndValidateRecoveryCode(corruptedChecksumCode, sodium)).toThrow(
      /somme de contrôle invalide/i
    );

    const legacyV1 = `VLK-RECOVERY-V1:${profil.empreinte}:${sodium.to_hex(profil.clePriveeRevoquationSeed)}`;
    const parsedV1 = parseAndValidateRecoveryCode(legacyV1, sodium);
    expect(parsedV1.version).toBe(1);
    expect(parsedV1.empreinte).toBe(profil.empreinte);
  });

  it('détecte au registre si sa propre identité est active, révoquée, absente ou hors ligne (H-6)', async () => {
    const sodium = await getSodium();
    const profil = await genererIdentite('Fatima');
    const registryPair = sodium.crypto_sign_keypair();
    const registryPubKeyHex = sodium.to_hex(registryPair.publicKey);
    const apiBaseUrl = 'https://registry.example.test';

    const buildSignedGetMock = (statusCode: number, bodyFactory: (nonce: string) => Record<string, unknown>) => {
      return vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        const nonce = url.searchParams.get('nonce') ?? '';
        const bodyObj = {
          ...bodyFactory(nonce),
          nonce,
          server_ts: Math.floor(Date.now() / 1000)
        };
        const rawBody = JSON.stringify(bodyObj);
        const msg = sodium.from_string(
          `VERROU-REGISTRY-RESP-V1\n${url.pathname}\n${statusCode}\n${rawBody}`
        );
        const sigHex = sodium.to_hex(sodium.crypto_sign_detached(msg, registryPair.privateKey));
        return new Response(rawBody, {
          status: statusCode,
          headers: {
            'Content-Type': 'application/json',
            'x-registry-signature': sigHex
          }
        });
      });
    };

    // 1. Active OK
    vi.stubGlobal(
      'fetch',
      buildSignedGetMock(200, () => ({
        statut: 'active',
        empreinte: profil.empreinte,
        cle_pub_chiffrement_hex: sodium.to_hex(profil.clePubChiffrement),
        cle_pub_signature_hex: sodium.to_hex(profil.clePubSignature)
      }))
    );
    const okRes = await verifierPropreIdentiteRegistre(profil, { apiBaseUrl, registryPubKeyHex });
    expect(okRes.status).toBe('ok');

    // 2. Révoquée -> status: 'revoked'
    vi.stubGlobal(
      'fetch',
      buildSignedGetMock(200, () => ({
        statut: 'revoquee',
        empreinte: profil.empreinte
      }))
    );
    const revokedRes = await verifierPropreIdentiteRegistre(profil, { apiBaseUrl, registryPubKeyHex });
    expect(revokedRes.status).toBe('revoked');
    expect(revokedRes.message).toMatch(/révoquée/i);

    // 3. Absente (404 signé) -> status: 'mismatch_or_missing'
    vi.stubGlobal(
      'fetch',
      buildSignedGetMock(404, () => ({
        statut: 'introuvable',
        detail: 'Profil introuvable'
      }))
    );
    const missingRes = await verifierPropreIdentiteRegistre(profil, { apiBaseUrl, registryPubKeyHex });
    expect(missingRes.status).toBe('mismatch_or_missing');

    // 4. Réseau coupé -> status: 'offline' sans faux positif
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );
    const offlineRes = await verifierPropreIdentiteRegistre(profil, { apiBaseUrl, registryPubKeyHex });
    expect(offlineRes.status).toBe('offline');
  });

  it('sérialise strictement les accès concurrents avec withTabLock et filtre ses propres broadcasts', async () => {
    const timeline: string[] = [];

    await Promise.all([
      withTabLock('test-lock-phase3', async () => {
        timeline.push('t1-start');
        await new Promise(resolve => setTimeout(resolve, 25));
        timeline.push('t1-end');
      }),
      withTabLock('test-lock-phase3', async () => {
        timeline.push('t2-start');
        timeline.push('t2-end');
      })
    ]);

    expect(timeline).toEqual(['t1-start', 't1-end', 't2-start', 't2-end']);

    const receivedEvents: string[] = [];
    class MockBroadcastChannel {
      onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
      static listeners = new Set<MockBroadcastChannel>();
      constructor() {
        MockBroadcastChannel.listeners.add(this);
      }
      postMessage(data: unknown) {
        for (const listener of MockBroadcastChannel.listeners) {
          listener.onmessage?.({ data } as MessageEvent<unknown>);
        }
      }
      close() {
        MockBroadcastChannel.listeners.delete(this);
      }
    }
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    const unsubscribe = subscribeTabEvents(evt => receivedEvents.push(evt.type));
    // Message émis par le même onglet -> doit être ignoré
    broadcastTabEvent({ type: 'SESSION_LOCKED', fingerprint: 'abc' });
    expect(receivedEvents).toEqual([]);

    // Message émis par un autre onglet -> doit être reçu
    for (const listener of MockBroadcastChannel.listeners) {
      listener.onmessage?.({
        data: { type: 'SESSION_LOCKED', senderTabId: 'other-tab-id', fingerprint: 'abc' }
      } as MessageEvent<unknown>);
    }
    expect(receivedEvents).toEqual(['SESSION_LOCKED']);
    unsubscribe();
  });

  it('construit une CSP stricte sans style/script inline en production et bloque toute fuite Google Fonts ou bytesToDataUrl', () => {
    const prodCsp = buildContentSecurityPolicy({
      apiBaseUrl: 'https://api.fasolock.org/v1',
      includeFrameAncestors: true,
      allowDevInline: false
    });

    expect(prodCsp).toContain("default-src 'self'");
    expect(prodCsp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(prodCsp).toContain("style-src 'self'");
    expect(prodCsp).toContain("font-src 'self'");
    expect(prodCsp).toContain("connect-src 'self' https://api.fasolock.org");
    expect(prodCsp).toContain("object-src 'none'");
    expect(prodCsp).toContain("base-uri 'none'");
    expect(prodCsp).toContain("frame-ancestors 'none'");
    expect(prodCsp).toContain("require-trusted-types-for 'script'");
    expect(prodCsp).not.toContain('unsafe-inline');

    expect(DEFAULT_WORKSPACE_SETTINGS.autoLockMinutes).toBe(15);
    expect(DEFAULT_WORKSPACE_SETTINGS.autoLockOnHidden).toBe(true);

    const projectRoot = path.resolve(__dirname, '../../..');
    const filesToInspect = [
      'index.html',
      'vite.config.ts',
      'src/App.tsx',
      'src/index.css',
      'src/main.tsx',
      'src/hooks/useAuthSession.ts',
      'src/hooks/useEncryptFlow.ts',
      'src/hooks/useDecryptFlow.ts'
    ];
    for (const relPath of filesToInspect) {
      const content = fs.readFileSync(path.join(projectRoot, relPath), 'utf8');
      expect(content).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
      expect(content).not.toContain('bytesToDataUrl');
      if (relPath.endsWith('.tsx')) {
        expect(content).not.toMatch(/style=\{\{/);
      }
    }
  });
});
