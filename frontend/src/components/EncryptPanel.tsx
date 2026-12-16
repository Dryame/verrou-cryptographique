import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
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
  const isSelfRecipient = selectedRecipient === SELF_RECIPIENT_ID;
  const isRecipientVerified = Boolean(selectedRecipientContact?.verifiedOutOfBand);
  const needsOutOfBandVerify = Boolean(selectedRecipientContact && !isRecipientVerified);

  const previewRecipientName = lastEncryptedContactName
    ? lastEncryptedContactName
    : isSelfRecipient
      ? `Moi-même (${activeDisplayName})`
      : selectedRecipientContact?.name;

  return (
    <div className="ws-tab-grid ws-tab-grid--encrypt">
      <div className="ws-tab-card fl-encrypt-main-card">
        <div className="ws-form-flow">
          {/* Étape 1 : Destinataire */}
          <section className="ws-flow-section" aria-label="Choisir un destinataire">
            <div className="ws-section-header fl-step-title-row">
              <span className="ws-step-badge">1</span>
              <div className="fl-step-heading-copy">
                <label htmlFor="encrypt-recipient-select">Choisir un destinataire</label>
                <span>Sélectionnez un contact de confiance</span>
              </div>
            </div>

            <div className="fl-recipient-bar">
              <div className="fl-recipient-select-box">
                <User className="w-4 h-4 fl-recipient-icon" aria-hidden="true" />
                <select
                  id="encrypt-recipient-select"
                  value={selectedRecipient}
                  onChange={event => {
                    onSelectRecipient(event.target.value);
                    onClearCipherResult();
                  }}
                  className="fl-recipient-native-select"
                >
                  <option value="">Sélectionnez un destinataire</option>
                  <option value={SELF_RECIPIENT_ID}>
                    Moi-même ({activeDisplayName})
                  </option>
                  {unblockedContacts.map(contact => (
                    <option key={contact.id} value={contact.id}>
                      {contact.name}
                    </option>
                  ))}
                </select>

                {isSelfRecipient && (
                  <span className="fl-recipient-status-pill is-verified">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Coffre local</span>
                  </span>
                )}
                {selectedRecipientContact && (
                  <span
                    className={`fl-recipient-status-pill ${isRecipientVerified ? 'is-verified' : 'is-pending'}`}
                  >
                    {isRecipientVerified ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Contact vérifié</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>À confirmer</span>
                      </>
                    )}
                  </span>
                )}

                <ChevronDown className="w-4 h-4 fl-recipient-chevron" aria-hidden="true" />
              </div>

              <button
                type="button"
                className="fl-mes-contacts-btn"
                onClick={onOpenContacts}
              >
                <Users className="w-4 h-4" aria-hidden="true" />
                <span>Mes contacts</span>
              </button>
            </div>

            {unblockedContacts.length === 0 && (
              <p className="ws-setting-hint">
                Aucun correspondant actif pour l’instant.{' '}
                <button type="button" className="fl-inline-text-action" onClick={onOpenContacts}>
                  Ajouter un contact
                </button>
              </p>
            )}

            {needsOutOfBandVerify && selectedRecipientContact && (
              <div className="fl-oob-warning-box" role="alert">
                <div className="fl-oob-warning-head">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  <span>Vérifiez le code SAS de {selectedRecipientContact.name}</span>
                </div>
                <p>
                  Comparez ce code avec votre contact avant le premier envoi :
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
                </div>
              </div>
            )}
          </section>

          {/* Étape 2 : Type & contenu */}
          <section className="ws-flow-section is-last" aria-label="Sélectionner le type et saisir votre contenu">
            <div className="ws-section-header fl-step-title-row">
              <span className="ws-step-badge">2</span>
              <div className="fl-step-heading-copy">
                <label htmlFor="encrypt-message-input">Sélectionner le type et saisir votre contenu</label>
                <span>Choisissez le type de contenu à protéger</span>
              </div>
            </div>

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
                  {encryptMode === 'message' && <Check className="w-3 h-3" />}
                </span>
                <MessageSquare className="w-4 h-4 fl-type-card-glyph" aria-hidden="true" />
                <strong>Message</strong>
                <span>Écrire un message sécurisé</span>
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
                  {encryptMode === 'file' && <Check className="w-3 h-3" />}
                </span>
                <FileText className="w-4 h-4 fl-type-card-glyph" aria-hidden="true" />
                <strong>Fichier</strong>
                <span>Joindre un fichier à chiffrer</span>
              </button>
            </div>

            {encryptMode === 'file' && (
              <>
                <label className={`ws-dropzone-centered is-compact${attachedFile ? ' has-file' : ''}`}>
                  <span className="ws-dropzone-centered-icon" aria-hidden="true">
                    <UploadCloud className="w-5 h-5" />
                  </span>
                  <strong>Déposez votre fichier ici</strong>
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

            <div className="ws-message-box fl-clean-message-box">
              <textarea
                id="encrypt-message-input"
                rows={encryptMode === 'file' ? 2 : 4}
                maxLength={1000}
                value={message}
                onChange={event => {
                  onChangeMessage(event.target.value);
                  onClearCipherResult();
                }}
                placeholder={
                  encryptMode === 'file'
                    ? 'Note facultative…'
                    : 'Votre message ici…'
                }
                className="ws-message-textarea"
              />
              <span className="ws-char-counter-inside">{message.length}/1000</span>
            </div>

            <div className="fl-e2e-callout">
              <ShieldCheck className="w-4 h-4 fl-e2e-callout-icon" aria-hidden="true" />
              <div className="fl-e2e-callout-copy">
                <strong>Votre contenu sera chiffré de bout en bout</strong>
                <span>Seul le destinataire pourra le lire</span>
              </div>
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
            className="ws-cta-capsule fl-encrypt-main-cta"
          >
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>
              {cryptoProgress
                ? 'Chiffrement…'
                : needsOutOfBandVerify
                  ? 'Confirmez le code SAS'
                  : 'Chiffrer et sécuriser'}
            </span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </footer>
      </div>

      <EncryptionPreviewStudio
        senderName={activeDisplayName}
        recipientName={previewRecipientName}
        selectedMode={encryptMode}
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
