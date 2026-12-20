import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import _sodium from 'libsodium-wrappers-sumo';
import { WebSocketServer, WebSocket } from 'ws';
import { buildContentSecurityPolicy } from './src/security/csp';
import {
  HEX_32_RE,
  HEX_64_RE,
  HEX_128_RE,
  RELAY_AUTH_CLOCK_SKEW_SEC,
  RELAY_MAX_HTTP_ENVELOPE_CHARS,
  RELAY_MAX_WS_ENVELOPE_CHARS,
  RelayStore,
  sanitizeRelayFileName,
  type PublicRelayEnvelope,
  type RelayEnvelopeEncoding,
  type RelayEnvelopeKind,
} from './server/relayStore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RegistryRecord {
  prenom: string;
  selDerivationHex: string;
  argon2Memoire: number;
  argon2Iterations: number;
  empreinte: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
  clePubRevoquation: Uint8Array;
  statut: 'active' | 'revoquee';
  dateCreation: string;
}

const registry = new Map<string, RegistryRecord>();

function isValidHex(value: unknown, expectedLength: number): value is string {
  return typeof value === 'string' && value.length === expectedLength && /^[0-9a-f]+$/i.test(value);
}

async function createApp() {
  await _sodium.ready;
  const sodium = _sodium;
  const isProduction = process.env.NODE_ENV === 'production';
  const strictProdCsp = buildContentSecurityPolicy({
    apiBaseUrl: process.env.VITE_API_BASE_URL,
    includeFrameAncestors: true,
  });
  const devReportOnlyCsp = buildContentSecurityPolicy({
    apiBaseUrl: process.env.VITE_API_BASE_URL,
    includeFrameAncestors: false,
    allowDevInline: false,
    allowDevWs: true,
  });

  const relayStore = new RelayStore(process.env.RELAY_STORE_PATH);
  const socketsByFingerprint = new Map<string, Set<WebSocket>>();
  const relayCleanupTimer = setInterval(() => {
    relayStore.cleanupExpired();
  }, 10 * 60 * 1000);
  relayCleanupTimer.unref();

  const extractBearerToken = (req: Request): string | null => {
    const authHeader = req.headers.authorization;
    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice('Bearer '.length).trim();
    return HEX_64_RE.test(token) ? token : null;
  };

  const verifyRelayAuthProof = (payload: {
    empreinte?: unknown;
    clePubSignatureHex?: unknown;
    nonce?: unknown;
    ts?: unknown;
    signatureHex?: unknown;
  }): { ok: true; empreinte: string } | { ok: false; error: string } => {
    const { empreinte, clePubSignatureHex, nonce, ts, signatureHex } = payload;
    if (
      typeof empreinte !== 'string' ||
      !HEX_64_RE.test(empreinte) ||
      typeof clePubSignatureHex !== 'string' ||
      !HEX_64_RE.test(clePubSignatureHex) ||
      typeof nonce !== 'string' ||
      !HEX_64_RE.test(nonce) ||
      typeof signatureHex !== 'string' ||
      !HEX_128_RE.test(signatureHex) ||
      typeof ts !== 'number' ||
      !Number.isFinite(ts)
    ) {
      return { ok: false, error: 'Paramètres d’authentification du relais invalides.' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - ts) > RELAY_AUTH_CLOCK_SKEW_SEC) {
      return { ok: false, error: 'Horodatage d’authentification expiré.' };
    }

    if (!relayStore.consumeChallenge(nonce)) {
      return { ok: false, error: 'Défi d’authentification expiré ou déjà utilisé.' };
    }

    const fpLower = empreinte.toLowerCase();
    const pkLower = clePubSignatureHex.toLowerCase();
    const message = sodium.from_string(`VERROU-RELAY-AUTH-V1\n${fpLower}\n${nonce.toLowerCase()}\n${ts}`);
    let sigValid = false;
    try {
      sigValid = sodium.crypto_sign_verify_detached(
        sodium.from_hex(signatureHex),
        message,
        sodium.from_hex(pkLower)
      );
    } catch {
      sigValid = false;
    }
    if (!sigValid) {
      return { ok: false, error: 'Signature Ed25519 du relais invalide.' };
    }

    const regRecord = registry.get(fpLower);
    const registrySignKeyHex = regRecord ? sodium.to_hex(regRecord.clePubSignature) : undefined;
    if (!relayStore.verifyAndBindSignKey(fpLower, pkLower, registrySignKeyHex)) {
      return { ok: false, error: 'Clé de signature incompatible avec cette boîte de réception.' };
    }

    return { ok: true, empreinte: fpLower };
  };

  const validateAndEnqueue = (
    senderFingerprint: string,
    raw: Record<string, unknown>,
    maxEnvelopeChars: number
  ):
    | { ok: true; status: 'stored' | 'duplicate'; item: PublicRelayEnvelope }
    | { ok: false; code: number; error: string } => {
    const id = typeof raw.id === 'string' ? raw.id.trim().toLowerCase() : '';
    const recipientFingerprint =
      typeof raw.recipientFingerprint === 'string'
        ? raw.recipientFingerprint.trim().toLowerCase()
        : '';
    const kind = raw.kind === 'file' ? 'file' : raw.kind === 'message' ? 'message' : null;
    const encoding: RelayEnvelopeEncoding | null =
      raw.encoding === 'vlk3-binary-b64'
        ? 'vlk3-binary-b64'
        : raw.encoding === 'armor'
          ? 'armor'
          : null;
    const envelope = typeof raw.envelope === 'string' ? raw.envelope.trim() : '';
    const sizeBytes = typeof raw.sizeBytes === 'number' && Number.isFinite(raw.sizeBytes)
      ? Math.max(0, Math.floor(raw.sizeBytes))
      : envelope.length;

    if (!HEX_32_RE.test(id) || !HEX_64_RE.test(recipientFingerprint) || !kind || !encoding) {
      return { ok: false, code: 400, error: 'Métadonnées d’enveloppe relais invalides.' };
    }
    if (!envelope || envelope.length > maxEnvelopeChars) {
      return { ok: false, code: 413, error: 'Enveloppe chiffrée vide ou trop volumineuse pour le relais.' };
    }
    if (encoding === 'armor' && !envelope.startsWith('VLK3:') && !envelope.startsWith('VLK2:')) {
      return { ok: false, code: 400, error: 'Seules les enveloppes chiffrées VLK3/VLK2 sont acceptées.' };
    }
    if (encoding === 'vlk3-binary-b64' && !/^[A-Za-z0-9+/=_-]+$/.test(envelope)) {
      return { ok: false, code: 400, error: 'Encodage binaire VLK3 invalide.' };
    }
    if (!relayStore.checkRateLimit(senderFingerprint)) {
      return { ok: false, code: 429, error: 'Limite d’envois atteinte. Réessayez dans un instant.' };
    }

    const result = relayStore.enqueueEnvelope({
      id,
      senderFingerprint,
      recipientFingerprint,
      kind: kind as RelayEnvelopeKind,
      encoding,
      fileName: sanitizeRelayFileName(raw.fileName),
      sizeBytes,
      envelope,
    });

    if (result.status === 'quota_exceeded' || !result.item) {
      return {
        ok: false,
        code: 507,
        error: 'La file d’attente chiffrée de ce destinataire est pleine.',
      };
    }

    return { ok: true, status: result.status, item: result.item };
  };

  const pushEnvelopeToRecipient = (item: PublicRelayEnvelope): boolean => {
    const recipientSockets = socketsByFingerprint.get(item.recipientFingerprint);
    if (!recipientSockets || recipientSockets.size === 0) return false;
    const frame = JSON.stringify({ type: 'relay:envelope', envelope: item });
    let delivered = false;
    for (const sock of recipientSockets) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(frame);
        delivered = true;
      }
    }
    return delivered;
  };

  const app = express();
  app.use('/api/relay/envelopes', express.json({ limit: '24mb' }));
  app.use(express.json({ limit: '64kb' }));

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=(self)');
    if (isProduction) {
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Content-Security-Policy', strictProdCsp);
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    } else {
      res.setHeader('Content-Security-Policy-Report-Only', devReportOnlyCsp);
    }
    next();
  });

  // ==================== RELAY ZERO-KNOWLEDGE HTTP API ====================
  app.post('/api/relay/challenge', (_req: Request, res: Response) => {
    res.json({ nonce: relayStore.issueChallenge(), ts: Math.floor(Date.now() / 1000) });
  });

  app.post('/api/relay/auth', (req: Request, res: Response) => {
    const verified = verifyRelayAuthProof(req.body ?? {});
    if (!verified.ok) {
      res.status(401).json({ detail: verified.error });
      return;
    }
    const { token, expiresAt } = relayStore.issueSessionToken(verified.empreinte);
    res.json({ token, expiresAt, empreinte: verified.empreinte });
  });

  app.post('/api/relay/logout', (req: Request, res: Response) => {
    relayStore.revokeSessionToken(extractBearerToken(req));
    res.json({ ok: true });
  });

  app.get('/api/relay/envelopes', (req: Request, res: Response) => {
    const empreinte = relayStore.verifySessionToken(extractBearerToken(req));
    if (!empreinte) {
      res.status(401).json({ detail: 'Authentification relais requise.' });
      return;
    }
    res.json({ envelopes: relayStore.getPendingForRecipient(empreinte) });
  });

  app.post('/api/relay/envelopes', (req: Request, res: Response) => {
    const empreinte = relayStore.verifySessionToken(extractBearerToken(req));
    if (!empreinte) {
      res.status(401).json({ detail: 'Authentification relais requise.' });
      return;
    }
    const result = validateAndEnqueue(empreinte, (req.body ?? {}) as Record<string, unknown>, RELAY_MAX_HTTP_ENVELOPE_CHARS);
    if (!result.ok) {
      res.status(result.code).json({ detail: result.error });
      return;
    }
    const pushedLive = pushEnvelopeToRecipient(result.item);
    res.status(result.status === 'duplicate' ? 200 : 201).json({
      id: result.item.id,
      status: result.status,
      deliveredLive: pushedLive,
    });
  });

  app.post('/api/relay/envelopes/:id/ack', (req: Request, res: Response) => {
    const empreinte = relayStore.verifySessionToken(extractBearerToken(req));
    if (!empreinte) {
      res.status(401).json({ detail: 'Authentification relais requise.' });
      return;
    }
    const id = String(req.params.id || '').toLowerCase();
    if (!HEX_32_RE.test(id)) {
      res.status(400).json({ detail: 'Identifiant d’enveloppe invalide.' });
      return;
    }
    const deleted = relayStore.acknowledgeEnvelope(empreinte, id);
    res.json({ ok: true, deleted });
  });

  app.post('/api/v1/profils', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const {
      prenom,
      sel_derivation_hex,
      cle_pub_chiffrement_hex,
      cle_pub_signature_hex,
      cle_pub_revoquation_hex,
      empreinte,
      signature_enregistrement_hex,
      argon2_memoire = 65536,
      argon2_iterations = 3,
    } = body;

    if (typeof prenom !== 'string' || prenom.trim().length < 1 || prenom.length > 50) {
      res.status(400).json({ detail: 'Prénom invalide.' });
      return;
    }

    if (
      typeof sel_derivation_hex !== 'string' ||
      sel_derivation_hex.length < 32 ||
      sel_derivation_hex.length > 64 ||
      !/^[0-9a-f]+$/i.test(sel_derivation_hex) ||
      !isValidHex(cle_pub_chiffrement_hex, 64) ||
      !isValidHex(cle_pub_signature_hex, 64) ||
      !isValidHex(cle_pub_revoquation_hex, 64) ||
      !isValidHex(empreinte, 64) ||
      !isValidHex(signature_enregistrement_hex, 128)
    ) {
      res.status(400).json({ detail: 'Format hexadécimal invalide.' });
      return;
    }

    const normalizedEmpreinte = empreinte.toLowerCase();
    const cleChiffBytes = sodium.from_hex(cle_pub_chiffrement_hex);
    const cleSigBytes = sodium.from_hex(cle_pub_signature_hex);
    const cleRevocationBytes = sodium.from_hex(cle_pub_revoquation_hex);
    const signatureBytes = sodium.from_hex(signature_enregistrement_hex);

    const combined = new Uint8Array(cleChiffBytes.length + cleSigBytes.length);
    combined.set(cleChiffBytes);
    combined.set(cleSigBytes, cleChiffBytes.length);
    const empreinteCalculee = sodium.to_hex(sodium.crypto_generichash(32, combined, null));

    if (!sodium.memcmp(sodium.from_hex(empreinteCalculee), sodium.from_hex(normalizedEmpreinte))) {
      res.status(400).json({ detail: "L'empreinte ne correspond pas aux clés publiques." });
      return;
    }

    const message = sodium.from_string(
      `VERROU-REGISTER-V1\n${normalizedEmpreinte}\n${cle_pub_revoquation_hex.toLowerCase()}`
    );

    const validSignature = sodium.crypto_sign_verify_detached(signatureBytes, message, cleSigBytes);
    if (!validSignature) {
      res.status(401).json({ detail: 'La preuve de possession de la clé de signature est invalide.' });
      return;
    }

    const existing = registry.get(normalizedEmpreinte);
    if (existing) {
      if (
        !sodium.memcmp(existing.clePubChiffrement, cleChiffBytes) ||
        !sodium.memcmp(existing.clePubSignature, cleSigBytes)
      ) {
        res.status(409).json({ detail: 'Cette empreinte est déjà associée à d’autres clés.' });
        return;
      }

      res.json({
        prenom: existing.prenom,
        empreinte: existing.empreinte,
        cle_pub_chiffrement_hex: sodium.to_hex(existing.clePubChiffrement),
        cle_pub_signature_hex: sodium.to_hex(existing.clePubSignature),
        statut: existing.statut,
      });
      return;
    }

    const record: RegistryRecord = {
      prenom: prenom.trim(),
      selDerivationHex: sel_derivation_hex,
      argon2Memoire: typeof argon2_memoire === 'number' ? argon2_memoire : 65536,
      argon2Iterations: typeof argon2_iterations === 'number' ? argon2_iterations : 3,
      empreinte: normalizedEmpreinte,
      clePubChiffrement: cleChiffBytes,
      clePubSignature: cleSigBytes,
      clePubRevoquation: cleRevocationBytes,
      statut: 'active',
      dateCreation: new Date().toISOString(),
    };

    registry.set(normalizedEmpreinte, record);

    res.json({
      prenom: record.prenom,
      empreinte: record.empreinte,
      cle_pub_chiffrement_hex: sodium.to_hex(record.clePubChiffrement),
      cle_pub_signature_hex: sodium.to_hex(record.clePubSignature),
      statut: record.statut,
    });
  });

  app.get('/api/v1/annuaire/:empreinte', (req: Request, res: Response) => {
    const rawEmpreinte = String(req.params.empreinte || '').toLowerCase();
    const record = registry.get(rawEmpreinte);
    if (!record) {
      res.status(404).json({ detail: 'Profil introuvable.' });
      return;
    }

    res.json({
      prenom: record.prenom,
      empreinte: record.empreinte,
      cle_pub_chiffrement_hex: sodium.to_hex(record.clePubChiffrement),
      cle_pub_signature_hex: sodium.to_hex(record.clePubSignature),
      statut: record.statut,
    });
  });

  app.post('/api/v1/annuaire/:empreinte/revoquer', (req: Request, res: Response) => {
    const rawEmpreinte = String(req.params.empreinte || '').toLowerCase();
    const signatureHex = req.body?.signature_hex;

    if (!isValidHex(signatureHex, 128)) {
      res.status(400).json({ detail: 'Signature hexadécimale invalide.' });
      return;
    }

    const record = registry.get(rawEmpreinte);
    if (!record) {
      res.status(404).json({ detail: 'Profil introuvable.' });
      return;
    }

    if (record.statut === 'revoquee') {
      res.status(400).json({ detail: 'Cette identité est déjà révoquée.' });
      return;
    }

    const message = sodium.from_string(`VERROU-REVOKE-V1\n${rawEmpreinte}`);
    const signatureBytes = sodium.from_hex(signatureHex);
    const valid = sodium.crypto_sign_verify_detached(signatureBytes, message, record.clePubRevoquation);
    if (!valid) {
      res.status(401).json({ detail: 'Signature de révocation invalide.' });
      return;
    }

    record.statut = 'revoquee';
    res.json({ message: 'Identité révoquée avec succès.', statut: record.statut });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: RELAY_MAX_WS_ENVELOPE_CHARS,
  });

  const isAllowedWsOrigin = (req: http.IncomingMessage): boolean => {
    const originHeader = req.headers.origin;
    if (!originHeader) return true;
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (!hostHeader) return true;
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      return originHost === hostHeader;
    } catch {
      return false;
    }
  };

  server.on('upgrade', (req, socket, head) => {
    const rawUrl = req.url || '/';
    let pathname = '/';
    try {
      pathname = new URL(rawUrl, 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname !== '/ws/relay') {
      return;
    }
    if (!isAllowedWsOrigin(req)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, ws => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', ws => {
    let authedFingerprint: string | null = null;
    let sessionToken: string | null = null;

    const challengeNonce = relayStore.issueChallenge();
    ws.send(JSON.stringify({ type: 'auth:challenge', nonce: challengeNonce, ts: Math.floor(Date.now() / 1000) }));

    const registerSocket = (fp: string) => {
      let set = socketsByFingerprint.get(fp);
      if (!set) {
        set = new Set();
        socketsByFingerprint.set(fp, set);
      }
      set.add(ws);
    };

    const unregisterSocket = () => {
      if (authedFingerprint) {
        const set = socketsByFingerprint.get(authedFingerprint);
        if (set) {
          set.delete(ws);
          if (set.size === 0) socketsByFingerprint.delete(authedFingerprint);
        }
      }
      if (sessionToken) {
        relayStore.revokeSessionToken(sessionToken);
        sessionToken = null;
      }
    };

    ws.on('message', rawData => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        ws.send(JSON.stringify({ type: 'relay:error', error: 'Message WebSocket invalide.' }));
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';
      if (type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        return;
      }

      if (type === 'auth:response') {
        if (authedFingerprint) return;
        const verified = verifyRelayAuthProof(msg);
        if (!verified.ok) {
          ws.send(JSON.stringify({ type: 'auth:error', error: verified.error }));
          ws.close(4001, 'Auth failed');
          return;
        }
        authedFingerprint = verified.empreinte;
        const issued = relayStore.issueSessionToken(authedFingerprint);
        sessionToken = issued.token;
        registerSocket(authedFingerprint);

        const pending = relayStore.getPendingForRecipient(authedFingerprint);
        ws.send(
          JSON.stringify({
            type: 'auth:ok',
            empreinte: authedFingerprint,
            token: issued.token,
            expiresAt: issued.expiresAt,
            pendingCount: pending.length,
          })
        );
        for (const item of pending) {
          ws.send(JSON.stringify({ type: 'relay:envelope', envelope: item }));
        }
        return;
      }

      if (!authedFingerprint) {
        ws.send(JSON.stringify({ type: 'auth:error', error: 'Authentification requise.' }));
        return;
      }

      if (type === 'relay:sync') {
        const pending = relayStore.getPendingForRecipient(authedFingerprint);
        for (const item of pending) {
          ws.send(JSON.stringify({ type: 'relay:envelope', envelope: item }));
        }
        return;
      }

      if (type === 'relay:send') {
        const requestId = typeof msg.requestId === 'string' ? msg.requestId : undefined;
        const result = validateAndEnqueue(authedFingerprint, msg, RELAY_MAX_WS_ENVELOPE_CHARS);
        if (!result.ok) {
          ws.send(JSON.stringify({ type: 'relay:send:error', requestId, error: result.error }));
          return;
        }
        const deliveredLive = pushEnvelopeToRecipient(result.item);
        ws.send(
          JSON.stringify({
            type: 'relay:send:ok',
            requestId,
            id: result.item.id,
            status: result.status,
            deliveredLive,
          })
        );
        return;
      }

      if (type === 'relay:ack') {
        const id = typeof msg.id === 'string' ? msg.id.trim().toLowerCase() : '';
        if (!HEX_32_RE.test(id)) return;
        relayStore.acknowledgeEnvelope(authedFingerprint, id);
        ws.send(JSON.stringify({ type: 'relay:ack:ok', id }));
      }
    });

    ws.on('close', unregisterSocket);
    ws.on('error', unregisterSocket);
  });

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
