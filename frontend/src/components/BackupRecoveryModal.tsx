import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CloudUpload,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X
} from 'lucide-react';
import type { BackupProgressInfo, IdentityRotationResult } from '../crypto/backupService';
import {
  storeNonSecretBackupProfileMeta,
  verifyThreeChallengeWords,
  type GeneratedRecoveryKit
} from '../crypto/recoveryKit';
import { sanitizeProgressStage } from '../utils/uiMessages';

interface RecoveryKitModalProps {
  isOpen: boolean;
  kit: GeneratedRecoveryKit | null;
  identityFingerprint: string;
  onConfirmed: () => void;
  onClose: () => void;
  onExportBackupWithMnemonic: (mnemonic: string) => Promise<void>;
  onUploadRemoteBackupWithMnemonic: (mnemonic: string) => Promise<void>;
  isBusy: boolean;
  progress: BackupProgressInfo | null;
}

export function RecoveryKitModal({
  isOpen,
  kit,
  identityFingerprint,
  onConfirmed,
  onClose,
  onExportBackupWithMnemonic,
  onUploadRemoteBackupWithMnemonic,
  isBusy,
  progress
}: RecoveryKitModalProps) {
  const [entered, setEntered] = useState<[string, string, string]>(['', '', '']);
  const [error, setError] = useState('');
  const [copiedWords, setCopiedWords] = useState(false);
  const [stepConfirmed, setStepConfirmed] = useState(false);

  if (!isOpen || !kit) return null;

  const handleClose = () => {
    setEntered(['', '', '']);
    setError('');
    setCopiedWords(false);
    setStepConfirmed(false);
    kit.wipe();
    onClose();
  };

  const handleCopyWords = async () => {
    try {
      await navigator.clipboard.writeText(kit.words.join(' '));
      setCopiedWords(true);
      window.setTimeout(() => setCopiedWords(false), 2000);
    } catch {
      setError('Impossible de copier les 24 mots dans le presse-papiers.');
    }
  };

  const handleVerifyChallenge = async () => {
    if (!verifyThreeChallengeWords(kit.words, kit.checkIndices, entered)) {
      setError(
        `Les mots saisis (#${kit.checkIndices[0]}, #${kit.checkIndices[1]}, #${kit.checkIndices[2]}) ne correspondent pas à la phrase affichée.`
      );
      return;
    }
    setError('');
    try {
      await storeNonSecretBackupProfileMeta(identityFingerprint, {
        backupId: kit.subkeys.backupId,
        bkSignPubHex: kit.subkeys.bkSignPubHex,
        kitConfirmedAt: new Date().toISOString(),
        lastBackupSeq: 0
      });
      setStepConfirmed(true);
      onConfirmed();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible d’enregistrer les métadonnées publiques du kit.'
      );
    }
  };

  return (
    <div className="recovery-overlay" role="presentation" onClick={handleClose}>
      <section
        className="recovery-dialog fl-backup-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kit-modal-title"
        onClick={event => event.stopPropagation()}
      >
        <header className="recovery-dialog-hero">
          <span className="recovery-hero-badge" aria-hidden="true">
            <KeyRound className="w-6 h-6" />
          </span>
          <div className="recovery-hero-copy">
            <span className="recovery-hero-kicker">Sauvegarde personnelle · 24 mots</span>
            <h2 id="kit-modal-title">Votre kit de récupération hors ligne</h2>
            <p>
              Notez ces 24 mots dans l’ordre exact. Ils ne sont jamais enregistrés sur cet appareil ni envoyés en ligne.
            </p>
          </div>
          <button
            type="button"
            className="fl-modal-close-icon"
            onClick={handleClose}
            aria-label="Fermer la fenêtre du kit"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="recovery-dialog-body">
          <div className="fl-kit-toolbar">
            <span className="fl-kit-meta">24 mots personnels · Conservation hors ligne</span>
            <button
              type="button"
              className="secondary-action-button"
              onClick={() => void handleCopyWords()}
            >
              {copiedWords ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{copiedWords ? 'Copiés' : 'Copier la phrase'}</span>
            </button>
          </div>

          <ol className="fl-mnemonic-grid" aria-label="Liste des 24 mots de récupération">
            {kit.words.map((word, index) => (
              <li key={`${index + 1}-${word}`} className="fl-mnemonic-cell">
                <span className="fl-mnemonic-idx">{String(index + 1).padStart(2, '0')}</span>
                <strong className="fl-mnemonic-word">{word}</strong>
              </li>
            ))}
          </ol>

          {!stepConfirmed ? (
            <div className="fl-challenge-box">
              <p className="fl-challenge-title">
                Vérification obligatoire avant validation : saisissez les mots demandés
              </p>
              <div className="fl-challenge-inputs">
                {kit.checkIndices.map((wordNumber, idx) => (
                  <label key={wordNumber} className="fl-challenge-field">
                    <span>Mot #{wordNumber}</span>
                    <input
                      type="text"
                      className="cyber-input"
                      autoComplete="off"
                      spellCheck={false}
                      value={entered[idx]}
                      onChange={event => {
                        const next: [string, string, string] = [...entered] as [string, string, string];
                        next[idx] = event.target.value;
                        setEntered(next);
                      }}
                      placeholder={`Mot ${wordNumber}`}
                    />
                  </label>
                ))}
              </div>
              {error && <p className="recovery-error" role="alert">{error}</p>}
              <button
                type="button"
                className="recovery-submit-btn"
                onClick={() => void handleVerifyChallenge()}
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Confirmer mes 24 mots</span>
              </button>
            </div>
          ) : (
            <div className="fl-kit-confirmed-box">
              <div className="fl-kit-confirmed-head">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                <div>
                  <strong>Kit confirmé et prêt</strong>
                  <p>Vous pouvez maintenant exporter une sauvegarde locale ou synchroniser votre sauvegarde en ligne.</p>
                </div>
              </div>

              {progress && (
                <div className="fl-stream-progress-card" role="status">
                  <div className="fl-stream-progress-head">
                    <span>{sanitizeProgressStage(progress.stage)} ({progress.percent} %)</span>
                  </div>
                  <progress className="fl-stream-progress-bar" value={progress.percent} max={100} />
                </div>
              )}

              <div className="fl-kit-export-actions">
                <button
                  type="button"
                  className="recovery-submit-btn"
                  disabled={isBusy}
                  onClick={() => void onExportBackupWithMnemonic(kit.mnemonic)}
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Télécharger la sauvegarde</span>
                </button>
                <button
                  type="button"
                  className="secondary-action-button"
                  disabled={isBusy}
                  onClick={() => void onUploadRemoteBackupWithMnemonic(kit.mnemonic)}
                >
                  <CloudUpload className="w-4 h-4" aria-hidden="true" />
                  <span>Sauvegarder en ligne</span>
                </button>
                <button
                  type="button"
                  className="secondary-action-button"
                  disabled={isBusy}
                  onClick={handleClose}
                >
                  <span>Terminer et effacer de l’écran</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

interface MnemonicPromptModalProps {
  isOpen: boolean;
  mode: 'export_file' | 'upload_remote' | null;
  isBusy: boolean;
  progress: BackupProgressInfo | null;
  error: string;
  onSubmit: (mnemonic: string) => Promise<void>;
  onClose: () => void;
}

export function MnemonicPromptModal({
  isOpen,
  mode,
  isBusy,
  progress,
  error,
  onSubmit,
  onClose
}: MnemonicPromptModalProps) {
  const [mnemonicInput, setMnemonicInput] = useState('');

  if (!isOpen || !mode) return null;

  const handleClose = () => {
    setMnemonicInput('');
    onClose();
  };

  return (
    <div className="recovery-overlay" role="presentation" onClick={handleClose}>
      <section
        className="recovery-dialog fl-backup-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mnemonic-prompt-title"
        onClick={event => event.stopPropagation()}
      >
        <header className="recovery-dialog-hero">
          <span className="recovery-hero-badge" aria-hidden="true">
            <Lock className="w-6 h-6" />
          </span>
          <div className="recovery-hero-copy">
            <span className="recovery-hero-kicker">Déverrouillage de sauvegarde</span>
            <h2 id="mnemonic-prompt-title">
              {mode === 'export_file'
                ? 'Exporter votre sauvegarde locale'
                : 'Synchroniser votre sauvegarde en ligne'}
            </h2>
            <p>
              Saisissez vos 24 mots pour préparer et protéger votre sauvegarde en toute confidentialité.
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
          <label htmlFor="backup-mnemonic-prompt" className="auth-input-label">
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            <span>Phrase de récupération (24 mots)</span>
          </label>
          <textarea
            id="backup-mnemonic-prompt"
            rows={4}
            className="cyber-textarea mono"
            autoComplete="off"
            spellCheck={false}
            value={mnemonicInput}
            onChange={event => setMnemonicInput(event.target.value)}
            placeholder="Saisissez les 24 mots séparés par des espaces…"
          />

          {progress && (
            <div className="fl-stream-progress-card" role="status">
              <div className="fl-stream-progress-head">
                <span>{sanitizeProgressStage(progress.stage)} ({progress.percent} %)</span>
              </div>
              <progress className="fl-stream-progress-bar" value={progress.percent} max={100} />
            </div>
          )}

          {error && <p className="recovery-error" role="alert">{error}</p>}

          <div className="fl-kit-export-actions">
            <button
              type="button"
              className="recovery-submit-btn"
              disabled={isBusy || !mnemonicInput.trim()}
              onClick={async () => {
                await onSubmit(mnemonicInput);
                setMnemonicInput('');
              }}
            >
              {mode === 'export_file' ? (
                <Download className="w-4 h-4" aria-hidden="true" />
              ) : (
                <CloudUpload className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {isBusy
                  ? 'Protection en cours…'
                  : mode === 'export_file'
                    ? 'Créer et télécharger'
                    : 'Protéger et envoyer'}
              </span>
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
        </div>
      </section>
    </div>
  );
}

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
    if (password.length < 12) {
      setLocalError('La phrase secrète doit contenir au moins 12 caractères.');
      return;
    }
    if (password !== passwordConfirm) {
      setLocalError('Les deux phrases secrètes ne correspondent pas.');
      return;
    }
    if (!confirmedRisk) {
      setLocalError('Confirmez que vous souhaitez révoquer l’ancienne identité.');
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
            <span className="recovery-hero-kicker">Plan d’urgence · Perte ou vol</span>
            <h2 id="rotation-modal-title">
              {result ? 'Accès renouvelé et protégé' : 'Renouvellement d’accès après perte ou vol'}
            </h2>
            <p>
              {result
                ? 'Votre nouvel accès est actif et toutes vos archives restent disponibles sans perte.'
                : 'Révoque définitivement votre ancien accès, crée de nouveaux secrets et préserve votre coffre local.'}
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
                  Votre ancien accès sera immédiatement révoqué. Vos contacts existants et vos archives locales sont conservés ; il suffira de leur transmettre l’avis de mise à jour ci-dessous.
                </p>
              </div>

              <label htmlFor="rotation-passphrase" className="auth-input-label">
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Phrase secrète de la nouvelle identité (12+ caractères)</span>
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
                  onChange={event => setPassword(event.target.value)}
                  autoComplete="new-password"
                  placeholder="Définissez votre phrase secrète"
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
                <span>Confirmer la phrase secrète</span>
              </label>
              <input
                id="rotation-passphrase-confirm"
                type={showPass ? 'text' : 'password'}
                className="cyber-input"
                value={passwordConfirm}
                onChange={event => setPasswordConfirm(event.target.value)}
                autoComplete="new-password"
                placeholder="Répétez la phrase secrète"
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
                      ? 'Ancien accès révoqué'
                      : 'Révocation locale prête (hors ligne)'}{' '}
                    · {result.migratedFilesCount} fichier(s) conservé(s) dans votre coffre.
                  </p>
                </div>
              </div>

              <div>
                <p className="fl-challenge-title">
                  Nouveau kit de récupération (24 mots) à conserver immédiatement :
                </p>
                <ol className="fl-mnemonic-grid">
                  {result.newKit.words.map((word, index) => (
                    <li key={`${index + 1}-${word}`} className="fl-mnemonic-cell">
                      <span className="fl-mnemonic-idx">{String(index + 1).padStart(2, '0')}</span>
                      <strong className="fl-mnemonic-word">{word}</strong>
                    </li>
                  ))}
                </ol>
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
                <span>Fermer et poursuivre avec ma nouvelle identité</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
