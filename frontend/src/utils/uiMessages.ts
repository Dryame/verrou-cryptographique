const SENSITIVE_TERM_PATTERN =
  /VLK3|VLK2|VLK-RECOVERY|VLK|VERROU|AEAD|Padm[eé]|HKDF|BLAKE2b|Argon2|Ed25519|X25519|BIP-?39|256\s*bits|H-7|B-5|B-7|\bSAS\b|hors[- ]bande|cryptograph|z[eé]ro connaissance|cl[eé]s?\s+priv[eé]e?s?|cl[eé]s?\s+publique?s?|empreinte|registre|ancrage|d[eé]riv|2\s*passes|blocs?|rotation|signature\s+num[eé]rique|msgId|ciphertext|checksum|chunk|#invite=/i;

export function sanitizeUiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const msg = error.message.trim();
  if (!msg) return fallback;
  if (SENSITIVE_TERM_PATTERN.test(msg)) {
    if (/r[eé]voqu/i.test(msg)) {
      return 'Cet accès a été révoqué et ne peut plus être utilisé.';
    }
    if (/mot de passe|phrase secr[eè]te/i.test(msg)) {
      return 'Phrase secrète incorrecte ou accès refusé.';
    }
    if (/rejeu/i.test(msg)) {
      return 'Ce contenu a déjà été ouvert précédemment.';
    }
    if (/expir/i.test(msg)) {
      return 'Ce contenu a expiré ou n’est plus valide.';
    }
    if (/corrompu|alt[eé]r|invalide|authenti|signature/i.test(msg)) {
      return 'Impossible de vérifier l’authenticité de ce contenu.';
    }
    if (/annul/i.test(msg)) {
      return 'Opération annulée.';
    }
    return fallback;
  }
  return msg;
}

export function sanitizeProgressStage(stage: string, fallback = 'Traitement en cours…'): string {
  const clean = stage.trim();
  if (!clean) return fallback;
  if (SENSITIVE_TERM_PATTERN.test(clean)) {
    if (/final|scell|archiv|termin/i.test(clean)) return 'Finalisation en cours…';
    if (/v[eé]rif|auth|contr[oô]l/i.test(clean)) return 'Vérification en cours…';
    if (/lecture|d[eé]chiffr|ouvert/i.test(clean)) return 'Ouverture sécurisée…';
    if (/chiffr|protec|envoi/i.test(clean)) return 'Protection en cours…';
    return fallback;
  }
  return clean;
}
