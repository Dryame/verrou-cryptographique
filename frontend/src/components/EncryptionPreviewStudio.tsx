import {
  Archive,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Lock,
  MailOpen,
  MessageSquare,
  Share2,
  ShieldCheck
} from 'lucide-react';
import type { PreviewKind } from '../types/workspace';
import { formatFileSize } from '../utils/filePreview';
import { ShareOptions } from './BrandChrome';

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
  showCiphertext: boolean;
  onToggleCiphertext: () => void;
  showCipherShare: boolean;
  onToggleCipherShare: () => void;
  copied: boolean;
  onCopy: (text: string) => void;
  onShareWhatsApp: (text: string) => void;
  onShareGmail: (text: string, subject: string) => void;
  cipherArchived: boolean;
  isSavingVaultEntry: boolean;
  onSaveEncryptedToVault: () => void;
  autoArchiveOnEncrypt: boolean;
}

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
  showCiphertext,
  onToggleCiphertext,
  showCipherShare,
  onToggleCipherShare,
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

  return (
    <aside className="ws-preview-studio ws-encrypt-studio" aria-label="Aperçu du déchiffrement destinataire et enveloppe">
      <header className="ws-preview-studio-head">
        <div className="ws-preview-studio-title">
          <span className="ws-preview-studio-icon" aria-hidden="true">
            {hasCipher ? <Lock className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </span>
          <div className="ws-preview-studio-meta">
            <strong>
              {hasCipher
                ? `Enveloppe prête (#${encryptCount})`
                : 'Aperçu du déchiffrement destinataire'}
            </strong>
            <span>
              {recipientName
                ? `De ${senderName} vers ${recipientName}`
                : 'Sélectionnez un destinataire à gauche'}
            </span>
          </div>
        </div>
      </header>

      <div className="ws-preview-studio-stage">
        {hasCipher && (
          <div className={`ws-real-envelope is-in-studio${showCiphertext ? ' is-open' : ''}`}>
            <div className="ws-envelope-inner">
              <div className="ws-envelope-header-bar">
                <div className="ws-envelope-route">
                  <span className="ws-envelope-chip">
                    De : <strong>{senderName}</strong>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 ws-chev-muted" aria-hidden="true" />
                  <span className="ws-envelope-chip">
                    À : <strong>{recipientName || 'Destinataire'}</strong>
                  </span>
                </div>
                <span className="ws-envelope-stamp">
                  {showCiphertext ? 'OUVERTE' : 'SCELLÉE'}
                </span>
              </div>

              {encryptedAttachment && (
                <div className="ws-envelope-file-pocket">
                  <div className="ws-envelope-file-info">
                    <span className="ws-envelope-file-icon" aria-hidden="true">
                      <ShieldCheck className="w-5 h-5" />
                    </span>
                    <div>
                      <strong>{encryptedAttachment.name}.vlk</strong>
                      <span>Conteneur scellé AES-256 · Ed25519</span>
                    </div>
                  </div>
                  <a
                    href={encryptedAttachment.url}
                    download={`${encryptedAttachment.name}.vlk`}
                    className="ws-envelope-dl-btn"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Télécharger (.vlk)</span>
                  </a>
                </div>
              )}

              <div className={`ws-cryptogram-card${showCiphertext ? ' is-revealed' : ''}`}>
                <div className="ws-cryptogram-toolbar">
                  <div className="ws-cryptogram-title">
                    {showCiphertext ? <MailOpen className="w-4 h-4" aria-hidden="true" /> : <Lock className="w-4 h-4" aria-hidden="true" />}
                    <span>Cryptogramme VLK2</span>
                    <span className="ws-cryptogram-len">{cipherOutput.length} car.</span>
                  </div>
                  <div className="ws-cryptogram-actions">
                    <button
                      type="button"
                      onClick={() => onCopy(cipherOutput)}
                      className="ws-crypto-btn"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{copied ? 'Copié !' : 'Copier'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onToggleCipherShare}
                      className={`ws-crypto-btn${showCipherShare ? ' is-active' : ''}`}
                    >
                      <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Partager</span>
                    </button>
                    {!autoArchiveOnEncrypt && (
                      <button
                        type="button"
                        onClick={onSaveEncryptedToVault}
                        disabled={cipherArchived || isSavingVaultEntry}
                        className="ws-crypto-btn"
                      >
                        <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{cipherArchived ? 'Dans le coffre' : 'Archiver'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onToggleCiphertext}
                      className="ws-crypto-btn is-seal-toggle"
                    >
                      {showCiphertext ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{showCiphertext ? 'Masquer' : 'Afficher VLK2'}</span>
                    </button>
                  </div>
                </div>

                {showCiphertext ? (
                  <pre className="ws-cryptogram-viewport" aria-label="Contenu chiffré">
                    {cipherOutput}
                  </pre>
                ) : (
                  <div className="ws-cryptogram-sealed-bar" aria-label="Contenu chiffré masqué">
                    <div className="ws-sealed-lines" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </div>
                    <p>Le cryptogramme est scellé. Copiez, partagez ou téléchargez le fichier .vlk.</p>
                  </div>
                )}
              </div>

              {showCipherShare && (
                <div className="ws-envelope-share-wrap">
                  {encryptedAttachment && (
                    <p className="share-file-note">Téléchargez le fichier chiffré (.vlk) ci-dessus et joignez-le dans WhatsApp ou Gmail.</p>
                  )}
                  <ShareOptions
                    onWhatsApp={() => onShareWhatsApp(encryptedAttachment ? `Enveloppe FASOLOCK (.vlk) : ${encryptedAttachment.name}.vlk. Importez ce fichier dans l’onglet Déchiffrer.` : cipherOutput)}
                    onGmail={() => onShareGmail(encryptedAttachment ? `Enveloppe FASOLOCK (.vlk) : ${encryptedAttachment.name}.vlk. Importez ce fichier dans l’onglet Déchiffrer.` : cipherOutput, 'Enveloppe chiffrée FASOLOCK')}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {(hasDraft || !hasCipher) && (
          <div className="ws-decrypt-preview-box">
            <div className="ws-decrypt-preview-head">
              <span className="ws-decrypt-preview-label">
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
                <strong>Ce que votre correspondant verra après déchiffrement</strong>
              </span>
            </div>

            {!hasDraft ? (
              <div className="ws-preview-fallback is-compact">
                <ShieldCheck className="w-9 h-9" aria-hidden="true" />
                <strong>En attente de contenu</strong>
                <p>
                  Rédigez un message ou joignez un document à gauche pour prévisualiser ici le rendu exact côté destinataire.
                </p>
              </div>
            ) : (
              <div className="ws-decrypt-preview-body">
                {draftMessage.trim() && (
                  <div className="ws-preview-message-sheet">
                    <span className="ws-preview-sheet-kicker">Message texte authentifié</span>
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
                        <p className="ws-preview-sheet-note">Document PDF prêt pour l’aperçu complet après déchiffrement.</p>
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
            )}
          </div>
        )}
      </div>

      <footer className="ws-preview-studio-footer">
        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
        <span>Chiffrement local de bout en bout · Signature vérifiée</span>
      </footer>
    </aside>
  );
}
