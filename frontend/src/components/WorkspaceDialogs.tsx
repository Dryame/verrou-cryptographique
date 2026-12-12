import { useEffect } from 'react';
import { Check, ChevronRight, Copy, Download, FileText, KeyRound, ShieldCheck, X } from 'lucide-react';
import type { FichierPrevisualisable, PreviewKind } from '../types/workspace';
import { formatFileSize, sanitizeDownloadFilename } from '../utils/filePreview';

interface RecoveryCodeDialogProps {
  recoveryCode: string;
  copied: boolean;
  hasConfirmed: boolean;
  error: string;
  onCopy: (code: string) => void;
  onToggleConfirmed: (checked: boolean) => void;
  onConfirm: () => void;
}

export function RecoveryCodeDialog({
  recoveryCode,
  copied,
  hasConfirmed,
  error,
  onCopy,
  onToggleConfirmed,
  onConfirm
}: RecoveryCodeDialogProps) {
  if (!recoveryCode) return null;

  return (
    <div className="recovery-overlay">
      <section className="recovery-dialog" role="dialog" aria-modal="true" aria-labelledby="recovery-dialog-title">
        <header className="recovery-dialog-hero">
          <span className="recovery-hero-badge" aria-hidden="true">
            <KeyRound className="w-6 h-6" />
          </span>
          <div className="recovery-hero-copy">
            <span className="recovery-hero-kicker">Sécurité hors ligne</span>
            <h2 id="recovery-dialog-title">Conservez votre code de révocation</h2>
            <p>
              Ce code vous permet de révoquer cet accès en cas de perte, depuis les Paramètres d’un nouvel appareil.
            </p>
          </div>
        </header>

        <div className="recovery-dialog-body">
          <div className="recovery-code-box">
            <div className="recovery-code-head">
              <span className="recovery-code-label">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Code personnel de révocation</span>
              </span>
              <button
                type="button"
                className={`recovery-copy-btn${copied ? ' is-copied' : ''}`}
                onClick={() => onCopy(recoveryCode)}
              >
                {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{copied ? 'Copié !' : 'Copier'}</span>
              </button>
            </div>
            <code className="recovery-code-value">{recoveryCode}</code>
          </div>

          <div className="recovery-offline-banner">
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            <p>Notez ce code hors ligne ou conservez-le en lieu sûr. Il n’est jamais transmis ni exposé en ligne.</p>
          </div>

          <label className={`recovery-confirm-label${hasConfirmed ? ' is-checked' : ''}`}>
            <input
              type="checkbox"
              checked={hasConfirmed}
              onChange={event => onToggleConfirmed(event.target.checked)}
            />
            <span>J’ai enregistré ce code hors ligne et je comprends qu’il sert uniquement en cas de révocation.</span>
          </label>

          {error && <p className="recovery-error" role="alert">{error}</p>}

          <button
            type="button"
            className="recovery-submit-btn"
            disabled={!hasConfirmed}
            onClick={onConfirm}
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Continuer vers mon espace</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}

interface DecryptedPreviewModalProps {
  isOpen: boolean;
  file: FichierPrevisualisable | null;
  previewKind: PreviewKind | null;
  onClose: () => void;
}

export function DecryptedPreviewModal({
  isOpen,
  file,
  previewKind,
  onClose
}: DecryptedPreviewModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !file || !previewKind) return null;

  return (
    <div className="file-preview-backdrop" onClick={onClose}>
      <section
        className="file-preview-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="file-preview-title"
        onClick={event => event.stopPropagation()}
      >
        <header className="file-preview-header">
          <div>
            <h2 id="file-preview-title">Aperçu plein écran</h2>
            <p>{file.name} · {formatFileSize(file.sizeBytes)}</p>
          </div>
          <button
            type="button"
            className="file-preview-close"
            aria-label="Fermer l’aperçu"
            onClick={onClose}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        <div className={`file-preview-content ${previewKind}-preview`}>
          {previewKind === 'image' && <img src={file.url} alt={file.name} />}
          {previewKind === 'text' && (
            <pre className="ws-decrypted-doc-pre is-modal">{file.textContent ?? ''}</pre>
          )}
          {(previewKind === 'document' || previewKind === 'pdf') && (
            <div className="ws-preview-fallback">
              <FileText className="w-12 h-12" aria-hidden="true" />
              <strong>{file.name}</strong>
              <p>
                Ce fichier a été authentifié et déchiffré ({formatFileSize(file.sizeBytes)}). Par mesure de sécurité, téléchargez-le pour l’ouvrir avec votre application dédiée.
              </p>
            </div>
          )}
        </div>

        <div className="file-preview-actions">
          <a
            className="secondary-action-button"
            href={file.url}
            download={sanitizeDownloadFilename(file.name)}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Télécharger le fichier</span>
          </a>
          <button type="button" className="secondary-action-button" onClick={onClose}>
            Fermer
          </button>
        </div>
      </section>
    </div>
  );
}
