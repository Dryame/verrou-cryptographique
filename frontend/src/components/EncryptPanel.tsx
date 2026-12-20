import {
  AlertTriangle,
  ChevronDown,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Paperclip,
  Send,
  ShieldCheck,
  UploadCloud,
  User,
  Users,
  X
} from 'lucide-react';
import { SELF_RECIPIENT_ID } from '../hooks/useEncryptFlow';
import type { Contact, PreviewKind } from '../types/workspace';
import { formatFileSize } from '../utils/filePreview';
import { sanitizeProgressStage } from '../utils/uiMessages';
import { EncryptionPreviewStudio } from './EncryptionPreviewStudio';

interface EncryptPanelProps {
  activeDisplayName: string;
  unblockedContacts: Contact[];
  selectedRecipient: string;
  selectedRecipientContact?: Contact | null;
  onSelectRecipient: (id: string) => void;
  encryptMode: 'message' | 'file';
  onChangeMode: (mode: 'message' | 'file') => void;
  message: string;
  onChangeMessage: (value: string) => void;
  attachedFile: File | null;
  attachedPreviewUrl: string | null;
  attachedPreviewKind: PreviewKind | null;
  attachedTextContent: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileDialogInteraction: () => void;
  onFileInputChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onClearAttachedFile: () => void;
  cipherOutput: string;
  encryptCount: number;
  lastEncryptedContactName?: string;
  encryptedAttachment: { url: string; name: string } | null;
  isEncryptedFileEnvelope: boolean;
  canNativeShareFile: boolean;
  onNativeShareFile: () => Promise<void>;
  showCiphertext: boolean;
  onToggleCiphertext: () => void;
  onClearCipherResult: () => void;
  onPerformEncrypt: () => Promise<unknown>;
  cryptoProgress: { percent: number; stage: string } | null;
  onCancelProgress: () => void;
  clipboardNote: string;
  copied: boolean;
  onCopy: (text: string) => void;
  onShareWhatsApp: (text: string) => void;
  onShareGmail: (text: string, subject: string) => void;
  cipherArchived: boolean;
  isSavingVaultEntry: boolean;
  onSaveEncryptedToVault: () => void;
  autoArchiveOnEncrypt: boolean;
  onConfirmContactVerified: (contactId: string) => Promise<void>;
  onOpenContacts: () => void;
  relayDeliveryNote?: string;
}

export function EncryptPanel({
  activeDisplayName,
  unblockedContacts,
  selectedRecipient,
  selectedRecipientContact,
  onSelectRecipient,
  encryptMode,
  onChangeMode,
  message,
  onChangeMessage,
  attachedFile,
  attachedPreviewUrl,
  attachedPreviewKind,
  attachedTextContent,
  fileInputRef,
  onFileDialogInteraction,
  onFileInputChange,
  onClearAttachedFile,
  cipherOutput,
  encryptCount,
  lastEncryptedContactName,
  encryptedAttachment,
  isEncryptedFileEnvelope,
  canNativeShareFile,
  onNativeShareFile,
  showCiphertext,
  onToggleCiphertext,
  onClearCipherResult,
  onPerformEncrypt,
  cryptoProgress,
  onCancelProgress,
  clipboardNote,
  copied,
  onCopy,
  onShareWhatsApp,
  onShareGmail,
  cipherArchived,
  isSavingVaultEntry,
  onSaveEncryptedToVault,
  autoArchiveOnEncrypt,
  onConfirmContactVerified,
  onOpenContacts,
  relayDeliveryNote = ''
}: EncryptPanelProps) {
  const isSelfRecipient = selectedRecipient === SELF_RECIPIENT_ID;
  const isRecipientVerified = Boolean(selectedRecipientContact?.verifiedOutOfBand);
  const needsOutOfBandVerify = Boolean(selectedRecipientContact && !isRecipientVerified);

  const previewRecipientName = lastEncryptedContactName
    ? lastEncryptedContactName
    : isSelfRecipient
      ? `Moi-même (${activeDisplayName})`
      : selectedRecipientContact?.name;

  return (
    <div className="ws-tab-grid ws-tab-grid--encrypt ws-tab-grid--single fl-chat-grid">
      {cipherOutput ? (
        <div className="fl-encrypt-result-wrap">
          {relayDeliveryNote && (
            <p className="fl-relay-delivery-note" role="status" aria-live="polite">
              {relayDeliveryNote}
            </p>
          )}
          <EncryptionPreviewStudio
            senderName={activeDisplayName}
            recipientName={previewRecipientName}
            selectedMode={encryptMode}
            cipherOutput={cipherOutput}
            encryptCount={encryptCount}
            encryptedAttachment={encryptedAttachment}
            isFileEnvelope={isEncryptedFileEnvelope}
            canNativeShareFile={canNativeShareFile}
            onNativeShareFile={() => void onNativeShareFile()}
            showCiphertext={showCiphertext}
            onToggleCiphertext={onToggleCiphertext}
            onNewEncrypt={onClearCipherResult}
            copied={copied}
            onCopy={onCopy}
            onShareWhatsApp={onShareWhatsApp}
            onShareGmail={onShareGmail}
            cipherArchived={cipherArchived}
            isSavingVaultEntry={isSavingVaultEntry}
            onSaveEncryptedToVault={onSaveEncryptedToVault}
            autoArchiveOnEncrypt={autoArchiveOnEncrypt}
          />
        </div>
      ) : (
        <div className="fl-chat-shell">
          <div className="fl-chat-header-bar">
            <label htmlFor="encrypt-recipient-select" className="fl-composer-to-label">
              À :
            </label>
            <div className="fl-recipient-bar">
              <div className="fl-recipient-select-box fl-chat-glass-control">
                <User className="w-4 h-4 fl-recipient-icon" aria-hidden="true" />
                <select
                  id="encrypt-recipient-select"
                  value={selectedRecipient || SELF_RECIPIENT_ID}
                  onChange={event => {
                    onSelectRecipient(event.target.value);
                    onClearCipherResult();
                  }}
                  className="fl-recipient-native-select"
                >
                  <option value={SELF_RECIPIENT_ID}>
                    Moi-même ({activeDisplayName})
                  </option>
                  {unblockedContacts.map(contact => (
                    <option key={contact.id} value={contact.id}>
                      {contact.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 fl-recipient-chevron" aria-hidden="true" />
              </div>

              <button
                type="button"
                className="fl-mes-contacts-btn fl-chat-glass-control"
                onClick={onOpenContacts}
              >
                <Users className="w-4 h-4" aria-hidden="true" />
                <span>Contacts</span>
              </button>
            </div>
          </div>

          <div className="fl-chat-stage">
            {unblockedContacts.length === 0 && (
              <p className="fl-chat-floating-hint">
                Aucun contact pour l’instant.{' '}
                <button type="button" className="fl-inline-text-action" onClick={onOpenContacts}>
                  Ajouter un contact
                </button>
              </p>
            )}

            {needsOutOfBandVerify && selectedRecipientContact && (
              <div className="fl-oob-warning-box fl-chat-floating-card" role="alert">
                <div className="fl-oob-warning-head">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  <span>Confirmez {selectedRecipientContact.name} avant le premier envoi</span>
                </div>
                <p>
                  Code de vérification : <code className="fl-oob-sas-inline">{selectedRecipientContact.sasCode}</code>
                </p>
                <div className="fl-oob-actions">
                  <button
                    type="button"
                    className="secondary-action-button"
                    onClick={() => void onConfirmContactVerified(selectedRecipientContact.id)}
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Confirmer ce contact</span>
                  </button>
                </div>
              </div>
            )}

            {encryptMode === 'file' && (
              <div className="fl-chat-file-stage">
                <label className={`ws-dropzone-centered fl-chat-transparent-dropzone${attachedFile ? ' has-file' : ''}`}>
                  <span className="ws-dropzone-centered-icon" aria-hidden="true">
                    <UploadCloud className="w-6 h-6" />
                  </span>
                  <strong>Déposez un fichier ici</strong>
                  <span>ou touchez pour choisir</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.csv,.json,.jpg,.jpeg,.png,.webp,.gif"
                    className="fl-hidden-input"
                    onClick={onFileDialogInteraction}
                    onChange={onFileInputChange}
                  />
                </label>

                {attachedFile && (
                  <div className="fl-chat-attached-wrap">
                    <div className="fl-attached-file-pill fl-chat-glass-card">
                      <span className="fl-attached-file-badge" aria-hidden="true">
                        {attachedPreviewKind === 'image' ? (
                          <ImageIcon className="w-4 h-4" />
                        ) : (
                          <FileText className="w-4 h-4" />
                        )}
                      </span>
                      <div className="fl-attached-file-meta">
                        <strong>{attachedFile.name}</strong>
                        <span>{formatFileSize(attachedFile.size)}</span>
                      </div>
                      <button
                        type="button"
                        className="fl-attached-file-remove"
                        onClick={() => {
                          onClearAttachedFile();
                          onClearCipherResult();
                        }}
                        aria-label="Retirer le fichier joint"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {attachedPreviewKind === 'image' && attachedPreviewUrl && (
                      <div className="ws-preview-sheet-image fl-inline-draft-preview fl-chat-image-preview">
                        <img src={attachedPreviewUrl} alt={attachedFile.name} />
                      </div>
                    )}
                    {attachedPreviewKind === 'text' && attachedTextContent && (
                      <pre className="ws-preview-sheet-text fl-chat-glass-card">{attachedTextContent.slice(0, 900)}</pre>
                    )}
                  </div>
                )}
              </div>
            )}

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

          <footer className="fl-chat-composer-dock">
            <div className="fl-chat-mode-rail" role="group" aria-label="Type d’envoi">
              <button
                type="button"
                onClick={() => {
                  onChangeMode('message');
                  onClearAttachedFile();
                  onClearCipherResult();
                }}
                className={`fl-chat-mode-chip${encryptMode === 'message' ? ' is-active' : ''}`}
                aria-pressed={encryptMode === 'message'}
                title="Mode message"
              >
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
                <span>Message</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeMode('file');
                  onClearCipherResult();
                }}
                className={`fl-chat-mode-chip${encryptMode === 'file' ? ' is-active' : ''}`}
                aria-pressed={encryptMode === 'file'}
                title="Joindre un fichier"
              >
                <Paperclip className="w-4 h-4" aria-hidden="true" />
                <span>Fichier</span>
              </button>
            </div>

            <div className="fl-chat-input-bar">
              <textarea
                id="encrypt-message-input"
                rows={1}
                maxLength={1000}
                value={message}
                onChange={event => {
                  onChangeMessage(event.target.value);
                  onClearCipherResult();
                }}
                placeholder={
                  encryptMode === 'file'
                    ? 'Ajouter un commentaire…'
                    : 'Écrire un message…'
                }
                className="fl-chat-textarea"
                aria-label={encryptMode === 'file' ? 'Commentaire' : 'Message'}
              />

              {message.length > 0 && (
                <span className="fl-chat-char-count" aria-live="polite">
                  {message.length}/1000
                </span>
              )}

              <button
                type="button"
                disabled={Boolean(cryptoProgress) || needsOutOfBandVerify}
                onClick={() => void onPerformEncrypt()}
                className="fl-chat-send-btn"
                title={needsOutOfBandVerify ? 'Confirmez le contact' : 'Envoyer'}
                aria-label={
                  cryptoProgress
                    ? 'Envoi en cours'
                    : needsOutOfBandVerify
                      ? 'Confirmez le contact'
                      : 'Envoyer'
                }
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span className="fl-chat-send-label">
                  {cryptoProgress ? 'Envoi…' : 'Envoyer'}
                </span>
              </button>
            </div>
          </footer>
        </div>
      )}
    </div>
  );
}
