import {
  Archive,
  ChevronRight,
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
    summary: 'QR Code ou lien d’invitation, puis validation du code personnel.',
    target: 'contacts',
    icon: 'users'
  },
  {
    num: '02',
    title: 'Chiffrer & Déchiffrer',
    summary: 'Messages et documents protégés directement sur votre appareil.',
    target: 'chiffrer',
    icon: 'lock'
  },
  {
    num: '03',
    title: 'Coffre & Sauvegarde 24 mots',
    summary: 'Archives locales et phrase de secours dans Paramètres.',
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
    <div className="ws-tab-grid ws-tab-grid--help">
      <section className="ws-tab-card" aria-label="Guide essentiel">
        <header className="ws-tab-card-head">
          <span className="ws-tab-card-icon" aria-hidden="true">
            <HelpCircle className="w-4 h-4" />
          </span>
          <div className="ws-tab-card-title">
            <h3>Prise en main rapide</h3>
            <p>L’essentiel en 3 gestes</p>
          </div>
        </header>

        <div className="ws-tab-card-body">
          <div className="ws-settings-list is-clean-rows">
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
                <span className="ws-help-row-trailing" aria-hidden="true">
                  {renderEssentialIcon(item.icon)}
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>
            ))}
          </div>

          <div className="fl-help-security-note">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Confidentialité totale : ne partagez jamais votre phrase secrète ni vos 24 mots.</span>
          </div>
        </div>
      </section>

      <aside className="ws-tab-card" aria-label="Contacter l’équipe FASOLOCK">
        <header className="ws-tab-card-head">
          <span className="ws-tab-card-icon" aria-hidden="true">
            <Mail className="w-4 h-4" />
          </span>
          <div className="ws-tab-card-title">
            <h3>Assistance directe</h3>
            <p>Équipe FASOLOCK</p>
          </div>
        </header>

        <div className="ws-tab-card-body">
          <div className="ws-settings-list is-clean-rows">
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

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><MapPin className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Siège</strong>
                <p>{CONTACT_INFO.address}</p>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
