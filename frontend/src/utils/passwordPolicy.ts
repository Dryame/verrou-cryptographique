export const MAX_PASSWORD_LENGTH = 8;

export interface PasswordPolicyStatus {
  maxLengthOk: boolean;
  hasUppercase: boolean;
  hasDigit: boolean;
  hasSpecial: boolean;
  isValid: boolean;
  error: string | null;
}

export function evaluatePasswordPolicy(rawPassword: string): PasswordPolicyStatus {
  const normalized = rawPassword.normalize('NFC');
  const maxLengthOk = normalized.length > 0 && normalized.length <= MAX_PASSWORD_LENGTH;
  const hasUppercase = /[A-Z]/.test(normalized);
  const hasDigit = /\d/.test(normalized);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(normalized);

  let error: string | null = null;
  if (!normalized.length) {
    error = 'Veuillez renseigner un mot de passe.';
  } else if (normalized.length > MAX_PASSWORD_LENGTH) {
    error = `Le mot de passe ne doit pas dépasser ${MAX_PASSWORD_LENGTH} caractères.`;
  } else if (!hasUppercase) {
    error = 'Le mot de passe doit contenir au moins une lettre majuscule.';
  } else if (!hasDigit) {
    error = 'Le mot de passe doit contenir au moins un chiffre.';
  } else if (!hasSpecial) {
    error = 'Le mot de passe doit contenir au moins un caractère spécial.';
  }

  return {
    maxLengthOk,
    hasUppercase,
    hasDigit,
    hasSpecial,
    isValid: error === null,
    error
  };
}

export function assertPasswordPolicy(rawPassword: string): void {
  const status = evaluatePasswordPolicy(rawPassword);
  if (!status.isValid) {
    throw new Error(status.error ?? 'Mot de passe invalide.');
  }
}
