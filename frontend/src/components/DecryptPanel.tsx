import { useEffect, useRef } from 'react';
import {
  Archive,
  Check,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  KeyRound,
  Maximize2,
  UploadCloud
} from 'lucide-react';
import type { EncryptedEnvelopeMeta } from '../hooks/useVault';
import type { FichierPrevisualisable, PreviewKind } from '../types/workspace';
import { formatFileSize, sanitizeDownloadFilename } from '../utils/filePreview';
import { sanitizeProgressStage } from '../utils/uiMessages';
import { DecryptPadlockArtwork } from './SecurityArtworks';

interface DecryptPanelProps {
  activeDisplayName: string;
  mySasCode: string;
  decryptInput: string;
  onChangeDecryptInput: (value: string) => void;
  showManualDecryptInput: boolean;
  onToggleManualInput: () => void;
  isEncryptedFileDragging: boolean;
  onDragStateChange: (dragging: boolean) => void;
  onDropEncryptedFile: (file?: File) => void;
  onFileDialogInteraction: () => void;
  onEncryptedFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onPasteClipboard: () => void;
  onDecrypt: () => void;
  decryptedText: string | null;
  lastDecryptedMeta: EncryptedEnvelopeMeta | null;
  decryptedFile: FichierPrevisualisable | null;
  previewKind: PreviewKind | null;
  openPreviewAutomatically: boolean;
  onOpenPreviewModal: () => void;
  canArchiveDecryptedEntry: boolean;
  decryptedArchived: boolean;
  isSavingVaultEntry: boolean;
  onSaveToVault: () => void;
  cryptoProgress: { percent: number; stage: string } | null;
  onCancelProgress: () => void;
  clipboardNote: string;
  copied?: boolean;
  onCopyText?: (text: string) => void;
  onOpenVault?: () => void;
}

export function DecryptPanel({
  activeDisplayName,
  mySasCode,
  decryptInput,
  onChangeDecryptInput,
  showManualDecryptInput,
  onToggleManualInput,
  isEncryptedFileDragging,
  onDragStateChange,
  onDropEncryptedFile,
  onFileDialogInteraction,
  onEncryptedFileChange,
  onPasteClipboard,
  onDecrypt,
  decryptedText,
  lastDecryptedMeta,
  decryptedFile,
  previewKind,
  openPreviewAutomatically,
  onOpenPreviewModal,
  canArchiveDecryptedEntry,
  decryptedArchived,
  isSavingVaultEntry,
  onSaveToVault,
  cryptoProgress,
  onCancelProgress,
  clipboardNote,
  copied = false,
  onCopyText,
  onOpenVault
}: DecryptPanelProps) {
  const showManualArea = showManualDecryptInput || Boolean(decryptInput.trim());
  const readerCardRef = useRef<HTMLElement | null>(null);
  const prevHasDecryptedRef = useRef(Boolean(decryptedText));

  useEffect(() => {
    const hasDecrypted = Boolean(decryptedText);
    if (!prevHasDecryptedRef.current && hasDecrypted && typeof window !== 'undefined' && window.innerWidth <= 1120) {
      window.requestAnimationFrame(() => {
        readerCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
    prevHasDecryptedRef.current = hasDecrypted;
  }, [decryptedText]);

  return (
    <div className="ws-tab-grid ws-tab-grid--decrypt">
      <div className="ws-tab-card">
        <div className="ws-form-flow is-last">
          <div className="ws-section-header">
            <span className="ws-step-badge">1</span>
            <label htmlFor="encrypted-message">Fichier ou lien reçu</label>
            <button
              type="button"
              onClick={onPasteClipboard}
              className="ws-inline-btn"
              title="Coller et déchiffrer automatiquement"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Coller</span>
            </button>
          </div>

          <label
            className={`ws-dropzone-centered fl-decrypt-dropzone${isEncryptedFileDragging ? ' is-dragging' : ''}`}
            onDragOver={event => {
              event.preventDefault();
              onDragStateChange(true);
            }}
            onDragLeave={event => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                onDragStateChange(false);
              }
            }}
            onDrop={event => {
              event.preventDefault();
              onDragStateChange(false);
              onDropEncryptedFile(event.dataTransfer.files[0]);
            }}
          >
            <span className="fl-dropzone-circle-icon" aria-hidden="true">
              <UploadCloud className="w-7 h-7" />
            </span>
            <strong>Déposez un fichier protégé</strong>
            <span>ou cliquez pour parcourir</span>
            <div className="fl-format-list" aria-hidden="true">
              <span>PDF</span>
              <span>DOC</span>
              <span>DOCX</span>
              <span>TXT</span>
              <span>JPG</span>
              <span>PNG</span>
            </div>
            <input
              type="file"
              accept=".vlk,.txt,text/plain"
              className="fl-hidden-input"
              onClick={onFileDialogInteraction}
              onChange={onEncryptedFileChange}
            />
          </label>

          <button
            type="button"
            className="fl-decrypt-manual-toggle"
            aria-expanded={showManualArea}
            onClick={onToggleManualInput}
          >
            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showManualArea ? 'Masquer la saisie' : 'Saisir manuellement'}</span>
          </button>

          {showManualArea && (
            <>
              <div className="ws-message-box is-compact">
                <span className="ws-message-box-icon" aria-hidden="true">
                  <KeyRound className="w-4 h-4" />
                </span>
                <textarea
                  id="encrypted-message"
                  rows={2}
                  value={decryptInput}
                  onChange={event => onChangeDecryptInput(event.target.value)}
                  placeholder="Collez le bloc chiffré ou le lien reçu"
                  className="ws-message-textarea mono is-compact"
                  aria-label="Message chiffré à déchiffrer"
                />
              </div>

              <button
                type="button"
                onClick={onDecrypt}
                className={`fl-decrypt-mint-btn${decryptInput.trim() ? ' is-ready' : ''}`}
              >
                <Eye className="w-4 h-4" aria-hidden="true" />
                <span>Déchiffrer</span>
              </button>
            </>
          )}

          {cryptoProgress && (
            <div className="fl-stream-progress-card" role="status" aria-live="polite">
              <div className="fl-stream-progress-head">
                <span>{sanitizeProgressStage(cryptoProgress.stage)} ({cryptoProgress.percent} %)</span>
                <button type="button" className="fl-stream-cancel-btn" onClick={onCancelProgress}>
                  Annuler
                </button>
              </div>
              <progress className="fl-stream-progress-bar" value={cryptoProgress.percent} max={100} />
            </div>
          )}

          {clipboardNote && (
            <p className="ws-status-note" role="status">{clipboardNote}</p>
          )}
        </div>
      </div>

      {!decryptedText ? (
        <aside className="ws-tab-card fl-decrypt-showcase" aria-label="Accès sécurisé">
          <header className="ws-tab-card-head">
            <div className="ws-tab-card-title">
              <h3>Lecture vérifiée</h3>
              <p>Contrôle d’intégrité et déchiffrement local</p>
            </div>
          </header>
          <div className="fl-decrypt-showcase-visual">
            <DecryptPadlockArtwork className="fl-decrypt-showcase-svg" />
          </div>
        </aside>
      ) : (
        <aside ref={readerCardRef} className="ws-tab-card fl-decrypted-card" aria-label="Contenu déchiffré et vérifié">
          <header className="ws-tab-card-head">
            <div className="ws-tab-card-title">
              <h3>Contenu déchiffré</h3>
              <p>
                {lastDecryptedMeta?.routeBoundInSignature
                  ? 'Émetteur & récepteur vérifiés'
                  : 'Émetteur vérifié'}
              </p>
            </div>
            <span className="ws-tab-pill is-ok">Authentifié</span>
          </header>

          <div className="fl-decrypted-reader">
            {lastDecryptedMeta && (
              <div className="fl-auth-route-card" aria-label="Correspondants authentifiés">
                <div className="fl-auth-party">
                  <span className="fl-auth-role">Émetteur vérifié</span>
                  <strong>{lastDecryptedMeta.contactName}</strong>
                  <small className="fl-auth-meta-mono">
                    Code {lastDecryptedMeta.contactSas || '—'}
                  </small>
                </div>
                <ChevronRight className="w-4 h-4 fl-auth-arrow" aria-hidden="true" />
                <div className="fl-auth-party">
                  <span className="fl-auth-role">Récepteur vérifié</span>
                  <strong>{lastDecryptedMeta.recipientName || activeDisplayName}</strong>
                  <small className="fl-auth-meta-mono">
                    Code {lastDecryptedMeta.recipientSas || mySasCode || '—'}
                  </small>
                </div>
              </div>
            )}

            <p className="authenticated-result-text">{decryptedText}</p>

            {decryptedFile && previewKind && openPreviewAutomatically && (
              <div className="fl-inline-doc-preview">
                {previewKind === 'image' && (
                  <button
                    type="button"
                    className="ws-studio-image-btn is-compact"
                    onClick={onOpenPreviewModal}
                    title="Agrandir en plein écran"
                  >
                    <img src={decryptedFile.url} alt={decryptedFile.name} />
                  </button>
                )}

                {previewKind === 'text' && decryptedFile.textContent && (
                  <pre className="ws-preview-sheet-text">{decryptedFile.textContent.slice(0, 8000)}</pre>
                )}

                {(previewKind === 'document' || previewKind === 'pdf') && (
                  <div className="ws-decrypted-doc-card is-compact-banner">
                    <span className="ws-decrypted-doc-icon" aria-hidden="true">
                      <FileText className="w-5 h-5" />
                    </span>
                    <div className="ws-decrypted-doc-meta">
                      <strong>{decryptedFile.name}</strong>
                      <span>{formatFileSize(decryptedFile.sizeBytes)} · Fichier vérifié prêt au téléchargement sécurisé</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="decrypted-file-actions">
              {decryptedText && onCopyText && (
                <button
                  type="button"
                  className="secondary-action-button"
                  onClick={() => onCopyText(decryptedText)}
                >
                  {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                  <span>{copied ? 'Copié' : 'Copier'}</span>
                </button>
              )}
              {decryptedFile && (previewKind === 'image' || previewKind === 'text') && (
                <button type="button" className="secondary-action-button" onClick={onOpenPreviewModal}>
                  <Maximize2 className="w-4 h-4" aria-hidden="true" />
                  <span>Agrandir</span>
                </button>
              )}
              {decryptedFile && (
                <a
                  className="secondary-action-button"
                  href={decryptedFile.url}
                  download={sanitizeDownloadFilename(decryptedFile.name)}
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Télécharger</span>
                </a>
              )}
              {canArchiveDecryptedEntry && !decryptedArchived && (
                <button
                  type="button"
                  className="secondary-action-button"
                  onClick={onSaveToVault}
                  disabled={isSavingVaultEntry}
                >
                  <Archive className="w-4 h-4" aria-hidden="true" />
                  <span>{isSavingVaultEntry ? 'Archivage…' : 'Archiver'}</span>
                </button>
              )}
              {decryptedArchived && onOpenVault && (
                <button
                  type="button"
                  className="secondary-action-button"
                  onClick={onOpenVault}
                >
                  <Archive className="w-4 h-4" aria-hidden="true" />
                  <span>Coffre</span>
                </button>
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
