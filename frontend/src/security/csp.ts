export interface CspBuildOptions {
  apiBaseUrl?: string;
  includeFrameAncestors?: boolean;
  allowDevInline?: boolean;
  allowDevWs?: boolean;
}

export function resolveApiOrigin(apiBaseUrl?: string): string | null {
  const raw = (apiBaseUrl ?? '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    return null;
  }
  return null;
}

function toWsOrigin(httpOrigin: string): string | null {
  try {
    const parsed = new URL(httpOrigin);
    if (parsed.protocol === 'https:') return `wss://${parsed.host}`;
    if (parsed.protocol === 'http:') return `ws://${parsed.host}`;
  } catch {
    return null;
  }
  return null;
}

export function buildContentSecurityPolicy(options: CspBuildOptions = {}): string {
  const apiOrigin = resolveApiOrigin(options.apiBaseUrl);
  const wsApiOrigin = apiOrigin ? toWsOrigin(apiOrigin) : null;
  const connectParts = [`'self'`];
  if (apiOrigin) connectParts.push(apiOrigin);
  if (wsApiOrigin) connectParts.push(wsApiOrigin);
  if (options.allowDevWs) {
    connectParts.push('ws:', 'wss:');
  }
  const connectSources = Array.from(new Set(connectParts)).join(' ');
  const scriptSources = options.allowDevInline
    ? `'self' 'unsafe-inline' 'wasm-unsafe-eval'`
    : `'self' 'wasm-unsafe-eval'`;
  const styleSources = options.allowDevInline ? `'self' 'unsafe-inline'` : `'self'`;

  const directives = [
    `default-src 'self'`,
    `script-src ${scriptSources}`,
    `worker-src 'self'`,
    `style-src ${styleSources}`,
    `font-src 'self'`,
    `img-src 'self' blob: data:`,
    `media-src 'self' mediastream: blob:`,
    `manifest-src 'self'`,
    `connect-src ${connectSources}`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'none'`,
    `require-trusted-types-for 'script'`,
    `trusted-types fasolock default`
  ];

  if (options.includeFrameAncestors) {
    directives.push(`frame-ancestors 'none'`);
  }

  return directives.join('; ');
}
