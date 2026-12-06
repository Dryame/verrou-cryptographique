import React from 'react';
import {
  Archive,
  CheckCircle2,
  ChevronRight,
  FileCheck2,
  KeyRound,
  Lock,
  ShieldCheck,
  Unlock,
  Users
} from 'lucide-react';
import { publicAsset } from '../data/landingContent';

export type WorkspaceTabId = 'chiffrer' | 'dechiffrer' | 'contacts' | 'coffre';

interface WorkspaceTabConfig {
  id: WorkspaceTabId;
  imagePath: string;
  sideKicker: string;
  sideTitleLine1: string;
  sideTitleLine2: string;
  sideLead: string;
  sidePoints: readonly string[];
  sideCtaLabel: string;
  sideTargetTab: WorkspaceTabId;
  cardTitle: string;
  cardSubtitle: string;
  assuranceTitle: string;
  assuranceDescription: string;
}

export const WORKSPACE_TAB_CONFIG: Record<WorkspaceTabId, WorkspaceTabConfig> = {
  chiffrer: {
    id: 'chiffrer',
    imagePath: publicAsset('images/chiffrement.png'),
    sideKicker: 'Chiffrement de bout en bout',
    sideTitleLine1: 'Vos messages,',
    sideTitleLine2: 'votre confidentialité',
    sideLead:
      'Chiffrez vos textes et documents directement dans votre navigateur et protégez vos échanges avec FasoLock.',
    sidePoints: [
      'Sécurité maximale',
      'Confidentialité garantie',
      'Souveraineté numérique'
    ],
    sideCtaLabel: 'Gérer mes contacts',
    sideTargetTab: 'contacts',
    cardTitle: 'Chiffrer un message',
    cardSubtitle: 'Saisissez votre message et choisissez un destinataire pour le chiffrer.',
    assuranceTitle: 'FasoLock assure la sécurité de vos données',
    assuranceDescription:
      'Vos informations restent chiffrées localement avant tout envoi.'
  },
  dechiffrer: {
    id: 'dechiffrer',
    imagePath: publicAsset('images/dechiffrement.png'),
    sideKicker: 'Vérification et ouverture',
    sideTitleLine1: 'Déchiffrement',
    sideTitleLine2: 'Instantané et Sécurisé',
    sideLead:
      'Récupérez vos messages et fichiers .vlk en toute confiance grâce au contrôle cryptographique local.',
    sidePoints: [
      'Rapide',
      'Fiable',
      'Sécurisé'
    ],
    sideCtaLabel: 'Ouvrir le coffre',
    sideTargetTab: 'coffre',
    cardTitle: 'Déchiffrer un message',
    cardSubtitle: 'Importez un fichier .vlk ou collez le message chiffré pour le déchiffrer.',
    assuranceTitle: 'Accédez à vos messages en toute sécurité',
    assuranceDescription:
      'Chaque cryptogramme est authentifié par signature Ed25519 avant ouverture.'
  },
  contacts: {
    id: 'contacts',
    imagePath: publicAsset('images/contacts.png'),
    sideKicker: 'Annuaire de confiance',
    sideTitleLine1: 'Gérez en toute sérénité',
    sideTitleLine2: 'vos contacts vérifiés',
    sideLead:
      'Partagez votre carte publique VERROU et contrôlez l’empreinte SAS de chaque correspondant.',
    sidePoints: [
      'Vérification par code SAS',
      'Contrôle de révocation actif',
      'Code de récupération local'
    ],
    sideCtaLabel: 'Chiffrer un message',
    sideTargetTab: 'chiffrer',
    cardTitle: 'Carnet de contacts',
    cardSubtitle: 'Partagez votre clé publique et validez celles de vos correspondants.',
    assuranceTitle: 'Des échanges vérifiés sans intermédiaire',
    assuranceDescription:
      'Le code SAS garantit que la clé publique appartient bien à votre interlocuteur.'
  },
  coffre: {
    id: 'coffre',
    imagePath: publicAsset('images/coffre.png'),
    sideKicker: 'Stockage local chiffré',
    sideTitleLine1: 'Votre coffre',
    sideTitleLine2: 'd’archives sécurisé',
    sideLead:
      'Conservez uniquement vos cryptogrammes scellés localement et rechargez-les à la demande.',
    sidePoints: [
      'Aucune donnée en clair stockée',
      'Réouverture en un clic',
      'Lié à votre empreinte locale'
    ],
    sideCtaLabel: 'Déchiffrer un message',
    sideTargetTab: 'dechiffrer',
    cardTitle: 'Mes copies chiffrées',
    cardSubtitle: 'Seuls les cryptogrammes authentifiés sont conservés dans votre navigateur.',
    assuranceTitle: 'Archivage chiffré hors serveur',
    assuranceDescription:
      'Vos archives restent scellées localement sous votre seule autorité.'
  }
};

function renderHeaderIcon(tab: WorkspaceTabId) {
  switch (tab) {
    case 'chiffrer':
      return <Lock className="w-6 h-6" aria-hidden="true" />;
    case 'dechiffrer':
      return <Unlock className="w-6 h-6" aria-hidden="true" />;
    case 'contacts':
      return <Users className="w-6 h-6" aria-hidden="true" />;
    case 'coffre':
      return <Archive className="w-6 h-6" aria-hidden="true" />;
  }
}

function renderAssuranceIcon(tab: WorkspaceTabId) {
  switch (tab) {
    case 'chiffrer':
      return <ShieldCheck className="w-10 h-10" aria-hidden="true" />;
    case 'dechiffrer':
      return <FileCheck2 className="w-10 h-10" aria-hidden="true" />;
    case 'contacts':
      return <KeyRound className="w-10 h-10" aria-hidden="true" />;
    case 'coffre':
      return <Archive className="w-10 h-10" aria-hidden="true" />;
  }
}

interface WorkspaceTabShellProps {
  tab: WorkspaceTabId;
  headerMeta?: string;
  onNavigateTab: (tab: WorkspaceTabId) => void;
  children: React.ReactNode;
}

export function WorkspaceTabShell({
  tab,
  headerMeta,
  onNavigateTab,
  children
}: WorkspaceTabShellProps) {
  const cfg = WORKSPACE_TAB_CONFIG[tab];
  const headingId = `ws-card-title-${tab}`;

  return (
    <div className="ws-grid">
      <aside className={`ws-side-panel is-${tab}`}>
        <div className="ws-hud-stage">
          <div className="ws-hud-photo-wrap" aria-hidden="true">
            <img
              src={cfg.imagePath}
              alt=""
              className={`ws-hud-photo is-${tab}`}
              referrerPolicy="no-referrer"
            />
          </div>

          <svg
            className="ws-hud-rings"
            viewBox="0 0 280 280"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <filter id={`hud-glow-${tab}`} x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="4.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <g className="ws-hud-orbit-slow">
              <circle
                cx="140"
                cy="140"
                r="128"
                stroke="#26f0ff"
                strokeOpacity="0.46"
                strokeWidth="1.25"
                strokeDasharray="118 48 64 52 94 40"
              />
              <g filter={`url(#hud-glow-${tab})`}>
                <path
                  d="M 229 51 A 126 126 0 0 1 254 89"
                  stroke="#32f5ff"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                />
                <path
                  d="M 218 238 A 126 126 0 0 1 174 261"
                  stroke="#32f5ff"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                />
                <path
                  d="M 18 171 A 126 126 0 0 1 16 124"
                  stroke="#32f5ff"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                />
              </g>
            </g>

            <circle cx="140" cy="140" r="112" stroke="#188fa3" strokeOpacity="0.32" strokeWidth="5" />
            <circle
              cx="140"
              cy="140"
              r="104"
              stroke="#26f0ff"
              strokeOpacity="0.44"
              strokeWidth="1.4"
              strokeDasharray="165 28 95 24"
            />
            <circle cx="140" cy="140" r="96" stroke="#188fa3" strokeOpacity="0.28" strokeWidth="1" />
          </svg>

          <div className="ws-hud-core-copy">
            <span className="ws-hud-badge" aria-hidden="true">
              {renderHeaderIcon(tab)}
            </span>
            <span className="ws-side-kicker">{cfg.sideKicker}</span>
            <h1>
              {cfg.sideTitleLine1}
              <span>{cfg.sideTitleLine2}</span>
            </h1>
          </div>
        </div>

        <div className="ws-side-content">
          <p className="ws-side-lead">{cfg.sideLead}</p>
          <ul className="ws-side-points">
            {cfg.sidePoints.map(point => (
              <li key={point}>
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="fl-btn-gold ws-side-action"
            onClick={() => onNavigateTab(cfg.sideTargetTab)}
          >
            <span>{cfg.sideCtaLabel}</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </aside>

      <section className="ws-card" aria-labelledby={headingId}>
        <header className="ws-card-header">
          <div className="ws-card-title-group">
            <div className="ws-card-icon">{renderHeaderIcon(tab)}</div>
            <div>
              <h2 id={headingId}>{cfg.cardTitle}</h2>
              <p>{cfg.cardSubtitle}</p>
            </div>
          </div>
          <div className="ws-card-header-right">
            {headerMeta && <span className="ws-header-meta">{headerMeta}</span>}
            <span className="ws-header-accent" aria-hidden="true" />
          </div>
        </header>

        <div className="ws-card-body-split">
          <div className="ws-form-flow">{children}</div>

          <aside className="ws-assurance-card" aria-label={cfg.assuranceTitle}>
            <div className="ws-assurance-badge">{renderAssuranceIcon(tab)}</div>
            <div className="ws-assurance-copy">
              <h3>{cfg.assuranceTitle}</h3>
              <p>{cfg.assuranceDescription}</p>
            </div>
            <div className="ws-assurance-rule" aria-hidden="true" />
            <div className="ws-assurance-wave" aria-hidden="true" />
          </aside>
        </div>
      </section>
    </div>
  );
}
