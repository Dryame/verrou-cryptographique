import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type RelayEnvelopeKind = 'message' | 'file';
export type RelayEnvelopeEncoding = 'armor' | 'vlk3-binary-b64';

export interface StoredRelayEnvelope {
  id: string;
  senderFingerprint: string;
  recipientFingerprint: string;
  kind: RelayEnvelopeKind;
  encoding: RelayEnvelopeEncoding;
  fileName?: string;
  sizeBytes: number;
  envelope: string;
  createdAt: string;
  expiresAt: number;
}

export interface PublicRelayEnvelope {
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

interface RelayPersistedState {
  boundSignKeys: Record<string, string>;
  envelopes: StoredRelayEnvelope[];
}

export const HEX_32_RE = /^[0-9a-f]{32}$/i;
export const HEX_64_RE = /^[0-9a-f]{64}$/i;
export const HEX_128_RE = /^[0-9a-f]{128}$/i;

export const RELAY_MAX_HTTP_ENVELOPE_CHARS = 22 * 1024 * 1024; // ~16 MB binary in base64
export const RELAY_MAX_WS_ENVELOPE_CHARS = 6 * 1024 * 1024;
export const RELAY_MAX_PENDING_PER_RECIPIENT = 50;
export const RELAY_ENVELOPE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const RELAY_CHALLENGE_TTL_MS = 60 * 1000; // 60 seconds
export const RELAY_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
export const RELAY_RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
export const RELAY_RATE_LIMIT_MAX_SENDS = 30;
export const RELAY_AUTH_CLOCK_SKEW_SEC = 120;

export function sanitizeRelayFileName(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const base = raw
    .replaceAll('\\', '/')
    .split('/')
    .pop()
    ?.replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .trim();
  if (!base) return undefined;
  return base.slice(0, 120);
}

export function toPublicRelayEnvelope(item: StoredRelayEnvelope): PublicRelayEnvelope {
  return {
    id: item.id,
    senderFingerprint: item.senderFingerprint,
    recipientFingerprint: item.recipientFingerprint,
    kind: item.kind,
    encoding: item.encoding,
    ...(item.fileName ? { fileName: item.fileName } : {}),
    sizeBytes: item.sizeBytes,
    envelope: item.envelope,
    createdAt: item.createdAt,
  };
}

export class RelayStore {
  private readonly envelopes = new Map<string, StoredRelayEnvelope>(); // key = `${recipient}:${id}`
  private readonly boundSignKeys = new Map<string, string>(); // empreinte -> clePubSignatureHex
  private readonly challenges = new Map<string, number>(); // nonce -> expiresAt
  private readonly sessions = new Map<string, { empreinte: string; expiresAt: number }>();
  private readonly sendRate = new Map<string, { count: number; resetAt: number }>();
  private readonly storePath: string | null;
  private persistAvailable = true;

  constructor(storePath?: string) {
    const trimmed = (storePath ?? '').trim();
    if (trimmed) {
      this.storePath = path.resolve(trimmed);
    } else {
      this.storePath = path.resolve(process.cwd(), '.data', 'relay-queue.json');
    }
    this.loadFromDisk();
  }

  private mailboxKey(recipientFingerprint: string, id: string): string {
    return `${recipientFingerprint.toLowerCase()}:${id.toLowerCase()}`;
  }

  private loadFromDisk(): void {
    if (!this.storePath) return;
    try {
      if (!fs.existsSync(this.storePath)) return;
      const raw = fs.readFileSync(this.storePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<RelayPersistedState> | null;
      if (!parsed || typeof parsed !== 'object') return;
      if (parsed.boundSignKeys && typeof parsed.boundSignKeys === 'object') {
        for (const [fp, pk] of Object.entries(parsed.boundSignKeys)) {
          if (HEX_64_RE.test(fp) && HEX_64_RE.test(pk)) {
            this.boundSignKeys.set(fp.toLowerCase(), pk.toLowerCase());
          }
        }
      }
      const now = Date.now();
      if (Array.isArray(parsed.envelopes)) {
        for (const item of parsed.envelopes) {
          if (
            item &&
            typeof item.id === 'string' &&
            HEX_32_RE.test(item.id) &&
            typeof item.senderFingerprint === 'string' &&
            HEX_64_RE.test(item.senderFingerprint) &&
            typeof item.recipientFingerprint === 'string' &&
            HEX_64_RE.test(item.recipientFingerprint) &&
            typeof item.envelope === 'string' &&
            typeof item.expiresAt === 'number' &&
            item.expiresAt > now
          ) {
            this.envelopes.set(
              this.mailboxKey(item.recipientFingerprint, item.id),
              item
            );
          }
        }
      }
    } catch {
      // Ignore corrupt or unreadable store; operate safely in memory.
    }
  }

  private persistToDisk(): void {
    if (!this.storePath || !this.persistAvailable) return;
    try {
      const dir = path.dirname(this.storePath);
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const payload: RelayPersistedState = {
        boundSignKeys: Object.fromEntries(this.boundSignKeys.entries()),
        envelopes: Array.from(this.envelopes.values()),
      };
      const tmpPath = `${this.storePath}.tmp-${process.pid}-${Date.now()}`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmpPath, this.storePath);
    } catch {
      this.persistAvailable = false;
    }
  }

  cleanupExpired(now = Date.now()): boolean {
    let removed = false;
    for (const [key, item] of this.envelopes.entries()) {
      if (item.expiresAt <= now) {
        this.envelopes.delete(key);
        removed = true;
      }
    }
    for (const [nonce, exp] of this.challenges.entries()) {
      if (exp <= now) this.challenges.delete(nonce);
    }
    for (const [token, sess] of this.sessions.entries()) {
      if (sess.expiresAt <= now) this.sessions.delete(token);
    }
    for (const [fp, entry] of this.sendRate.entries()) {
      if (entry.resetAt <= now) this.sendRate.delete(fp);
    }
    if (removed) {
      this.persistToDisk();
    }
    return removed;
  }

  issueChallenge(): string {
    this.cleanupExpired();
    const nonce = crypto.randomBytes(32).toString('hex');
    this.challenges.set(nonce, Date.now() + RELAY_CHALLENGE_TTL_MS);
    return nonce;
  }

  consumeChallenge(nonce: string): boolean {
    const exp = this.challenges.get(nonce);
    if (!exp) return false;
    this.challenges.delete(nonce);
    return exp > Date.now();
  }

  verifyAndBindSignKey(empreinte: string, clePubSignatureHex: string, registrySignKeyHex?: string): boolean {
    const fp = empreinte.toLowerCase();
    const pk = clePubSignatureHex.toLowerCase();
    if (registrySignKeyHex && registrySignKeyHex.toLowerCase() !== pk) {
      return false;
    }
    const existing = this.boundSignKeys.get(fp);
    if (existing && existing !== pk) {
      return false;
    }
    if (!existing) {
      this.boundSignKeys.set(fp, pk);
      this.persistToDisk();
    }
    return true;
  }

  issueSessionToken(empreinte: string): { token: string; expiresAt: number } {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + RELAY_TOKEN_TTL_MS;
    this.sessions.set(token, { empreinte: empreinte.toLowerCase(), expiresAt });
    return { token, expiresAt };
  }

  verifySessionToken(token: string | null | undefined): string | null {
    if (!token || !HEX_64_RE.test(token)) return null;
    const sess = this.sessions.get(token);
    if (!sess) return null;
    if (sess.expiresAt <= Date.now()) {
      this.sessions.delete(token);
      return null;
    }
    return sess.empreinte;
  }

  revokeSessionToken(token: string | null | undefined): void {
    if (token) this.sessions.delete(token);
  }

  checkRateLimit(senderFingerprint: string): boolean {
    const fp = senderFingerprint.toLowerCase();
    const now = Date.now();
    const entry = this.sendRate.get(fp);
    if (!entry || entry.resetAt <= now) {
      this.sendRate.set(fp, { count: 1, resetAt: now + RELAY_RATE_LIMIT_WINDOW_MS });
      return true;
    }
    if (entry.count >= RELAY_RATE_LIMIT_MAX_SENDS) {
      return false;
    }
    entry.count += 1;
    return true;
  }

  getPendingForRecipient(recipientFingerprint: string): PublicRelayEnvelope[] {
    this.cleanupExpired();
    const target = recipientFingerprint.toLowerCase();
    const list: StoredRelayEnvelope[] = [];
    for (const item of this.envelopes.values()) {
      if (item.recipientFingerprint === target) {
        list.push(item);
      }
    }
    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return list.map(toPublicRelayEnvelope);
  }

  countPendingForRecipient(recipientFingerprint: string): number {
    const target = recipientFingerprint.toLowerCase();
    let count = 0;
    for (const item of this.envelopes.values()) {
      if (item.recipientFingerprint === target) count += 1;
    }
    return count;
  }

  enqueueEnvelope(input: {
    id: string;
    senderFingerprint: string;
    recipientFingerprint: string;
    kind: RelayEnvelopeKind;
    encoding: RelayEnvelopeEncoding;
    fileName?: string;
    sizeBytes: number;
    envelope: string;
  }): { status: 'stored' | 'duplicate' | 'quota_exceeded'; item?: PublicRelayEnvelope } {
    this.cleanupExpired();
    const id = input.id.toLowerCase();
    const senderFingerprint = input.senderFingerprint.toLowerCase();
    const recipientFingerprint = input.recipientFingerprint.toLowerCase();
    const key = this.mailboxKey(recipientFingerprint, id);

    const existing = this.envelopes.get(key);
    if (existing) {
      return { status: 'duplicate', item: toPublicRelayEnvelope(existing) };
    }

    if (this.countPendingForRecipient(recipientFingerprint) >= RELAY_MAX_PENDING_PER_RECIPIENT) {
      return { status: 'quota_exceeded' };
    }

    const now = Date.now();
    const stored: StoredRelayEnvelope = {
      id,
      senderFingerprint,
      recipientFingerprint,
      kind: input.kind,
      encoding: input.encoding,
      ...(input.fileName ? { fileName: input.fileName } : {}),
      sizeBytes: Math.max(0, Math.floor(input.sizeBytes)),
      envelope: input.envelope,
      createdAt: new Date(now).toISOString(),
      expiresAt: now + RELAY_ENVELOPE_TTL_MS,
    };

    this.envelopes.set(key, stored);
    this.persistToDisk();
    return { status: 'stored', item: toPublicRelayEnvelope(stored) };
  }

  acknowledgeEnvelope(recipientFingerprint: string, id: string): boolean {
    const key = this.mailboxKey(recipientFingerprint, id);
    const existed = this.envelopes.delete(key);
    if (existed) {
      this.persistToDisk();
    }
    return existed;
  }
}
