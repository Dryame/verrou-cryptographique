import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { FOOTER_RESOURCE_LINKS, publicAsset } from '../data/landingContent';

const LOGO_CANDIDATES = [
  '/assets/aistudio/Logo_87a41d28.png',
  publicAsset('images/Logo.png'),
  publicAsset('Logo.png')
] as const;

export function FasoLockLogo({ inverted = false }: { inverted?: boolean }) {
  const [srcIndex, setSrcIndex] = useState(0);
  const currentSrc = LOGO_CANDIDATES[srcIndex];

  return (
    <span className={`faso-logo ${inverted ? 'is-inverted' : ''}`}>
      {currentSrc ? (
        <img
          src={currentSrc}
          alt="FASOLOCK — Sécurité. Confiance. Souveraineté."
          className="faso-logo-img"
          onError={() => {
            setSrcIndex(prev => prev + 1);
          }}
        />
      ) : (
        <>
          <span className="faso-logo-mark" aria-hidden="true">
            <svg viewBox="0 0 36 40" fill="none">
              <path
                d="M18 2L4 8.2V19.1C4 28.4 9.9 36.1 18 38.5C26.1 36.1 32 28.4 32 19.1V8.2L18 2Z"
                fill="#0A4526"
                stroke="#F2B705"
                strokeWidth="2.4"
              />
              <rect x="12.5" y="17.5" width="11" height="9" rx="2" fill="#F2B705" />
              <path
                d="M14.5 17.5V14.8C14.5 12.9 16.1 11.4 18 11.4C19.9 11.4 21.5 12.9 21.5 14.8V17.5"
                stroke="#F2B705"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="18" cy="21.8" r="1.35" fill="#0A4526" />
            </svg>
          </span>
          <span className="faso-logo-wordmark">
            <span className="faso-word-faso">FASO</span>
            <span className="faso-word-lock">LOCK</span>
          </span>
        </>
      )}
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
            <a
              href="https://www.linkedin.com/in/yameogo-idrissa"
              target="_blank"
              rel="noopener noreferrer"
              title="LinkedIn — Idrissa Yameogo"
              aria-label="LinkedIn"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5.2 3.5a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6ZM3.7 8.5h3v11h-3v-11Zm4.9 0h2.9V10h.1a3.2 3.2 0 0 1 2.9-1.7c3.1 0 3.7 2 3.7 4.6v6.6h-3v-5.9c0-1.4 0-3.1-1.9-3.1s-2.1 1.5-2.1 3v6h-3v-11Z" />
              </svg>
            </a>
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

export function ShareOptions({
  onWhatsApp,
  onGmail
}: {
  onWhatsApp: () => void;
  onGmail: () => void;
}) {
  return (
    <div className="share-panel" aria-label="Canaux de partage">
      <span className="share-panel-label">Partager via</span>
      <div className="share-options">
        <button
          type="button"
          onClick={onWhatsApp}
          className="share-option-button whatsapp-share"
          aria-label="Partager sur WhatsApp"
          title="Envoyer via WhatsApp"
        >
          <span className="share-option-badge" aria-hidden="true">
            <WhatsAppLogo />
          </span>
          <span className="share-option-text">
            <strong>WhatsApp</strong>
            <small>Message instantané</small>
          </span>
          <ChevronRight className="w-4 h-4 share-option-arrow" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onGmail}
          className="share-option-button gmail-share"
          aria-label="Envoyer par Gmail"
          title="Envoyer via Gmail"
        >
          <span className="share-option-badge" aria-hidden="true">
            <GmailLogo />
          </span>
          <span className="share-option-text">
            <strong>Gmail</strong>
            <small>Courrier électronique</small>
          </span>
          <ChevronRight className="w-4 h-4 share-option-arrow" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
