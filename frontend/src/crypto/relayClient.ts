import type { ProfilLocal } from './cryptoService';
import { getApiBaseUrl } from './recoveryRegistry';
import { getSodium } from './sodium';

export type RelayEnvelopeKind = 'message' | 'file';
export type RelayEnvelopeEncoding = 'armor' | 'vlk3-binary-b64';

export interface IncomingRelayEnvelope {
  id: string;
  senderFingerprint: string;
  recipientFingerprint: string;
  kind: RelayEnvelopeKind;
  encoding: RelayEnvelopeEncoding;
  fileName?: string;
  sizeBytes: number;
  envelope: string;
  createdAt: string;
}

export interface SendRelayEnvelopeInput {
  id: string;
  recipientFingerprint: string;
  kind: RelayEnvelopeKind;
  encoding: RelayEnvelopeEncoding;
  fileName?: string;
  sizeBytes: number;
  envelope: string;
}

export interface SendRelayEnvelopeResult {
  ok: boolean;
  deliveredLive?: boolean;
  queued?: boolean;
  status?: 'stored' | 'duplicate';
  error?: string;
}

export type RelayConnectionStatus = 'idle' | 'connecting' | 'connected' | 'offline';

export const RELAY_MAX_AUTO_FILE_BYTES = 16 * 1024 * 1024; // 16 MiB raw binary (~21.3 MiB base64)
const RELAY_WS_MAX_ENVELOPE_CHARS = 4 * 1024 * 1024;
const RELAY_MAX_RECONNECT_DELAY_MS = 30_000;
const RELAY_INITIAL_RECONNECT_DELAY_MS = 2_000;
const RELAY_REQUEST_TIMEOUT_MS = 15_000;

export function getRelayHttpBase(override?: string): string {
  const configured = getApiBaseUrl(override).replace(/\/+$/, '');
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.hostname.endsWith('.example')) {
        return '';
      }
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    } catch {
      return '';
    }
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    const protocol = window.location.protocol;
    if (protocol === 'http:' || protocol === 'https:') {
      return window.location.origin;
    }
  }
  return '';
}

export function getRelayWsUrl(override?: string): string {
  const httpBase = getRelayHttpBase(override);
  if (!httpBase) return '';
  try {
    const parsed = new URL(httpBase);
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProtocol}//${parsed.host}/ws/relay`;
  } catch {
    return '';
  }
}

export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.trim();
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

interface PendingWsSend {
  resolve: (result: SendRelayEnvelopeResult) => void;
  timer: ReturnType<typeof setTimeout>;
}

export interface RelayClientCallbacks {
  onStatusChange: (status: RelayConnectionStatus) => void;
  onEnvelope: (envelope: IncomingRelayEnvelope) => void;
}

export class RelayClient {
  private readonly profil: ProfilLocal;
  private readonly callbacks: RelayClientCallbacks;
  private ws: WebSocket | null = null;
  private bearerToken: string | null = null;
  private closedByUser = false;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private readonly pendingSends = new Map<string, PendingWsSend>();
  private readonly seenIds = new Set<string>();
  private authPromise: Promise<boolean> | null = null;

  constructor(profil: ProfilLocal, callbacks: RelayClientCallbacks) {
    this.profil = profil;
    this.callbacks = callbacks;
  }

  connect(): void {
    this.closedByUser = false;
    this.openSocket();
  }

  disconnect(): void {
    this.closedByUser = true;
    this.clearTimers();
    this.rejectPendingSends('Connexion au relais fermée.');

    const tokenToRevoke = this.bearerToken;
    this.bearerToken = null;
    this.authPromise = null;
    this.seenIds.clear();

    if (this.ws) {
      const socket = this.ws;
      this.ws = null;
      try {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        socket.close(1000, 'Session locked');
      } catch {
        // Ignore close errors
      }
    }

    if (tokenToRevoke) {
      const httpBase = getRelayHttpBase();
      if (httpBase) {
        void fetch(`${httpBase}/api/relay/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        }).catch(() => undefined);
      }
    }

    this.callbacks.onStatusChange('idle');
  }

  syncPending(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.bearerToken) {
      this.ws.send(JSON.stringify({ type: 'relay:sync' }));
      return;
    }
    if (this.bearerToken) {
      void this.pullPendingViaHttp();
    }
  }

  markSeen(id: string): void {
    this.seenIds.add(id.toLowerCase());
  }

  async sendEnvelope(input: SendRelayEnvelopeInput): Promise<SendRelayEnvelopeResult> {
    if (this.closedByUser) {
      return { ok: false, error: 'Session verrouillée.' };
    }

    if (
      input.envelope.length <= RELAY_WS_MAX_ENVELOPE_CHARS &&
      this.ws &&
      this.ws.readyState === WebSocket.OPEN &&
      this.bearerToken
    ) {
      return this.sendViaWebSocket(input);
    }

    return this.sendViaHttp(input);
  }

  async ackEnvelope(id: string): Promise<void> {
    const cleanId = id.trim().toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(cleanId)) return;

    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.bearerToken) {
      try {
        this.ws.send(JSON.stringify({ type: 'relay:ack', id: cleanId }));
        return;
      } catch {
        // Fallback to HTTP below
      }
    }

    const token = await this.ensureHttpToken();
    const httpBase = getRelayHttpBase();
    if (!token || !httpBase) return;
    await fetch(`${httpBase}/api/relay/envelopes/${cleanId}/ack`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => undefined);
  }

  private clearTimers(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private rejectPendingSends(reason: string): void {
    for (const [reqId, pending] of this.pendingSends.entries()) {
      clearTimeout(pending.timer);
      pending.resolve({ ok: false, error: reason });
      this.pendingSends.delete(reqId);
    }
  }

  private openSocket(): void {
    if (this.closedByUser) return;
    const wsUrl = getRelayWsUrl();
    if (!wsUrl || typeof WebSocket === 'undefined') {
      this.callbacks.onStatusChange('offline');
      return;
    }

    this.callbacks.onStatusChange('connecting');
    let socket: WebSocket;
    try {
      socket = new WebSocket(wsUrl);
    } catch {
      this.callbacks.onStatusChange('offline');
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.onmessage = event => {
      if (this.closedByUser || this.ws !== socket) return;
      void this.handleSocketMessage(socket, String(event.data));
    };

    socket.onerror = () => {
      if (this.closedByUser || this.ws !== socket) return;
      // onclose will handle fallback status & reconnect
    };

    socket.onclose = () => {
      if (this.ws === socket) {
        this.ws = null;
      }
      if (this.pingTimer !== null) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      this.bearerToken = null;
      this.rejectPendingSends('Connexion au relais interrompue.');
      if (!this.closedByUser) {
        this.callbacks.onStatusChange('offline');
        this.scheduleReconnect();
      }
    };
  }

  private scheduleReconnect(): void {
    if (this.closedByUser || this.reconnectTimer !== null) return;
    const delay = Math.min(
      RELAY_INITIAL_RECONNECT_DELAY_MS * Math.pow(2, this.reconnectAttempt),
      RELAY_MAX_RECONNECT_DELAY_MS
    );
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private async signAuthProof(nonce: string, ts: number): Promise<{
    empreinte: string;
    clePubSignatureHex: string;
    nonce: string;
    ts: number;
    signatureHex: string;
  }> {
    const sodium = await getSodium();
    const fp = this.profil.empreinte.toLowerCase();
    const cleanNonce = nonce.toLowerCase();
    const message = sodium.from_string(`VERROU-RELAY-AUTH-V1\n${fp}\n${cleanNonce}\n${ts}`);
    const signature = sodium.crypto_sign_detached(message, this.profil.clePriveeSignature);
    return {
      empreinte: fp,
      clePubSignatureHex: sodium.to_hex(this.profil.clePubSignature),
      nonce: cleanNonce,
      ts,
      signatureHex: sodium.to_hex(signature),
    };
  }

  private async handleSocketMessage(socket: WebSocket, raw: string): Promise<void> {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';

    if (type === 'auth:challenge') {
      const nonce = typeof msg.nonce === 'string' ? msg.nonce : '';
      const ts = typeof msg.ts === 'number' ? msg.ts : Math.floor(Date.now() / 1000);
      if (!nonce) return;
      try {
        const proof = await this.signAuthProof(nonce, ts);
        if (this.closedByUser || this.ws !== socket || socket.readyState !== WebSocket.OPEN) return;
        socket.send(JSON.stringify({ type: 'auth:response', ...proof }));
      } catch {
        socket.close();
      }
      return;
    }

    if (type === 'auth:ok') {
      const token = typeof msg.token === 'string' ? msg.token : null;
      this.bearerToken = token;
      this.reconnectAttempt = 0;
      this.callbacks.onStatusChange('connected');
      if (this.pingTimer !== null) clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25_000);
      return;
    }

    if (type === 'auth:error') {
      this.bearerToken = null;
      this.callbacks.onStatusChange('offline');
      return;
    }

    if (type === 'relay:envelope' && msg.envelope && typeof msg.envelope === 'object') {
      const env = msg.envelope as Partial<IncomingRelayEnvelope>;
      if (
        typeof env.id === 'string' &&
        typeof env.senderFingerprint === 'string' &&
        typeof env.recipientFingerprint === 'string' &&
        typeof env.envelope === 'string' &&
        (env.kind === 'message' || env.kind === 'file') &&
        (env.encoding === 'armor' || env.encoding === 'vlk3-binary-b64') &&
        typeof env.createdAt === 'string'
      ) {
        const normalizedId = env.id.toLowerCase();
        if (this.seenIds.has(normalizedId)) return;
        this.seenIds.add(normalizedId);
        this.callbacks.onEnvelope({
          id: normalizedId,
          senderFingerprint: env.senderFingerprint.toLowerCase(),
          recipientFingerprint: env.recipientFingerprint.toLowerCase(),
          kind: env.kind,
          encoding: env.encoding,
          fileName: typeof env.fileName === 'string' ? env.fileName : undefined,
          sizeBytes: typeof env.sizeBytes === 'number' ? env.sizeBytes : env.envelope.length,
          envelope: env.envelope,
          createdAt: env.createdAt,
        });
      }
      return;
    }

    if (type === 'relay:send:ok' || type === 'relay:send:error') {
      const requestId = typeof msg.requestId === 'string' ? msg.requestId : '';
      const pending = this.pendingSends.get(requestId);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pendingSends.delete(requestId);
      if (type === 'relay:send:ok') {
        pending.resolve({
          ok: true,
          deliveredLive: Boolean(msg.deliveredLive),
          queued: !msg.deliveredLive,
          status: msg.status === 'duplicate' ? 'duplicate' : 'stored',
        });
      } else {
        pending.resolve({
          ok: false,
          error: typeof msg.error === 'string' ? msg.error : 'Envoi refusé par le relais.',
        });
      }
    }
  }

  private sendViaWebSocket(input: SendRelayEnvelopeInput): Promise<SendRelayEnvelopeResult> {
    const socket = this.ws;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return this.sendViaHttp(input);
    }

    const requestId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return new Promise<SendRelayEnvelopeResult>(resolve => {
      const timer = setTimeout(() => {
        this.pendingSends.delete(requestId);
        resolve({ ok: false, error: 'Délai dépassé lors de la transmission au relais.' });
      }, RELAY_REQUEST_TIMEOUT_MS);

      this.pendingSends.set(requestId, { resolve, timer });
      try {
        socket.send(
          JSON.stringify({
            type: 'relay:send',
            requestId,
            id: input.id,
            recipientFingerprint: input.recipientFingerprint,
            kind: input.kind,
            encoding: input.encoding,
            ...(input.fileName ? { fileName: input.fileName } : {}),
            sizeBytes: input.sizeBytes,
            envelope: input.envelope,
          })
        );
      } catch {
        clearTimeout(timer);
        this.pendingSends.delete(requestId);
        resolve({ ok: false, error: 'Impossible d’envoyer via la connexion temps réel.' });
      }
    });
  }

  private async ensureHttpToken(): Promise<string | null> {
    if (this.bearerToken) return this.bearerToken;
    if (this.authPromise) return this.authPromise.then(ok => (ok ? this.bearerToken : null));

    const httpBase = getRelayHttpBase();
    if (!httpBase) return null;

    this.authPromise = (async () => {
      try {
        const chRes = await fetch(`${httpBase}/api/relay/challenge`, { method: 'POST' });
        if (!chRes.ok) return false;
        const chData = (await chRes.json()) as { nonce?: string; ts?: number };
        if (!chData.nonce || typeof chData.ts !== 'number') return false;
        const proof = await this.signAuthProof(chData.nonce, chData.ts);
        const authRes = await fetch(`${httpBase}/api/relay/auth`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(proof),
        });
        if (!authRes.ok) return false;
        const authData = (await authRes.json()) as { token?: string };
        if (!authData.token) return false;
        this.bearerToken = authData.token;
        return true;
      } catch {
        return false;
      } finally {
        this.authPromise = null;
      }
    })();

    const ok = await this.authPromise;
    return ok ? this.bearerToken : null;
  }

  private async pullPendingViaHttp(): Promise<void> {
    const httpBase = getRelayHttpBase();
    const token = await this.ensureHttpToken();
    if (!httpBase || !token || this.closedByUser) return;
    try {
      const res = await fetch(`${httpBase}/api/relay/envelopes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { envelopes?: IncomingRelayEnvelope[] };
      if (!Array.isArray(data.envelopes)) return;
      for (const env of data.envelopes) {
        const id = env.id.toLowerCase();
        if (this.seenIds.has(id)) continue;
        this.seenIds.add(id);
        this.callbacks.onEnvelope({ ...env, id });
      }
    } catch {
      // Silent fallback when offline
    }
  }

  private async sendViaHttp(input: SendRelayEnvelopeInput): Promise<SendRelayEnvelopeResult> {
    const httpBase = getRelayHttpBase();
    if (!httpBase) {
      return { ok: false, error: 'Relais temps réel indisponible sur cet hébergement.' };
    }

    const token = await this.ensureHttpToken();
    if (!token) {
      return { ok: false, error: 'Relais temps réel inaccessible pour le moment.' };
    }

    try {
      const res = await fetch(`${httpBase}/api/relay/envelopes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        let detail = 'Envoi refusé par le relais.';
        try {
          const errBody = (await res.json()) as { detail?: string };
          if (typeof errBody.detail === 'string' && errBody.detail.trim()) {
            detail = errBody.detail.trim();
          }
        } catch {
          // keep default
        }
        return { ok: false, error: detail };
      }
      const body = (await res.json()) as {
        deliveredLive?: boolean;
        status?: 'stored' | 'duplicate';
      };
      return {
        ok: true,
        deliveredLive: Boolean(body.deliveredLive),
        queued: !body.deliveredLive,
        status: body.status === 'duplicate' ? 'duplicate' : 'stored',
      };
    } catch {
      return { ok: false, error: 'Relais temps réel inaccessible (hors ligne).' };
    }
  }
}
