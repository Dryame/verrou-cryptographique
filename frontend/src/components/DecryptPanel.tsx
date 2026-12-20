import {
  Archive,
  Check,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  Inbox,
  Maximize2,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  UploadCloud,
  X
} from 'lucide-react';
import type { IncomingRelayEnvelope } from '../crypto/relayClient';
import type { EncryptedEnvelopeMeta } from '../hooks/useVault';
import type { Contact, FichierPrevisualisable, PreviewKind } from '../types/workspace';
import { formatFileSize, sanitizeDownloadFilename } from '../utils/filePreview';
import { sanitizeProgressStage } from '../utils/uiMessages';

interface DecryptPanelProps {
  activeDisplayName: string;
  mySasCode: string;
  decryptInput: string;
  onChangeDecryptInput: (value: string) => void;
  isEncryptedFileDragging: boolean;
  onDragStateChange: (dragging: boolean) => void;
  onDropEncryptedFile: (file?: File) => void;
  onFileDialogInteraction: () => void;
  onEncryptedFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onPasteClipboard: () => void;
  onDecrypt: () => void;
  onResetDecrypted: () => void;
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
  incomingEnvelopes?: IncomingRelayEnvelope[];
  contacts?: Contact[];
  onOpenRelayEnvelope?: (item: IncomingRelayEnvelope) => void;
  onDismissRelayEnvelope?: (id: string) => void;
}

export function DecryptPanel({
  activeDisplayName,
  mySasCode: _mySasCode,
  decryptInput,
  onChangeDecryptInput,
  isEncryptedFileDragging,
  onDragStateChange,
  onDropEncryptedFile,
  onFileDialogInteraction,
  onEncryptedFileChange,
  onPasteClipboard,
  onDecrypt,
  onResetDecrypted,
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
  onOpenVault,
  incomingEnvelopes = [],
  contacts = [],
  onOpenRelayEnvelope,
  onDismissRelayEnvelope
}: DecryptPanelProps) {
  const resolveSenderLabel = (senderFingerprint: string): string => {
    const matched = contacts.find(
      c => c.empreinte.toLowerCase() === senderFingerprint.toLowerCase()
    );
    if (matched) return matched.name;
    return `Expéditeur ${senderFingerprint.slice(0, 8)}…`;
  };

  const formatReceivedTime = (iso: string): string => {
    try {
      return new Intl.DateTimeFormat('fr-FR', {
        hour: '2-digit',
        minute: '2-digit'
      }).format(new Date(iso));
    } catch {
      return '';
    }
  };

  return (
    <div className="ws-tab-grid ws-tab-grid--decrypt ws-tab-grid--single">
      {!decryptedText ? (
        <div className="fl-decrypt-transparent-shell">
          {incomingEnvelopes.length > 0 && (
            <section className="fl-relay-inbox" aria-label="Messages reçus automatiquement">
              <header className="fl-relay-inbox-head">
                <Inbox className="w-4 h-4" aria-hidden="true" />
                <strong>Reçus automatiquement ({incomingEnvelopes.length})</strong>
              </header>
              <ul className="fl-relay-inbox-list">
                {incomingEnvelopes.map(item => (
                  <li key={item.id} className="fl-relay-inbox-row">
                    <span className="fl-relay-inbox-icon" aria-hidden="true">
                      {item.kind === 'file' ? (
                        <FileText className="w-4 h-4" />
                      ) : (
                        <MessageSquare className="w-4 h-4" />
                      )}
                    </span>
                    <div className="fl-relay-inbox-meta">
                      <strong>{resolveSenderLabel(item.senderFingerprint)}</strong>
                      <span>
                        {item.kind === 'file'
                          ? `${item.fileName || 'Fichier chiffré'} · ${formatFileSize(item.sizeBytes)}`
                          : 'Message chiffré'}
                        {formatReceivedTime(item.createdAt) ? ` · ${formatReceivedTime(item.createdAt)}` : ''}
                      </span>
                    </div>
                    <div className="fl-relay-inbox-actions">
                      <button
                        type="button"
                        className="fl-relay-open-btn"
                        disabled={Boolean(cryptoProgress)}
                        onClick={() => onOpenRelayEnvelope?.(item)}
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Ouvrir</span>
                      </button>
                      <button
                        type="button"
                        className="fl-relay-dismiss-btn"
                        onClick={() => onDismissRelayEnvelope?.(item.id)}
                        aria-label="Retirer de la boîte de réception"
                        title="Retirer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="fl-decrypt-transparent-head">
            <label htmlFor="encrypted-message" className="fl-decrypt-transparent-label">
              Coller ou importer un message
            </label>
            <button
              type="button"
              onClick={onPasteClipboard}
              className="ws-inline-btn fl-chat-glass-control"
              title="Coller et ouvrir automatiquement"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Coller</span>
            </button>
          </div>

          <label
            className={`ws-dropzone-centered fl-decrypt-dropzone fl-chat-transparent-dropzone${isEncryptedFileDragging ? ' is-dragging' : ''}`}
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
              <UploadCloud className="w-6 h-6" />
            </span>
            <strong>Déposez un fichier reçu</strong>
            <span>ou touchez pour choisir</span>
            <input
              type="file"
              accept=".vlk,.txt,text/plain"
              className="fl-hidden-input"
              onClick={onFileDialogInteraction}
              onChange={onEncryptedFileChange}
            />
          </label>

          <div className="fl-decrypt-transparent-input-dock">
            <div className="fl-chat-input-bar">
              <MessageSquare className="w-4 h-4 fl-decrypt-bar-icon" aria-hidden="true" />
              <textarea
                id="encrypted-message"
                rows={1}
                value={decryptInput}
                onChange={event => onChangeDecryptInput(event.target.value)}
                placeholder="Ou collez ici un message ou lien reçu…"
                className="fl-chat-textarea"
                aria-label="Message ou lien reçu à ouvrir"
              />
              <button
                type="button"
                onClick={onDecrypt}
                disabled={Boolean(cryptoProgress)}
                className={`fl-chat-send-btn${decryptInput.trim() ? ' is-ready' : ''}`}
              >
                <Eye className="w-4 h-4" aria-hidden="true" />
                <span className="fl-chat-send-label">Ouvrir</span>
              </button>
            </div>
          </div>

          {cryptoProgress && (
            <div className="fl-stream-progress-card fl-chat-floating-card" role="status" aria-live="polite">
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
            <p className="ws-status-note fl-chat-floating-hint" role="status">{clipboardNote}</p>
          )}
        </div>
      ) : (
        <section className="ws-tab-card fl-decrypted-card fl-chat-translucent-card" aria-label="Contenu ouvert et vérifié">
          <header className="ws-tab-card-head">
            <div className="ws-tab-card-title">
              <h3>Contenu ouvert</h3>
              <p>
                {lastDecryptedMeta?.routeBoundInSignature
                  ? 'Émetteur et destinataire vérifiés'
                  : 'Émetteur vérifié'}
              </p>
            </div>
            <span className="ws-tab-pill is-ok">Vérifié</span>
          </header>

          <div className="fl-decrypted-reader">
            {lastDecryptedMeta && (
              <div className="fl-auth-route-card" aria-label="Expéditeur et destinataire">
                <div className="fl-auth-party">
                  <span className="fl-auth-role">De</span>
                  <strong className="fl-auth-party-name">
                    <span>{lastDecryptedMeta.contactName}</span>
                    <ShieldCheck className="w-3.5 h-3.5 fl-inline-verified-icon" aria-label="Expéditeur vérifié" />
                  </strong>
                </div>
                <ChevronRight className="w-4 h-4 fl-auth-arrow" aria-hidden="true" />
                <div className="fl-auth-party">
                  <span className="fl-auth-role">Pour</span>
                  <strong className="fl-auth-party-name">
                    <span>{lastDecryptedMeta.recipientName || activeDisplayName}</span>
                    <ShieldCheck className="w-3.5 h-3.5 fl-inline-verified-icon" aria-label="Destinataire vérifié" />
                  </strong>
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
                      <span>{formatFileSize(decryptedFile.sizeBytes)} · Fichier vérifié prêt au téléchargement</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {clipboardNote && (
              <p className="ws-status-note" role="status">{clipboardNote}</p>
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
                  <span>{isSavingVaultEntry ? 'Ajout…' : 'Ajouter au coffre'}</span>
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
              <button
                type="button"
                className="secondary-action-button"
                onClick={onResetDecrypted}
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Ouvrir un autre contenu</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
