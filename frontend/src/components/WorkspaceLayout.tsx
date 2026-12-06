import React from 'react';
import {
  Archive,
  Check,
  ChevronRight,
  HelpCircle,
  KeyRound,
  Lightbulb,
  Lock,
  Settings,
  ShieldCheck,
  Unlock,
  Users
} from 'lucide-react';
import { publicAsset } from '../data/landingContent';
import { FasoLockLogo } from './BrandChrome';

export type WorkspaceCoreTabId = 'chiffrer' | 'dechiffrer' | 'contacts' | 'coffre';
export type WorkspaceTabId = WorkspaceCoreTabId | 'parametres' | 'aide';

interface WorkspaceTabConfig {
  id: WorkspaceTabId;
  navLabel: string;
  imagePath: string;
  cardTitle: string;
  cardSubtitle: string;
  whyTitle: string;
  whyLead: string;
  whyPoints: readonly string[];
}

export const WORKSPACE_TAB_CONFIG: Record<WorkspaceTabId, WorkspaceTabConfig> = {
  chiffrer: {
    id: 'chiffrer',
    navLabel: 'Chiffrement',
    imagePath: publicAsset('images/chiffrement.png'),
    cardTitle: 'Chiffrer un message',
    cardSubtitle: 'Saisissez votre message et choisissez un destinataire pour le chiffrer.',
    whyTitle: 'Pourquoi chiffrer ?',
    whyLead: 'Le chiffrement protège vos messages et fichiers contre tout accès non autorisé.',
    whyPoints: [
      'Confidentialité garantie',
      'Échange sécurisé',
      'Souveraineté numérique'
    ]
  },
  dechiffrer: {
    id: 'dechiffrer',
    navLabel: 'Déchiffrement',
    imagePath: publicAsset('images/dechiffrement.png'),
    cardTitle: 'Déchiffrer un message',
    cardSubtitle: 'Importez un fichier .vlk ou collez le message chiffré pour le déchiffrer.',
    whyTitle: 'Pourquoi vérifier ?',
    whyLead: 'Chaque contenu est authentifié localement par signature Ed25519 avant toute lecture.',
    whyPoints: [
      'Ouverture instantanée',
      'Authenticité contrôlée',
      'Aucune trace serveur'
    ]
  },
  contacts: {
    id: 'contacts',
    navLabel: 'Contacts',
    imagePath: publicAsset('images/contacts.png'),
    cardTitle: 'Carnet de contacts',
    cardSubtitle: 'Partagez votre clé publique et validez l’empreinte de vos correspondants.',
    whyTitle: 'Pourquoi valider ?',
    whyLead: 'Le code SAS garantit que la clé publique appartient réellement à votre interlocuteur.',
    whyPoints: [
      'Identités vérifiées SAS',
      'Contrôle de révocation',
      'Échanges sans intermédiaire'
    ]
  },
  coffre: {
    id: 'coffre',
    navLabel: 'Coffre sécurisé',
    imagePath: publicAsset('images/coffre.png'),
    cardTitle: 'Coffre d’archives',
    cardSubtitle: 'Conservez et rouvrez vos cryptogrammes scellés localement dans votre navigateur.',
    whyTitle: 'Pourquoi le coffre ?',
    whyLead: 'Seuls vos cryptogrammes authentifiés restent stockés localement sous votre contrôle.',
    whyPoints: [
      'Aucune donnée en clair',
      'Réouverture en un clic',
      'Lié à votre empreinte'
    ]
  },
  parametres: {
    id: 'parametres',
    navLabel: 'Paramètres',
    imagePath: publicAsset('images/profil.png'),
    cardTitle: 'Paramètres de sécurité',
    cardSubtitle: 'Consultez votre identité locale et préparez vos préférences de sécurité.',
    whyTitle: 'Souveraineté locale',
    whyLead: 'Vos clés privées Argon2id et Ed25519 restent exclusivement dérivées sur votre appareil.',
    whyPoints: [
      'Clés locales chiffrées',
      'Révocation hors ligne',
      'Configuration modulable'
    ]
  },
  aide: {
    id: 'aide',
    navLabel: 'Aide & Support',
    imagePath: publicAsset('images/accueil.png'),
    cardTitle: 'Aide & Support',
    cardSubtitle: 'Bonnes pratiques et repères essentiels pour vos échanges chiffrés FASOLOCK.',
    whyTitle: 'Accompagnement sûr',
    whyLead: 'Retrouvez les étapes clés pour protéger, partager et révoquer vos accès en autonomie.',
    whyPoints: [
      'Échanges guidés en 3 étapes',
      'Vérification SAS simplifiée',
      'Support prêt à configurer'
    ]
  }
};

const SIDEBAR_ITEMS: ReadonlyArray<{ id: WorkspaceTabId; label: string; group: 'main' | 'utility' }> = [
  { id: 'chiffrer', label: 'Chiffrer', group: 'main' },
  { id: 'dechiffrer', label: 'Déchiffrer', group: 'main' },
  { id: 'contacts', label: 'Contacts', group: 'main' },
  { id: 'coffre', label: 'Coffre', group: 'main' },
  { id: 'parametres', label: 'Paramètres', group: 'utility' },
  { id: 'aide', label: 'Aide & Support', group: 'utility' }
];

function renderTabIcon(tab: WorkspaceTabId, className = 'w-5 h-5') {
  switch (tab) {
    case 'chiffrer':
      return <Lock className={className} aria-hidden="true" />;
    case 'dechiffrer':
      return <Unlock className={className} aria-hidden="true" />;
    case 'contacts':
      return <Users className={className} aria-hidden="true" />;
    case 'coffre':
      return <Archive className={className} aria-hidden="true" />;
    case 'parametres':
      return <Settings className={className} aria-hidden="true" />;
    case 'aide':
      return <HelpCircle className={className} aria-hidden="true" />;
  }
}

function handleWorkspaceImageFallback(event: React.SyntheticEvent<HTMLImageElement>) {
  const target = event.currentTarget;
  if (!target.dataset.fallbackApplied) {
    target.dataset.fallbackApplied = '1';
    target.src = publicAsset('images/accueil.png');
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
  const mainItems = SIDEBAR_ITEMS.filter(item => item.group === 'main');
  const utilityItems = SIDEBAR_ITEMS.filter(item => item.group === 'utility');

  return (
    <div className="ws-shell">
      <aside className="ws-sidebar" aria-label="Menu latéral de l’espace">
        <div className="ws-sidebar-brand">
          <FasoLockLogo inverted />
        </div>

        <nav className="ws-sidebar-nav">
          <div className="ws-sidebar-group">
            <span className="ws-sidebar-section-label">Espace cryptographique</span>
            {mainItems.map(item => {
              const isActive = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigateTab(item.id)}
                  className={`ws-sidebar-item${isActive ? ' active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <span className="ws-sidebar-item-icon">{renderTabIcon(item.id, 'w-4 h-4')}</span>
                  <span className="ws-sidebar-item-label">{item.label}</span>
                  {isActive && <ChevronRight className="w-4 h-4 ws-sidebar-chevron" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <div className="ws-sidebar-divider" aria-hidden="true" />

          <div className="ws-sidebar-group">
            <span className="ws-sidebar-section-label">Système & aide</span>
            {utilityItems.map(item => {
              const isActive = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigateTab(item.id)}
                  className={`ws-sidebar-item${isActive ? ' active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <span className="ws-sidebar-item-icon">{renderTabIcon(item.id, 'w-4 h-4')}</span>
                  <span className="ws-sidebar-item-label">{item.label}</span>
                  {isActive && <ChevronRight className="w-4 h-4 ws-sidebar-chevron" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="ws-sidebar-protection">
          <span className="ws-protection-badge" aria-hidden="true">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div className="ws-protection-copy">
            <strong>Protection active</strong>
            <span>Vos données sont en sécurité</span>
          </div>
        </div>

        <svg className="ws-sidebar-wave" viewBox="0 0 260 64" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 10C65 10 112 46 218 64H0V10Z" fill="#0e6f3b" opacity="0.92" />
          <path d="M0 10C72 16 118 48 196 64H168C98 48 58 24 0 20V10Z" fill="#f2b705" />
        </svg>
      </aside>

      <div className="ws-stage">
        <section className="ws-center-card" aria-labelledby={headingId}>
          <header className="ws-card-header">
            <div className="ws-card-title-group">
              <div className="ws-card-icon">{renderTabIcon(tab, 'w-6 h-6')}</div>
              <div>
                <h2 id={headingId}>{cfg.cardTitle}</h2>
                <p>{cfg.cardSubtitle}</p>
              </div>
            </div>
            {headerMeta && (
              <div className="ws-card-header-right">
                <span className="ws-header-meta">{headerMeta}</span>
              </div>
            )}
          </header>

          <div className="ws-form-flow">{children}</div>
        </section>

        <aside className={`ws-info-card is-${tab}`} aria-label={cfg.whyTitle}>
          <div className="ws-info-artwork">
            <img
              src={cfg.imagePath}
              alt={cfg.cardTitle}
              className={`ws-info-photo is-${tab}`}
              referrerPolicy="no-referrer"
              onError={handleWorkspaceImageFallback}
            />
          </div>

          <div className="ws-why-box">
            <div className="ws-why-header">
              <span className="ws-why-bulb" aria-hidden="true">
                {tab === 'parametres'
                  ? <KeyRound className="w-5 h-5" />
                  : <Lightbulb className="w-5 h-5" />}
              </span>
              <h3>{cfg.whyTitle}</h3>
            </div>
            <p className="ws-why-lead">{cfg.whyLead}</p>
            <ul className="ws-why-points">
              {cfg.whyPoints.map(point => (
                <li key={point}>
                  <span className="ws-why-check" aria-hidden="true">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <svg className="ws-info-wave" viewBox="0 0 380 86" preserveAspectRatio="none" aria-hidden="true">
            <path d="M120 86C205 62 276 22 380 8V86H120Z" fill="#094f2a" />
            <path d="M120 86C215 68 292 26 380 8V24C302 40 232 76 154 86H120Z" fill="#f2b705" />
          </svg>
        </aside>
      </div>
    </div>
  );
}
