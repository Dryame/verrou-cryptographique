import { useId } from 'react';
import {
  Archive,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  User
} from 'lucide-react';
import { createOpenMessageUrl } from '../utils/magicLinks';
import { UnifiedShareBar } from './BrandChrome';

interface EncryptionPreviewStudioProps {
  senderName: string;
  recipientName?: string;
  selectedMode: 'message' | 'file';
  cipherOutput: string;
  encryptCount: number;
  encryptedAttachment: { url: string; name: string } | null;
  isFileEnvelope: boolean;
  canNativeShareFile: boolean;
  onNativeShareFile: () => void;
  showCiphertext: boolean;
  onToggleCiphertext: () => void;
  onNewEncrypt: () => void;
  copied: boolean;
  onCopy: (text: string) => void;
  onShareWhatsApp: (text: string) => void;
  onShareGmail: (text: string, subject: string) => void;
  cipherArchived: boolean;
  isSavingVaultEntry: boolean;
  onSaveEncryptedToVault: () => void;
  autoArchiveOnEncrypt: boolean;
}

function SecurityShieldLockIcon() {
  const uid = useId().replace(/:/g, '');
  const goldGradId = `fl-sec-gold-${uid}`;

  return (
    <svg viewBox="0 0 44 48" fill="none" className="fl-sec-banner-shield" aria-hidden="true">
      <defs>
        <linearGradient id={goldGradId} x1="6" y1="4" x2="38" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe175" />
          <stop offset="55%" stopColor="#f2b705" />
          <stop offset="100%" stopColor="#d49400" />
        </linearGradient>
      </defs>
      <path
        d="M22 3L38 9.8V22.5C38 33.4 31 41.8 22 45C13 41.8 6 33.4 6 22.5V9.8L22 3Z"
        fill="#05381d"
        stroke={`url(#${goldGradId})`}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <rect x="15.5" y="21" width="13" height="10.5" rx="2.5" fill={`url(#${goldGradId})`} />
      <path
        d="M18 21V18.2C18 16 19.8 14.2 22 14.2C24.2 14.2 26 16 26 18.2V21"
        stroke={`url(#${goldGradId})`}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="22" cy="26.2" r="1.5" fill="#05381d" />
    </svg>
  );
}

export function EncryptionPreviewStudio({
  senderName,
  recipientName,
  selectedMode,
  cipherOutput,
  encryptCount,
  encryptedAttachment,
  isFileEnvelope,
  canNativeShareFile,
  onNativeShareFile,
  showCiphertext,
  onToggleCiphertext,
  onNewEncrypt,
  copied,
  onCopy,
  onShareWhatsApp,
  onShareGmail,
  cipherArchived,
  isSavingVaultEntry,
  onSaveEncryptedToVault,
  autoArchiveOnEncrypt
}: EncryptionPreviewStudioProps) {
  const isBinarySentinel = cipherOutput.startsWith('VLK3-BINARY:');
  const oneClickReadUrl = !isFileEnvelope && !isBinarySentinel ? createOpenMessageUrl(cipherOutput) : null;
  const resolvedRecipient = recipientName?.trim() || 'Contact choisi';
  const isFileDisplay = isFileEnvelope || selectedMode === 'file';

  return (
    <section
      className="ws-tab-card ws-encrypt-panel fl-sec-studio-card"
      aria-label="Contenu protégé prêt au partage"
    >
      <header className="fl-sec-preview-banner">
        <svg
          className="fl-sec-banner-wave"
          viewBox="0 0 220 96"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M 70,96 Q 155,70 220,18 L 220,96 Z" fill="#f2b705" fillOpacity="0.92" />
        </svg>
        <SecurityShieldLockIcon />
        <div className="fl-sec-banner-copy">
          <h3>{isFileDisplay ? 'Fichier prêt à envoyer' : 'Message prêt à envoyer'}</h3>
          <p>Seul {resolvedRecipient} pourra l’ouvrir</p>
        </div>
      </header>

      <div className="ws-tab-card-body fl-sec-studio-body">
        <div className="fl-sealed-envelope-box">
          <div className="fl-sealed-route-bar">
            <span>De : <strong>{senderName}</strong></span>
            <ChevronRight className="w-3.5 h-3.5 ws-chev-muted" aria-hidden="true" />
            <span>À : <strong>{resolvedRecipient}</strong></span>
            <span className="fl-sealed-len">
              #{encryptCount}
            </span>
          </div>

          {encryptedAttachment && isFileEnvelope && (
            <div className="fl-sealed-file-strip">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Document protégé · {encryptedAttachment.name}</span>
            </div>
          )}

          <UnifiedShareBar
            primaryUrl={oneClickReadUrl}
            primaryLabel="Copier le lien"
            secondaryCopyText={!isBinarySentinel ? cipherOutput : undefined}
            secondaryCopyLabel={!isBinarySentinel ? 'Copier le code' : undefined}
            downloadAttachment={
              encryptedAttachment
                ? { url: encryptedAttachment.url, filename: `${encryptedAttachment.name}.vlk` }
                : null
            }
            canNativeShare={canNativeShareFile || Boolean(oneClickReadUrl)}
            onNativeShare={onNativeShareFile}
            helperHint={
              !oneClickReadUrl && encryptedAttachment
                ? 'Partagez ou téléchargez le fichier pour l’envoyer.'
                : undefined
            }
            defaultAdvancedOpen={showCiphertext && !isBinarySentinel}
            advancedActions={
              !isBinarySentinel ? (
                <button
                  type="button"
                  onClick={onToggleCiphertext}
                  className="fl-share-chip"
                >
                  {showCiphertext ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{showCiphertext ? 'Masquer le code' : 'Afficher le code'}</span>
                </button>
              ) : undefined
            }
            copied={copied}
            onCopy={onCopy}
            onWhatsApp={() =>
              onShareWhatsApp(
                oneClickReadUrl
                  ? `Message confidentiel FASOLOCK — ouvrez-le directement après connexion :\n${oneClickReadUrl}`
                  : encryptedAttachment
                    ? `Fichier confidentiel FASOLOCK : ${encryptedAttachment.name}. Ouvrez-le dans l’onglet Reçus.`
                    : cipherOutput
              )
            }
            onGmail={() =>
              onShareGmail(
                oneClickReadUrl
                  ? `Bonjour,\n\nVous avez reçu un message confidentiel FASOLOCK. Ouvrez ce lien sur votre appareil pour le lire :\n${oneClickReadUrl}`
                  : encryptedAttachment
                    ? `Fichier confidentiel FASOLOCK : ${encryptedAttachment.name}. Ouvrez-le dans l’onglet Reçus.`
                    : cipherOutput,
                'Message confidentiel FASOLOCK'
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
                <span>{cipherArchived ? 'Ajouté au coffre' : 'Ajouter au coffre'}</span>
              </button>
            </div>
          )}

          {showCiphertext && (
            <pre className="ws-cryptogram-viewport" aria-label="Contenu protégé">
              {cipherOutput}
            </pre>
          )}
        </div>

        <ul className="fl-sec-summary-list" aria-label="Résumé de la protection">
          <li className="fl-sec-summary-row">
            <span className="fl-sec-row-left">
              <User className="w-4 h-4 fl-sec-row-icon" aria-hidden="true" />
              <span>Destinataire</span>
            </span>
            <strong className="fl-sec-row-val">{resolvedRecipient}</strong>
          </li>

          <li className="fl-sec-summary-row">
            <span className="fl-sec-row-left">
              {isFileDisplay ? (
                <FileText className="w-4 h-4 fl-sec-row-icon" aria-hidden="true" />
              ) : (
                <MessageSquare className="w-4 h-4 fl-sec-row-icon" aria-hidden="true" />
              )}
              <span>Type de contenu</span>
            </span>
            <span className="fl-sec-pill is-mint">{isFileDisplay ? 'Fichier' : 'Message'}</span>
          </li>
        </ul>

        <div className="fl-single-flow-reset-row">
          <button type="button" className="fl-quick-outline-btn" onClick={onNewEncrypt}>
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Nouveau message</span>
          </button>
        </div>
      </div>
    </section>
  );
}
