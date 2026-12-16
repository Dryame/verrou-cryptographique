import { useEffect, useId, useRef } from 'react';
import {
  Archive,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Send,
  ShieldCheck,
  User,
  Zap
} from 'lucide-react';
import type { PreviewKind } from '../types/workspace';
import { formatFileSize } from '../utils/filePreview';
import { createOpenMessageUrl } from '../utils/magicLinks';
import { UnifiedShareBar } from './BrandChrome';

interface EncryptionPreviewStudioProps {
  senderName: string;
  recipientName?: string;
  selectedMode: 'message' | 'file';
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

const KEY_ADVANTAGES = [
  { key: 'conf', label: 'Confidentialité assurée' },
  { key: 'integ', label: 'Intégrité garantie' },
  { key: 'trans', label: 'Transmission sécurisée' }
] as const;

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
  const isBinarySentinel = cipherOutput.startsWith('VLK3-BINARY:');
  const hasDraft = Boolean(draftMessage.trim() || attachedFile);
  const oneClickReadUrl = !isFileEnvelope && hasCipher && !isBinarySentinel ? createOpenMessageUrl(cipherOutput) : null;
  const panelRef = useRef<HTMLElement | null>(null);
  const prevHasCipherRef = useRef(hasCipher);

  useEffect(() => {
    if (!prevHasCipherRef.current && hasCipher && typeof window !== 'undefined' && window.innerWidth <= 1120) {
      window.requestAnimationFrame(() => {
        panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
    prevHasCipherRef.current = hasCipher;
  }, [hasCipher]);

  const resolvedRecipient = recipientName?.trim() || 'Non sélectionné';
  const isFileDisplay = hasCipher ? isFileEnvelope : selectedMode === 'file';
  const readyTitle = hasCipher
    ? `Enveloppe scellée (#${encryptCount})`
    : hasDraft && recipientName
      ? 'Prêt à être envoyé'
      : recipientName
        ? 'Prêt à chiffrer'
        : 'En attente de destinataire';
  const readySubtitle = hasCipher
    ? 'Votre échange est scellé et prêt au partage'
    : hasDraft && recipientName
      ? 'Votre contenu sera protégé dès le chiffrement'
      : 'Sélectionnez un contact puis saisissez votre contenu';

  return (
    <aside
      ref={panelRef}
      className="ws-tab-card ws-encrypt-panel fl-sec-studio-card"
      aria-label="Aperçu de sécurité"
    >
      {/* En-tête émeraude avec accent doré */}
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
          <h3>Aperçu de sécurité</h3>
          <p>Une protection maximale pour vos échanges</p>
        </div>
      </header>

      <div className="ws-tab-card-body fl-sec-studio-body">
        {hasCipher && (
          <div className="fl-sealed-envelope-box">
            <div className="fl-sealed-route-bar">
              <span>De : <strong>{senderName}</strong></span>
              <ChevronRight className="w-3.5 h-3.5 ws-chev-muted" aria-hidden="true" />
              <span>À : <strong>{resolvedRecipient}</strong></span>
              <span className="fl-sealed-len">
                {isBinarySentinel ? 'Fichier scellé' : `${cipherOutput.length} car.`}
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
              secondaryCopyLabel={!isBinarySentinel ? 'Copier le bloc' : undefined}
              downloadAttachment={
                encryptedAttachment
                  ? { url: encryptedAttachment.url, filename: `${encryptedAttachment.name}.vlk` }
                  : null
              }
              canNativeShare={canNativeShareFile || Boolean(oneClickReadUrl)}
              onNativeShare={onNativeShareFile}
              helperHint={
                !oneClickReadUrl && encryptedAttachment
                  ? 'Partagez ou téléchargez le fichier .vlk.'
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
                    <span>{showCiphertext ? 'Masquer le bloc' : 'Afficher le bloc'}</span>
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
                      ? `Document protégé FASOLOCK : ${encryptedAttachment.name}. Ouvrez ce fichier dans l’onglet Déchiffrer.`
                      : cipherOutput
                )
              }
              onGmail={() =>
                onShareGmail(
                  oneClickReadUrl
                    ? `Bonjour,\n\nVous avez reçu un message confidentiel FASOLOCK. Ouvrez ce lien sur votre appareil pour le consulter :\n${oneClickReadUrl}`
                    : encryptedAttachment
                      ? `Document protégé FASOLOCK : ${encryptedAttachment.name}. Ouvrez ce fichier dans l’onglet Déchiffrer.`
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

        {/* Lignes récapitulatives */}
        <ul className="fl-sec-summary-list" aria-label="État de la protection">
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

          <li className="fl-sec-summary-row">
            <span className="fl-sec-row-left">
              <ShieldCheck className="w-4 h-4 fl-sec-row-icon" aria-hidden="true" />
              <span>Confidentialité</span>
            </span>
            <span className="fl-sec-pill is-ok">Garantie</span>
          </li>

          <li className="fl-sec-summary-row">
            <span className="fl-sec-row-left">
              <CheckCircle2 className="w-4 h-4 fl-sec-row-icon is-ok" aria-hidden="true" />
              <span>Intégrité</span>
            </span>
            <span className="fl-sec-pill is-ok">Vérifiée</span>
          </li>

          <li className="fl-sec-summary-row">
            <span className="fl-sec-row-left">
              <Send className="w-4 h-4 fl-sec-row-icon" aria-hidden="true" />
              <span>Transmission</span>
            </span>
            <span className="fl-sec-pill is-ok">Sécurisée</span>
          </li>
        </ul>

        {!hasCipher && hasDraft && (attachedFile || draftMessage.trim()) && (
          <div className="fl-sec-draft-compact">
            {attachedFile && (
              <div className="ws-preview-file-sheet">
                <div className="ws-preview-file-sheet-head">
                  {attachedKind === 'image' ? (
                    <ImageIcon className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <FileText className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{attachedFile.name} · {formatFileSize(attachedFile.size)}</span>
                </div>
                {attachedKind === 'image' && attachedPreviewUrl && (
                  <div className="ws-preview-sheet-image">
                    <img src={attachedPreviewUrl} alt={attachedFile.name} />
                  </div>
                )}
                {attachedKind === 'text' && attachedTextContent && (
                  <pre className="ws-preview-sheet-text">{attachedTextContent.slice(0, 1200)}</pre>
                )}
              </div>
            )}
          </div>
        )}

        {/* Bannière d'état */}
        <div className="fl-sec-ready-banner">
          <ShieldCheck className="w-6 h-6 fl-sec-ready-icon" aria-hidden="true" />
          <div className="fl-sec-ready-copy">
            <strong>{readyTitle}</strong>
            <span>{readySubtitle}</span>
          </div>
        </div>

        {/* Avantages clés */}
        <div className="fl-sec-advantages">
          <div className="fl-sec-adv-heading">
            <Zap className="w-3.5 h-3.5 fl-sec-adv-bolt" aria-hidden="true" />
            <span>Avantages clés</span>
          </div>
          <div className="fl-sec-adv-grid">
            {KEY_ADVANTAGES.map(item => (
              <div key={item.key} className="fl-sec-adv-item">
                {item.key === 'conf' && <Lock className="w-4 h-4" aria-hidden="true" />}
                {item.key === 'integ' && <ShieldCheck className="w-4 h-4" aria-hidden="true" />}
                {item.key === 'trans' && <Zap className="w-4 h-4" aria-hidden="true" />}
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
