import { useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  FileText,
  Lock,
  MessageSquare,
  ShieldCheck,
  UploadCloud,
  User,
  Users,
  X
} from 'lucide-react';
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
  onOpenContacts
}: EncryptPanelProps) {
  const recipientSelectRef = useRef<HTMLSelectElement | null>(null);
  const isRecipientVerified = Boolean(selectedRecipientContact?.verifiedOutOfBand);
  const needsOutOfBandVerify = Boolean(selectedRecipientContact && !isRecipientVerified);

  return (
    <div className="ws-tab-grid ws-tab-grid--encrypt">
      <div className="ws-tab-card fl-encrypt-main-card">
        <div className="ws-form-flow">
          <section className="ws-flow-section" aria-label="Destinataire et type de contenu">
            <div className="ws-section-header">
              <span className="ws-step-badge">1</span>
              <label htmlFor="encrypt-recipient-select">Choisir le destinataire &amp; le type</label>
            </div>

            {unblockedContacts.length > 0 && (
              <div className="fl-quick-recipients" role="group" aria-label="Sélection rapide du destinataire">
                {unblockedContacts.slice(0, 4).map(contact => (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => {
                      onSelectRecipient(contact.id);
                      onClearCipherResult();
                    }}
                    className={`fl-quick-chip${selectedRecipient === contact.id ? ' is-selected' : ''}`}
                  >
                    <Users className="w-3.5 h-3.5 fl-quick-chip-icon" aria-hidden="true" />
                    <span>{contact.name}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => recipientSelectRef.current?.focus()}
                  className="fl-quick-chip fl-quick-chip-other"
                >
                  <User className="w-3.5 h-3.5 fl-quick-chip-icon" aria-hidden="true" />
                  <span>Autre contact</span>
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="ws-select-wrap">
              <User className="w-4 h-4 ws-select-icon" aria-hidden="true" />
              <select
                ref={recipientSelectRef}
                id="encrypt-recipient-select"
                value={selectedRecipient}
                onChange={event => {
                  onSelectRecipient(event.target.value);
                  onClearCipherResult();
                }}
                className="cyber-select"
              >
                <option value="">Sélectionnez un destinataire</option>
                {unblockedContacts.map(contact => (
                  <option key={contact.id} value={contact.id}>
                    {contact.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 ws-select-chevron" aria-hidden="true" />
            </div>

            {unblockedContacts.length === 0 && (
              <p className="ws-setting-hint">
                Aucun correspondant actif.{' '}
                <button type="button" className="fl-inline-text-action" onClick={onOpenContacts}>
                  Ajouter un contact
                </button>
              </p>
            )}

            {needsOutOfBandVerify && selectedRecipientContact && (
              <div className="fl-oob-warning-box" role="alert">
                <div className="fl-oob-warning-head">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  <span>Confirmation requise avant le premier envoi à {selectedRecipientContact.name}</span>
                </div>
                <p>
                  Comparez ce code de vérification par téléphone ou en personne avec votre correspondant avant de lui envoyer des données :
                </p>
                <code className="fl-oob-sas-code">{selectedRecipientContact.sasCode}</code>
                <div className="fl-oob-actions">
                  <button
                    type="button"
                    className="secondary-action-button"
                    onClick={() => void onConfirmContactVerified(selectedRecipientContact.id)}
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Confirmer le code</span>
                  </button>
                  <button
                    type="button"
                    className="secondary-action-button"
                    onClick={onOpenContacts}
                  >
                    <span>Voir dans Contacts</span>
                  </button>
                </div>
              </div>
            )}

            <div className="fl-type-selector-grid" role="group" aria-label="Type de contenu à chiffrer">
              <button
                type="button"
                onClick={() => {
                  onChangeMode('message');
                  onClearAttachedFile();
                  onClearCipherResult();
                }}
                className={`fl-type-card${encryptMode === 'message' ? ' is-active' : ''}`}
                aria-pressed={encryptMode === 'message'}
              >
                <span className="fl-type-card-check" aria-hidden="true">
                  {encryptMode === 'message' && <Check className="w-3.5 h-3.5" />}
                </span>
                <span className="fl-type-card-icon" aria-hidden="true">
                  <MessageSquare className="w-5 h-5" />
                </span>
                <strong>Message</strong>
                <span>Texte à chiffrer</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeMode('file');
                  onClearCipherResult();
                }}
                className={`fl-type-card${encryptMode === 'file' ? ' is-active' : ''}`}
                aria-pressed={encryptMode === 'file'}
              >
                <span className="fl-type-card-check" aria-hidden="true">
                  {encryptMode === 'file' && <Check className="w-3.5 h-3.5" />}
                </span>
                <span className="fl-type-card-icon" aria-hidden="true">
                  <FileText className="w-5 h-5" />
                </span>
                <strong>Fichier</strong>
                <span>Document à chiffrer</span>
              </button>
            </div>
          </section>

          <section className="ws-flow-section is-last" aria-label="Contenu à protéger">
            <div className="ws-section-header">
              <span className="ws-step-badge">2</span>
              <label htmlFor="encrypt-message-input">Votre contenu</label>
            </div>

            {encryptMode === 'file' && (
              <>
                <label className={`ws-dropzone-centered is-compact${attachedFile ? ' has-file' : ''}`}>
                  <span className="ws-dropzone-centered-icon" aria-hidden="true">
                    <UploadCloud className="w-6 h-6" />
                  </span>
                  <strong>Glissez-déposez votre fichier ici</strong>
                  <span>ou cliquez pour parcourir – fichiers acceptés :</span>
                  <div className="fl-format-list" aria-hidden="true">
                    <span>PDF</span>
                    <span>DOC</span>
                    <span>DOCX</span>
                    <span>TXT</span>
                    <span>JPG</span>
                    <span>PNG</span>
                  </div>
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
                  <div className="fl-attached-file-pill">
                    <span className="fl-attached-file-badge" aria-hidden="true">
                      <FileText className="w-4 h-4" />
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
                )}
              </>
            )}

            <div className="ws-message-box">
              <span className="ws-message-box-icon" aria-hidden="true">
                <MessageSquare className="w-4 h-4" />
              </span>
              <textarea
                id="encrypt-message-input"
                rows={encryptMode === 'file' ? 2 : 5}
                maxLength={1000}
                value={message}
                onChange={event => {
                  onChangeMessage(event.target.value);
                  onClearCipherResult();
                }}
                placeholder={
                  encryptMode === 'file'
                    ? 'Note accompagnant le fichier (facultatif)…'
                    : 'Tapez votre message ici…'
                }
                className="ws-message-textarea"
              />
              <span className="ws-char-counter-inside">{message.length}/1000</span>
            </div>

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
          </section>
        </div>

        <footer className="fl-encrypt-card-footer">
          <button
            type="button"
            disabled={Boolean(cryptoProgress) || needsOutOfBandVerify}
            onClick={() => void onPerformEncrypt()}
            className="ws-cta-capsule is-hero fl-encrypt-main-cta"
          >
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>
              {cryptoProgress
                ? 'Chiffrement en cours…'
                : needsOutOfBandVerify
                  ? 'Confirmez le code d’abord'
                  : 'Chiffrer maintenant'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </footer>
      </div>

      <EncryptionPreviewStudio
        senderName={activeDisplayName}
        recipientName={lastEncryptedContactName || selectedRecipientContact?.name}
        draftMessage={message}
        attachedFile={attachedFile}
        attachedPreviewUrl={attachedPreviewUrl}
        attachedKind={attachedPreviewKind}
        attachedTextContent={attachedTextContent}
        cipherOutput={cipherOutput}
        encryptCount={encryptCount}
        encryptedAttachment={encryptedAttachment}
        isFileEnvelope={isEncryptedFileEnvelope}
        canNativeShareFile={canNativeShareFile}
        onNativeShareFile={() => void onNativeShareFile()}
        showCiphertext={showCiphertext}
        onToggleCiphertext={onToggleCiphertext}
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
  );
}
