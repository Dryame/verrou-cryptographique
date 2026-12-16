import React, { useId, useState } from 'react';
import { Check, Copy, Download, Link2, Share2 } from 'lucide-react';
import { FOOTER_RESOURCE_LINKS } from '../data/landingContent';

export function FasoLockLogo({
  inverted = false,
  size = 'md',
  className = ''
}: {
  inverted?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const goldGradId = `fl-logo-gold-${uid}`;
  const fasoFill = inverted ? '#FFFFFF' : '#084423';
  const subtitleFill = inverted ? '#F2F8F4' : '#123A24';
  const shieldFill = inverted ? '#042A16' : '#084423';

  return (
    <span className={`faso-logo faso-logo--${size}${inverted ? ' is-inverted' : ''}${className ? ` ${className}` : ''}`}>
      <svg
        viewBox="0 0 380 112"
        fill="none"
        className="faso-logo-svg"
        role="img"
        aria-label="FASOLOCK — Sécurité. Confiance. Souveraineté."
      >
        <defs>
          <linearGradient id={goldGradId} x1="194" y1="6" x2="368" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE169" />
            <stop offset="48%" stopColor="#F2B705" />
            <stop offset="100%" stopColor="#F7C93B" />
          </linearGradient>
        </defs>

        {/* FASO */}
        <g fill={fasoFill}>
          {/* F */}
          <path d="M12 8H47V18.5H23.5V28H42.5V37.5H23.5V58H12V8Z" />
          {/* A */}
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M65.5 8H78L94.5 58H82L78.6 46.5H64.9L61.5 58H49L65.5 8ZM71.75 20.5L67.4 36.8H76.1L71.75 20.5Z"
          />
          {/* S */}
          <path d="M134 18.8C130.2 11.4 122.4 7.4 113.8 7.4C102.4 7.4 95 13.6 95 22.4C95 30.8 101.6 34.8 113.2 37.6C121.8 39.7 124.8 41.5 124.8 44.8C124.8 48.2 120.8 50.2 114.8 50.2C108.4 50.2 103.8 47.6 100.6 43.2L93.4 50.4C98.4 56.6 106.2 59 115.6 59C128.2 59 136.4 52.4 136.4 43.4C136.4 34.6 129.6 30.6 117.2 27.6C109.2 25.7 106.4 24.2 106.4 21.2C106.4 18.2 109.6 16.2 114.6 16.2C119.4 16.2 123.2 18.2 125.6 22.2L134 18.8Z" />
          {/* O */}
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M165.5 7.4C180.2 7.4 191.5 18.5 191.5 33C191.5 47.5 180.2 58.6 165.5 58.6C150.8 58.6 139.5 47.5 139.5 33C139.5 18.5 150.8 7.4 165.5 7.4ZM165.5 18.8C157.5 18.8 151.6 24.8 151.6 33C151.6 41.2 157.5 47.2 165.5 47.2C173.5 47.2 179.4 41.2 179.4 33C179.4 24.8 173.5 18.8 165.5 18.8Z"
          />
        </g>

        {/* LOCK */}
        <g fill={`url(#${goldGradId})`}>
          {/* L */}
          <path d="M197 8H209V47H230V58H197V8Z" />
          {/* O with keyhole cutout */}
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M256.5 7.4C271.4 7.4 282.8 18.5 282.8 33C282.8 47.5 271.4 58.6 256.5 58.6C241.6 58.6 230.2 47.5 230.2 33C230.2 18.5 241.6 7.4 256.5 7.4ZM256.5 19.6C252.4 19.6 249.2 22.8 249.2 26.8C249.2 29.5 250.7 31.8 252.9 33L250.1 45.6H262.9L260.1 33C262.3 31.8 263.8 29.5 263.8 26.8C263.8 22.8 260.6 19.6 256.5 19.6Z"
          />
          {/* C */}
          <path d="M329.2 47.2C324.4 54.4 316.4 58.6 307 58.6C292.3 58.6 281.2 47.5 281.2 33C281.2 18.5 292.3 7.4 307 7.4C316.4 7.4 324.4 11.6 329.2 18.8L319.8 25.2C316.9 21 312.4 18.8 307.2 18.8C299 18.8 293.3 24.8 293.3 33C293.3 41.2 299 47.2 307.2 47.2C312.4 47.2 316.9 45 319.8 40.8L329.2 47.2Z" />
          {/* K */}
          <path d="M334 8H346V28.4L364 8H377.5L356.5 31.5L378.5 58H364.2L346 35.4V58H334V8Z" />
        </g>

        {/* Slogan */}
        <text
          x="195"
          y="79"
          textAnchor="middle"
          fill={subtitleFill}
          fontFamily="Manrope, system-ui, sans-serif"
          fontSize="16.2"
          fontWeight="600"
          letterSpacing="0.25"
        >
          Sécurité. Confiance. Souveraineté.
        </text>

        {/* Tapered gold divider + centered shield with gold star */}
        <line x1="62" y1="99" x2="176" y2="99" stroke="#F2B705" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="214" y1="99" x2="328" y2="99" stroke="#F2B705" strokeWidth="2.2" strokeLinecap="round" />
        <path
          d="M195 88.5L206 92.6V100.2C206 105.6 201.4 109.5 195 111.2C188.6 109.5 184 105.6 184 100.2V92.6L195 88.5Z"
          fill={shieldFill}
          stroke="#F2B705"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M195 93.8L196.7 97.4L200.6 97.9L197.8 100.7L198.5 104.6L195 102.7L191.5 104.6L192.2 100.7L189.4 97.9L193.3 97.4L195 93.8Z"
          fill="#F2B705"
        />
      </svg>
    </span>
  );
}

export function AppFooter() {
  return (
    <footer className="pro-footer faso-footer" id="contact">
      <div className="footer-reference-grid">
        <a className="footer-reference-brand" href="#accueil" aria-label="FASOLOCK Accueil">
          <FasoLockLogo inverted size="sm" />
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
  const hasAdvanced = Boolean(secondaryCopyText || advancedActions);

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
            <span>Partager</span>
          </button>
        ) : downloadAttachment ? (
          <a
            href={downloadAttachment.url}
            download={downloadAttachment.filename}
            className="fl-share-chip is-primary"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Télécharger</span>
          </a>
        ) : null}

        {isFilePrimary && canNativeShare && downloadAttachment && (
          <a
            href={downloadAttachment.url}
            download={downloadAttachment.filename}
            className="fl-share-chip"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Télécharger</span>
          </a>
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
            <span>{showAdvanced ? 'Masquer options' : 'Plus d’options'}</span>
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

              {advancedActions}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
