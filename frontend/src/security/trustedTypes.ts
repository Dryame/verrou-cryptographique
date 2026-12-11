export interface TrustedTypesStatus {
  supported: boolean;
  enforcedPolicyNames: string[];
}

const DANGEROUS_HTML_RE = /<\s*(script|iframe|object|embed|base|meta|link|style)\b|\son[a-z]+\s*=|javascript:/i;

function sanitizeFallbackHtml(input: string): string {
  if (!input) return '';
  if (DANGEROUS_HTML_RE.test(input)) {
    throw new TypeError('Contenu HTML dangereux bloqué par la politique Trusted Types.');
  }
  return input;
}

function validateScriptUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new TypeError('URL de script vide bloquée par Trusted Types.');
  }
  if (typeof window === 'undefined') {
    return trimmed;
  }
  const resolved = new URL(trimmed, window.location.origin);
  if (resolved.origin !== window.location.origin && resolved.protocol !== 'blob:') {
    throw new TypeError(`Origine de script non autorisée bloquée : ${resolved.origin}`);
  }
  return resolved.href;
}

let initialized = false;

export function initTrustedTypes(): TrustedTypesStatus {
  if (typeof window === 'undefined') {
    return { supported: false, enforcedPolicyNames: [] };
  }

  const tt = (
    window as Window & {
      trustedTypes?: {
        createPolicy: (
          name: string,
          rules: {
            createHTML?: (input: string) => string;
            createScript?: (input: string) => string;
            createScriptURL?: (input: string) => string;
          }
        ) => unknown;
        defaultPolicy?: unknown;
      };
    }
  ).trustedTypes;

  if (!tt || typeof tt.createPolicy !== 'function') {
    return { supported: false, enforcedPolicyNames: [] };
  }

  if (initialized) {
    return { supported: true, enforcedPolicyNames: ['fasolock', 'default'] };
  }
  initialized = true;

  const created: string[] = [];

  try {
    tt.createPolicy('fasolock', {
      createHTML: (input: string) => sanitizeFallbackHtml(input),
      createScriptURL: (input: string) => validateScriptUrl(input),
      createScript: () => {
        throw new TypeError('Exécution de script inline dynamique interdite.');
      }
    });
    created.push('fasolock');
  } catch {
    // Policy already registered in current realm
  }

  if (!tt.defaultPolicy) {
    try {
      tt.createPolicy('default', {
        createHTML: (input: string) => sanitizeFallbackHtml(input),
        createScriptURL: (input: string) => validateScriptUrl(input),
        createScript: () => {
          throw new TypeError('Exécution de script non typé interdite.');
        }
      });
      created.push('default');
    } catch {
      // Default policy already registered
    }
  }

  return { supported: true, enforcedPolicyNames: created };
}
