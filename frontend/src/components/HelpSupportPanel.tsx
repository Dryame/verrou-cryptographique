import {
  Archive,
  ChevronRight,
  ExternalLink,
  HelpCircle,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Unlock,
  Users
} from 'lucide-react';
import { CONTACT_INFO } from '../data/landingContent';
import type { WorkspaceTabId } from '../data/workspaceNavigation';

interface HelpSupportPanelProps {
  onNavigateTab: (tab: WorkspaceTabId) => void;
}

const GUIDE_STEPS: ReadonlyArray<{
  num: string;
  title: string;
  summary: string;
  target: WorkspaceTabId;
  actionLabel: string;
  icon: 'users' | 'lock' | 'unlock' | 'archive';
}> = [
  {
    num: '01',
    title: 'Échanger vos contacts',
    summary: 'Partagez votre lien ou scannez le QR Code de votre correspondant, puis confirmez le code SAS.',
    target: 'contacts',
    actionLabel: 'Contacts',
    icon: 'users'
  },
  {
    num: '02',
    title: 'Sceller un message ou document',
    summary: 'Choisissez le destinataire, saisissez votre message ou joignez un fichier puis partagez le lien ou le fichier .vlk.',
    target: 'chiffrer',
    actionLabel: 'Chiffrer',
    icon: 'lock'
  },
  {
    num: '03',
    title: 'Ouvrir et vérifier une enveloppe',
    summary: 'Importez le .vlk ou ouvrez le lien reçu : l’émetteur et le récepteur sont authentifiés avant toute lecture.',
    target: 'dechiffrer',
    actionLabel: 'Déchiffrer',
    icon: 'unlock'
  },
  {
    num: '04',
    title: 'Archiver et protéger votre accès',
    summary: 'Retrouvez vos échanges classés dans le Coffre et conservez votre code VLK-RECOVERY-V1 hors ligne.',
    target: 'coffre',
    actionLabel: 'Coffre',
    icon: 'archive'
  }
];

function renderStepIcon(icon: 'users' | 'lock' | 'unlock' | 'archive') {
  switch (icon) {
    case 'users':
      return <Users className="w-4 h-4" aria-hidden="true" />;
    case 'lock':
      return <Lock className="w-4 h-4" aria-hidden="true" />;
    case 'unlock':
      return <Unlock className="w-4 h-4" aria-hidden="true" />;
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
            <h3>Prise en main rapide</h3>
            <p>L’essentiel pour échanger sans jargon</p>
          </div>
        </header>

        <div className="ws-tab-card-body">
          <div className="ws-settings-list">
            {GUIDE_STEPS.map(step => (
              <div key={step.num} className="ws-setting-line">
                <span className="ws-help-num" aria-hidden="true">{step.num}</span>
                <div className="ws-setting-copy">
                  <strong>{step.title}</strong>
                  <p>{step.summary}</p>
                </div>
                <button
                  type="button"
                  className="ws-inline-btn"
                  onClick={() => onNavigateTab(step.target)}
                >
                  {renderStepIcon(step.icon)}
                  <span>{step.actionLabel}</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <div className="fl-help-rules">
            <div className="fl-help-rules-head">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <strong>Règles d’or de sécurité</strong>
            </div>
            <ul>
              <li>Vos clés privées restent sur cet appareil : ne partagez jamais votre phrase secrète.</li>
              <li>Comparez de vive voix les 6 chiffres SAS lors du premier ajout d’un contact.</li>
              <li>En cas de perte d’appareil, utilisez votre code de récupération dans Paramètres pour révoquer l’identité.</li>
            </ul>
          </div>
        </div>
      </section>

      <aside className="ws-tab-card" aria-label="Support direct FASOLOCK">
        <header className="ws-tab-card-head">
          <span className="ws-tab-card-icon" aria-hidden="true">
            <Mail className="w-4 h-4" />
          </span>
          <div className="ws-tab-card-title">
            <h3>Assistance directe</h3>
            <p>Coordonnées officielles FASOLOCK</p>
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
              <span className="ws-tab-pill">Burkina Faso</span>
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

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><ExternalLink className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>LinkedIn</strong>
                <p>{CONTACT_INFO.linkedinLabel}</p>
              </div>
              <a
                href={CONTACT_INFO.linkedinHref}
                target="_blank"
                rel="noopener noreferrer"
                className="ws-inline-btn is-tall"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>Ouvrir</span>
              </a>
            </div>
          </div>

          <p className="ws-setting-hint">
            L’équipe FASOLOCK ne vous demandera jamais votre phrase secrète ni vos clés privées.
          </p>
        </div>
      </aside>
    </div>
  );
}
