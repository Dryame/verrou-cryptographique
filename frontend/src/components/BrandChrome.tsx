import React, { useId, useState } from 'react';
import { Check, Copy, Download, Link2, Share2 } from 'lucide-react';
import { FOOTER_RESOURCE_LINKS } from '../data/landingContent';

export function FasoLockLogo({ inverted = false }: { inverted?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const shieldFillId = `fl-shield-${uid}`;
  const shieldGoldId = `fl-gold-${uid}`;

  return (
    <span className={`faso-logo ${inverted ? 'is-inverted' : ''}`}>
      <span className="faso-logo-mark" aria-hidden="true">
        <svg viewBox="0 0 40 44" fill="none">
          <defs>
            <linearGradient id={shieldFillId} x1="6" y1="4" x2="34" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#148046" />
              <stop offset="55%" stopColor="#084423" />
              <stop offset="100%" stopColor="#032111" />
            </linearGradient>
            <linearGradient id={shieldGoldId} x1="20" y1="2" x2="20" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFE175" />
              <stop offset="52%" stopColor="#F2B705" />
              <stop offset="100%" stopColor="#C98A00" />
            </linearGradient>
          </defs>
          <path
            d="M20 2.5L35.5 9.2V20.8C35.5 30.8 28.8 38.7 20 41.8C11.2 38.7 4.5 30.8 4.5 20.8V9.2L20 2.5Z"
            fill={`url(#${shieldFillId})`}
            stroke={`url(#${shieldGoldId})`}
            strokeWidth="2.4"
          />
          <path
            d="M20 6.2L31.8 11.4V20.6C31.8 28.4 26.8 34.8 20 37.6C13.2 34.8 8.2 28.4 8.2 20.6V11.4L20 6.2Z"
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
          />
          <path
            d="M15.8 18.8V16.1C15.8 13.7 17.7 11.9 20 11.9C22.3 11.9 24.2 13.7 24.2 16.1V18.8"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <rect
            x="13.2"
            y="18.6"
            width="13.6"
            height="10.4"
            rx="2.6"
            fill={`url(#${shieldGoldId})`}
          />
          <circle cx="20" cy="22.8" r="1.45" fill="#042412" />
          <path d="M20 23.6V26.2" stroke="#042412" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </span>
      <span className="faso-logo-text">
        <span className="faso-logo-wordmark">
          <span className="faso-word-faso">FASO</span>
          <span className="faso-word-lock">LOCK</span>
        </span>
      </span>
    </span>
  );
}

export function AppFooter() {
  return (
    <footer className="pro-footer faso-footer" id="contact">
      <div className="footer-reference-grid">
        <a className="footer-reference-brand" href="#accueil">
          <FasoLockLogo inverted />
          <span className="footer-reference-brand-copy">
            <small>Innover · Protéger · Bâtir</small>
          </span>
        </a>

        <nav className="footer-reference-links" aria-label="Ressources">
          {FOOTER_RESOURCE_LINKS.map(link => (
            <a key={link.href + link.label} href={link.href}>{link.label}</a>
          ))}
        </nav>

        <div className="footer-reference-social">
          <div className="footer-social-icons" aria-label="Réseaux sociaux">
            <span title="Facebook" aria-label="Facebook">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M13.5 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.5 1.6-1.5h1.7V3.6c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.5-4 4.2v2.3H7.7v3.1h2.7v8h3.1Z" />
              </svg>
            </span>
            <span title="X" aria-label="X">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m5 4 14 16M19 4 5 20" />
              </svg>
            </span>
            <span title="YouTube" aria-label="YouTube">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M23 7.1a3 3 0 0 0-2.1-2.2C19 4.4 12 4.4 12 4.4s-7 0-8.9.5A3 3 0 0 0 1 7.1a31 31 0 0 0-.5 4.9 31 31 0 0 0 .5 4.9 3 3 0 0 0 2.1 2.2c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.2 31 31 0 0 0 .5-4.9 31 31 0 0 0-.5-4.9ZM9.7 15.4V8.6l5.9 3.4-5.9 3.4Z" />
              </svg>
            </span>
          </div>
        </div>

        <div className="footer-reference-bottom">
          <p>© 2026 FASOLOCK · <span>Burkina Faso</span></p>
        </div>
      </div>
    </footer>
  );
}

function WhatsAppLogo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path
        fill="currentColor"
        d="M16 3.2A12.6 12.6 0 0 0 5.2 22.3L3.5 28l5.9-1.6A12.7 12.7 0 1 0 16 3.2Zm0 22.9c-2 0-3.9-.5-5.6-1.5l-.4-.2-3.5.9 1-3.4-.3-.5a10.2 10.2 0 1 1 8.8 4.7Zm5.6-7.6c-.3-.2-1.8-.9-2.1-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.5-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.7l.5-.6.3-.6c.1-.2 0-.4 0-.6-.1-.2-.7-1.7-.9-2.3-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.1 1.1-1.1 2.6s1.1 3 1.3 3.2c.2.2 2.2 3.4 5.3 4.7.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.3-.6-.4Z"
      />
    </svg>
  );
}

function GmailLogo() {
  return (
    <svg viewBox="0 0 32 24" aria-hidden="true">
      <path fill="#4285F4" d="M3 4.4 6.5 7v14H3a2 2 0 0 1-2-2V6.4a2 2 0 0 1 2-2Z" />
      <path fill="#34A853" d="M25.5 7 29 4.4a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2h-3.5Z" />
      <path fill="#EA4335" d="M3 4.4A2 2 0 0 1 6.2 2.8L16 10l9.8-7.2A2 2 0 0 1 29 4.4L16 14Z" />
      <path fill="#C5221F" d="M25.5 7 29 4.4v4.4l-3.5 2.7Z" />
      <path fill="#FBBC04" d="M25.5 7 29 4.4v4.4l-3.5 2.7Z" />
    </svg>
  );
}

export interface UnifiedShareBarProps {
  primaryUrl?: string | null;
  primaryLabel?: string;
  secondaryCopyText?: string;
  secondaryCopyLabel?: string;
  downloadAttachment?: { url: string; filename: string } | null;
  canNativeShare?: boolean;
  onNativeShare?: () => void;
  helperHint?: string;
  advancedActions?: React.ReactNode;
  defaultAdvancedOpen?: boolean;
  copied?: boolean;
  onCopy: (text: string) => void;
  onWhatsApp: () => void;
  onGmail: () => void;
}

export function UnifiedShareBar({
  primaryUrl,
  primaryLabel = 'Copier le lien sécurisé',
  secondaryCopyText,
  secondaryCopyLabel = 'Copier le bloc chiffré',
  downloadAttachment,
  canNativeShare = false,
  onNativeShare,
  helperHint,
  advancedActions,
  defaultAdvancedOpen = false,
  copied = false,
  onCopy,
  onWhatsApp,
  onGmail
}: UnifiedShareBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(defaultAdvancedOpen);
  const isFilePrimary = !primaryUrl && Boolean(downloadAttachment);
  const hasAdvanced = Boolean(secondaryCopyText || advancedActions || (primaryUrl && downloadAttachment));

  return (
    <div className="fl-unified-share" role="group" aria-label="Actions de partage">
      <div className="fl-unified-share-row">
        {primaryUrl ? (
          <button
            type="button"
            onClick={() => onCopy(primaryUrl)}
            className="fl-share-chip is-primary"
          >
            {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Link2 className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{copied ? 'Copié !' : primaryLabel}</span>
          </button>
        ) : isFilePrimary && canNativeShare && onNativeShare ? (
          <button
            type="button"
            onClick={onNativeShare}
            className="fl-share-chip is-primary"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Partager le fichier (.vlk)</span>
          </button>
        ) : downloadAttachment ? (
          <a
            href={downloadAttachment.url}
            download={downloadAttachment.filename}
            className="fl-share-chip is-primary"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Télécharger (.vlk)</span>
          </a>
        ) : null}

        {isFilePrimary && canNativeShare && downloadAttachment && (
          <a
            href={downloadAttachment.url}
            download={downloadAttachment.filename}
            className="fl-share-chip"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Enregistrer (.vlk)</span>
          </a>
        )}

        {primaryUrl && canNativeShare && onNativeShare && (
          <button
            type="button"
            onClick={onNativeShare}
            className="fl-share-chip"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Partager</span>
          </button>
        )}

        <button
          type="button"
          onClick={onWhatsApp}
          className="fl-share-chip is-whatsapp"
          aria-label="Partager sur WhatsApp"
          title="Envoyer via WhatsApp"
        >
          <span className="fl-share-chip-logo" aria-hidden="true">
            <WhatsAppLogo />
          </span>
          <span>WhatsApp</span>
        </button>

        <button
          type="button"
          onClick={onGmail}
          className="fl-share-chip is-gmail"
          aria-label="Envoyer par Gmail"
          title="Envoyer via Gmail"
        >
          <span className="fl-share-chip-logo" aria-hidden="true">
            <GmailLogo />
          </span>
          <span>Gmail</span>
        </button>
      </div>

      {helperHint && <p className="fl-share-helper-note">{helperHint}</p>}

      {hasAdvanced && (
        <div className="fl-share-advanced-wrap">
          <button
            type="button"
            className="fl-share-advanced-toggle"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced(prev => !prev)}
          >
            <span>{showAdvanced ? 'Masquer les options avancées' : 'Options avancées'}</span>
          </button>

          {showAdvanced && (
            <div className="fl-share-advanced-row">
              {secondaryCopyText && (
                <button
                  type="button"
                  onClick={() => onCopy(secondaryCopyText)}
                  className="fl-share-chip"
                >
                  {copied && !primaryUrl ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copied && !primaryUrl ? 'Copié !' : secondaryCopyLabel}</span>
                </button>
              )}

              {primaryUrl && downloadAttachment && (
                <a
                  href={downloadAttachment.url}
                  download={downloadAttachment.filename}
                  className="fl-share-chip"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Télécharger (.vlk)</span>
                </a>
              )}

              {advancedActions}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
