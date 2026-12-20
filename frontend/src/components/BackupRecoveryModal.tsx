import { useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X
} from 'lucide-react';
import type { IdentityRotationResult } from '../crypto/backupService';
import { evaluatePasswordPolicy, MAX_PASSWORD_LENGTH } from '../utils/passwordPolicy';

interface RotationModalProps {
  isOpen: boolean;
  isBusy: boolean;
  error: string;
  result: IdentityRotationResult | null;
  onExecuteRotation: (newPassword: string) => Promise<void>;
  onCopyText: (text: string) => void;
  onClose: () => void;
}

export function IdentityRotationModal({
  isOpen,
  isBusy,
  error,
  result,
  onExecuteRotation,
  onCopyText,
  onClose
}: RotationModalProps) {
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [confirmedRisk, setConfirmedRisk] = useState(false);
  const [localError, setLocalError] = useState('');

  if (!isOpen) return null;

  const handleClose = () => {
    setPassword('');
    setPasswordConfirm('');
    setConfirmedRisk(false);
    setLocalError('');
    if (result?.newKit) {
      result.newKit.wipe();
    }
    onClose();
  };

  const handleRun = async () => {
    const policy = evaluatePasswordPolicy(password);
    if (!policy.isValid) {
      setLocalError(policy.error ?? 'Mot de passe invalide.');
      return;
    }
    if (password !== passwordConfirm) {
      setLocalError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    if (!confirmedRisk) {
      setLocalError('Confirmez que vous souhaitez révoquer l’ancien accès.');
      return;
    }
    setLocalError('');
    await onExecuteRotation(password);
    setPassword('');
    setPasswordConfirm('');
  };

  return (
    <div className="recovery-overlay" role="presentation" onClick={handleClose}>
      <section
        className="recovery-dialog fl-backup-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rotation-modal-title"
        onClick={event => event.stopPropagation()}
      >
        <header className="recovery-dialog-hero">
          <span className="recovery-hero-badge" aria-hidden="true">
            <RefreshCw className="w-6 h-6" />
          </span>
          <div className="recovery-hero-copy">
            <span className="recovery-hero-kicker">Urgence · Perte ou vol</span>
            <h2 id="rotation-modal-title">
              {result ? 'Accès renouvelé et protégé' : 'Renouvellement d’accès après perte ou vol'}
            </h2>
            <p>
              {result
                ? 'Votre nouvel accès est actif et toutes vos archives restent disponibles sans perte.'
                : 'Désactive définitivement votre ancien accès, crée de nouvelles clés et préserve votre coffre local.'}
            </p>
          </div>
          <button
            type="button"
            className="fl-modal-close-icon"
            onClick={handleClose}
            aria-label="Fermer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="recovery-dialog-body">
          {!result ? (
            <>
              <div className="fl-rotation-warning">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                <p>
                  Votre ancien accès sera immédiatement désactivé. Vos contacts et votre coffre local sont conservés ; il suffira de transmettre l’avis de mise à jour ci-dessous.
                </p>
              </div>

              <label htmlFor="rotation-passphrase" className="auth-input-label">
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Nouveau mot de passe (max {MAX_PASSWORD_LENGTH} car., 1 maj, 1 chiffre, 1 spécial)</span>
              </label>
              <div className="auth-input-shell">
                <span className="auth-input-icon" aria-hidden="true">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  id="rotation-passphrase"
                  type={showPass ? 'text' : 'password'}
                  className="auth-input-control"
                  value={password}
                  maxLength={MAX_PASSWORD_LENGTH}
                  onChange={event => setPassword(event.target.value)}
                  autoComplete="new-password"
                  placeholder="Ex : Ab1@2026"
                />
                <button
                  type="button"
                  className="auth-input-eye"
                  onClick={() => setShowPass(prev => !prev)}
                  aria-label={showPass ? 'Masquer' : 'Afficher'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <label htmlFor="rotation-passphrase-confirm" className="auth-input-label">
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Confirmer le mot de passe</span>
              </label>
              <input
                id="rotation-passphrase-confirm"
                type={showPass ? 'text' : 'password'}
                className="cyber-input"
                value={passwordConfirm}
                maxLength={MAX_PASSWORD_LENGTH}
                onChange={event => setPasswordConfirm(event.target.value)}
                autoComplete="new-password"
                placeholder="Répétez le mot de passe"
              />

              <label className={`recovery-confirm-label${confirmedRisk ? ' is-checked' : ''}`}>
                <input
                  type="checkbox"
                  checked={confirmedRisk}
                  onChange={event => setConfirmedRisk(event.target.checked)}
                />
                <span>Je confirme la révocation définitive de mon ancien accès et le passage vers mon nouvel accès.</span>
              </label>

              {(localError || error) && (
                <p className="recovery-error" role="alert">{localError || error}</p>
              )}

              <div className="fl-kit-export-actions">
                <button
                  type="button"
                  className="recovery-submit-btn"
                  disabled={isBusy}
                  onClick={() => void handleRun()}
                >
                  <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                  <span>{isBusy ? 'Renouvellement en cours…' : 'Renouveler maintenant'}</span>
                </button>
                <button
                  type="button"
                  className="secondary-action-button"
                  disabled={isBusy}
                  onClick={handleClose}
                >
                  <span>Annuler</span>
                </button>
              </div>
            </>
          ) : (
            <div className="fl-rotation-result">
              <div className="fl-kit-confirmed-head">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                <div>
                  <strong>Renouvellement effectué avec succès</strong>
                  <p>
                    {result.revocationStatus === 'revoked'
                      ? 'Ancien accès désactivé'
                      : 'Révocation locale prête (hors ligne)'}{' '}
                    · {result.migratedFilesCount} fichier(s) conservé(s) dans votre coffre.
                  </p>
                </div>
              </div>

              <div>
                <div className="fl-kit-toolbar">
                  <span className="fl-kit-meta">Avis de mise à jour à transmettre</span>
                  <button
                    type="button"
                    className="secondary-action-button"
                    onClick={() => onCopyText(result.rotationNoticeText)}
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copier l’avis</span>
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={5}
                  className="cyber-textarea mono"
                  value={result.rotationNoticeText}
                />
              </div>

              <button type="button" className="recovery-submit-btn" onClick={handleClose}>
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Fermer et continuer</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
