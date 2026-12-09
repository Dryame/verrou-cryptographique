import {
  Archive,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  ShieldCheck,
  Users
} from 'lucide-react';
import type { PreviewKind } from '../types/workspace';
import { formatFileSize } from '../utils/filePreview';
import { createOpenMessageUrl } from '../utils/magicLinks';
import { UnifiedShareBar } from './BrandChrome';
import { EncryptPadlockArtwork } from './SecurityArtworks';

interface EncryptionPreviewStudioProps {
  senderName: string;
  recipientName?: string;
  draftMessage: string;
  attachedFile: File | null;
  attachedPreviewUrl: string | null;
  attachedKind: PreviewKind | null;
  attachedTextContent?: string;
  cipherOutput: string;
  encryptCount: number;
  encryptedAttachment: { url: string; name: string } | null;
  isFileEnvelope: boolean;
  canNativeShareFile: boolean;
  onNativeShareFile: () => void;
  showCiphertext: boolean;
  onToggleCiphertext: () => void;
  copied: boolean;
  onCopy: (text: string) => void;
  onShareWhatsApp: (text: string) => void;
  onShareGmail: (text: string, subject: string) => void;
  cipherArchived: boolean;
  isSavingVaultEntry: boolean;
  onSaveEncryptedToVault: () => void;
  autoArchiveOnEncrypt: boolean;
}

const TRUST_GUARANTEES = [
  'Confidentialité garantie',
  'Intégrité assurée',
  'Transmission sécurisée'
] as const;

export function EncryptionPreviewStudio({
  senderName,
  recipientName,
  draftMessage,
  attachedFile,
  attachedPreviewUrl,
  attachedKind,
  attachedTextContent,
  cipherOutput,
  encryptCount,
  encryptedAttachment,
  isFileEnvelope,
  canNativeShareFile,
  onNativeShareFile,
  showCiphertext,
  onToggleCiphertext,
  copied,
  onCopy,
  onShareWhatsApp,
  onShareGmail,
  cipherArchived,
  isSavingVaultEntry,
  onSaveEncryptedToVault,
  autoArchiveOnEncrypt
}: EncryptionPreviewStudioProps) {
  const hasCipher = Boolean(cipherOutput);
  const hasDraft = Boolean(draftMessage.trim() || attachedFile);
  const oneClickReadUrl = !isFileEnvelope && hasCipher ? createOpenMessageUrl(cipherOutput) : null;

  return (
    <aside className="ws-tab-card ws-encrypt-panel" aria-label="Aperçu du chiffrement">
      <header className="ws-tab-card-head">
        <span className="ws-tab-card-icon" aria-hidden="true">
          {hasCipher ? <Lock className="w-4 h-4" /> : <Users className="w-4 h-4" />}
        </span>
        <div className="ws-tab-card-title">
          <h3>{hasCipher ? `Enveloppe scellée (#${encryptCount})` : 'Aperçu du chiffrement'}</h3>
          <p>
            {recipientName
              ? `${senderName} → ${recipientName}`
              : 'Protection locale avant transmission'}
          </p>
        </div>
        {hasCipher && (
          <span className="ws-tab-pill is-ok">Scellée</span>
        )}
      </header>

      <div className="ws-tab-card-body">
        {hasCipher && (
          <div className="fl-sealed-envelope-box">
            <div className="fl-sealed-route-bar">
              <span>De : <strong>{senderName}</strong></span>
              <ChevronRight className="w-3.5 h-3.5 ws-chev-muted" aria-hidden="true" />
              <span>À : <strong>{recipientName || 'Destinataire'}</strong></span>
              <span className="fl-sealed-len">{cipherOutput.length} car.</span>
            </div>

            {encryptedAttachment && isFileEnvelope && (
              <div className="fl-sealed-file-strip">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{encryptedAttachment.name}.vlk</span>
              </div>
            )}

            <UnifiedShareBar
              primaryUrl={oneClickReadUrl}
              primaryLabel="Copier le lien de lecture"
              secondaryCopyText={cipherOutput}
              secondaryCopyLabel="Copier le bloc chiffré"
              downloadAttachment={
                encryptedAttachment
                  ? { url: encryptedAttachment.url, filename: `${encryptedAttachment.name}.vlk` }
                  : null
              }
              canNativeShare={canNativeShareFile || Boolean(oneClickReadUrl)}
              onNativeShare={onNativeShareFile}
              helperHint={
                !oneClickReadUrl && encryptedAttachment
                  ? 'Téléchargez ou partagez le fichier .vlk puis joignez-le dans votre messagerie.'
                  : undefined
              }
              defaultAdvancedOpen={showCiphertext}
              advancedActions={
                <button
                  type="button"
                  onClick={onToggleCiphertext}
                  className="fl-share-chip"
                >
                  {showCiphertext ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{showCiphertext ? 'Masquer le contenu technique' : 'Voir le contenu technique'}</span>
                </button>
              }
              copied={copied}
              onCopy={onCopy}
              onWhatsApp={() =>
                onShareWhatsApp(
                  oneClickReadUrl
                    ? `Message chiffré FASOLOCK — ouvrez-le directement après déverrouillage :\n${oneClickReadUrl}`
                    : encryptedAttachment
                      ? `Enveloppe FASOLOCK (.vlk) : ${encryptedAttachment.name}.vlk. Ouvrez ce fichier dans l’onglet Déchiffrer.`
                      : cipherOutput
                )
              }
              onGmail={() =>
                onShareGmail(
                  oneClickReadUrl
                    ? `Bonjour,\n\nVous avez reçu un message chiffré FASOLOCK. Ouvrez ce lien sécurisé sur votre appareil pour le déchiffrer en un clic :\n${oneClickReadUrl}`
                    : encryptedAttachment
                      ? `Enveloppe FASOLOCK (.vlk) : ${encryptedAttachment.name}.vlk. Ouvrez ce fichier dans l’onglet Déchiffrer.`
                      : cipherOutput,
                  'Enveloppe chiffrée FASOLOCK'
                )
              }
            />

            {!autoArchiveOnEncrypt && (
              <div className="fl-sealed-tools">
                <button
                  type="button"
                  onClick={onSaveEncryptedToVault}
                  disabled={cipherArchived || isSavingVaultEntry}
                  className="ws-inline-btn"
                >
                  <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{cipherArchived ? 'Archivé dans le coffre' : 'Archiver dans le coffre'}</span>
                </button>
              </div>
            )}

            {showCiphertext && (
              <pre className="ws-cryptogram-viewport" aria-label="Contenu chiffré">
                {cipherOutput}
              </pre>
            )}
          </div>
        )}

        {!hasCipher && !hasDraft && (
          <div className="fl-artwork-stage">
            <EncryptPadlockArtwork className="fl-artwork-svg" />
          </div>
        )}

        {!hasCipher && hasDraft && (
          <div className="fl-draft-preview">
            <div className="ws-decrypt-preview-body">
              {draftMessage.trim() && (
                <div className="ws-preview-message-sheet">
                  <span className="ws-preview-sheet-kicker">
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Aperçu du message</span>
                  </span>
                  <p>{draftMessage}</p>
                </div>
              )}

              {attachedFile && (
                <div className="ws-preview-file-sheet">
                  <div className="ws-preview-file-sheet-head">
                    {attachedKind === 'image' ? <ImageIcon className="w-4 h-4" aria-hidden="true" /> : <FileText className="w-4 h-4" aria-hidden="true" />}
                    <span>{attachedFile.name} · {formatFileSize(attachedFile.size)}</span>
                  </div>

                  {attachedKind === 'image' && attachedPreviewUrl && (
                    <div className="ws-preview-sheet-image">
                      <img src={attachedPreviewUrl} alt={attachedFile.name} />
                    </div>
                  )}

                  {attachedKind === 'pdf' && attachedPreviewUrl && (
                    <object
                      data={attachedPreviewUrl}
                      type="application/pdf"
                      className="ws-preview-sheet-pdf"
                      aria-label={`Aperçu PDF de ${attachedFile.name}`}
                    >
                      <embed src={attachedPreviewUrl} type="application/pdf" className="ws-preview-sheet-pdf" />
                      <p className="ws-preview-sheet-note">Document PDF prêt pour le scellement.</p>
                    </object>
                  )}

                  {attachedKind === 'text' && attachedTextContent && (
                    <pre className="ws-preview-sheet-text">{attachedTextContent.slice(0, 4000)}</pre>
                  )}

                  {attachedKind === 'document' && (
                    <p className="ws-preview-sheet-note">
                      Document bureautique prêt à être scellé et déchiffré par le destinataire.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        <ul className="fl-trust-checklist" aria-label="Garanties de protection">
          {TRUST_GUARANTEES.map(label => (
            <li key={label}>
              <span className="fl-trust-check-badge" aria-hidden="true">
                <Check className="w-3.5 h-3.5" />
              </span>
              <span>{label}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
