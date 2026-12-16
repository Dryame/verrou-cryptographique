export interface CspBuildOptions {
  apiBaseUrl?: string;
  includeFrameAncestors?: boolean;
  allowDevInline?: boolean;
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

export function buildContentSecurityPolicy(options: CspBuildOptions = {}): string {
  const apiOrigin = resolveApiOrigin(options.apiBaseUrl);
  const connectSources = apiOrigin ? `'self' ${apiOrigin}` : `'self'`;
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
