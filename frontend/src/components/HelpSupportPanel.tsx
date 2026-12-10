import {
  Archive,
  HelpCircle,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Users
} from 'lucide-react';
import { CONTACT_INFO } from '../data/landingContent';
import type { WorkspaceTabId } from '../data/workspaceNavigation';

interface HelpSupportPanelProps {
  onNavigateTab: (tab: WorkspaceTabId) => void;
}

const ESSENTIALS: ReadonlyArray<{
  num: string;
  title: string;
  summary: string;
  target: WorkspaceTabId;
  icon: 'users' | 'lock' | 'archive';
}> = [
  {
    num: '01',
    title: 'Ajouter un contact',
    summary: 'Scannez son QR Code ou collez sa carte, puis vérifiez le code SAS.',
    target: 'contacts',
    icon: 'users'
  },
  {
    num: '02',
    title: 'Chiffrer & Déchiffrer',
    summary: 'Scellez vos messages ou fichiers (.vlk) et ouvrez-les en un clic.',
    target: 'chiffrer',
    icon: 'lock'
  },
  {
    num: '03',
    title: 'Coffre & Récupération',
    summary: 'Retrouvez vos archives locales et gardez votre code de secours hors ligne.',
    target: 'coffre',
    icon: 'archive'
  }
];

function renderEssentialIcon(icon: 'users' | 'lock' | 'archive') {
  switch (icon) {
    case 'users':
      return <Users className="w-4 h-4" aria-hidden="true" />;
    case 'lock':
      return <Lock className="w-4 h-4" aria-hidden="true" />;
    case 'archive':
      return <Archive className="w-4 h-4" aria-hidden="true" />;
  }
}

export function HelpSupportPanel({ onNavigateTab }: HelpSupportPanelProps) {
  return (
    <div className="ws-tab-grid">
      <section className="ws-tab-card" aria-label="Guide essentiel">
        <header className="ws-tab-card-head">
          <span className="ws-tab-card-icon" aria-hidden="true">
            <HelpCircle className="w-4 h-4" />
          </span>
          <div className="ws-tab-card-title">
            <h3>L’essentiel en 3 étapes</h3>
            <p>Prise en main rapide</p>
          </div>
        </header>

        <div className="ws-tab-card-body">
          <div className="ws-settings-list">
            {ESSENTIALS.map(item => (
              <button
                key={item.num}
                type="button"
                onClick={() => onNavigateTab(item.target)}
                className="ws-setting-line ws-help-step-btn"
              >
                <span className="ws-help-num" aria-hidden="true">{item.num}</span>
                <div className="ws-setting-copy">
                  <strong>{item.title}</strong>
                  <p>{item.summary}</p>
                </div>
                <span className="ws-setting-row-icon" aria-hidden="true">
                  {renderEssentialIcon(item.icon)}
                </span>
              </button>
            ))}
          </div>

          <div className="fl-help-rules">
            <div className="fl-help-rules-head">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <strong>Sécurité locale</strong>
            </div>
            <p className="fl-help-rule-line">
              Vos clés privées ne quittent jamais cet appareil : ne partagez jamais votre phrase secrète.
            </p>
          </div>
        </div>
      </section>

      <aside className="ws-tab-card" aria-label="Assistance directe">
        <header className="ws-tab-card-head">
          <span className="ws-tab-card-icon" aria-hidden="true">
            <Mail className="w-4 h-4" />
          </span>
          <div className="ws-tab-card-title">
            <h3>Assistance directe</h3>
            <p>Coordonnées FASOLOCK</p>
          </div>
        </header>

        <div className="ws-tab-card-body">
          <div className="ws-settings-list">
            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><MapPin className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Localisation</strong>
                <p>{CONTACT_INFO.address}</p>
              </div>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><Phone className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Téléphone</strong>
                <p>{CONTACT_INFO.phoneDisplay}</p>
              </div>
              <a href={CONTACT_INFO.phoneHref} className="ws-action-dark-btn">
                <Phone className="w-4 h-4" aria-hidden="true" />
                <span>Appeler</span>
              </a>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><Mail className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>E-mail</strong>
                <p>{CONTACT_INFO.email}</p>
              </div>
              <a href={CONTACT_INFO.emailHref} className="ws-inline-btn is-tall">
                <Mail className="w-4 h-4" aria-hidden="true" />
                <span>Écrire</span>
              </a>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
