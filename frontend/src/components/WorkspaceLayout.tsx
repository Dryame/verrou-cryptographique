import React, { useEffect } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  Home,
  Lock,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Unlock,
  Users,
  X
} from 'lucide-react';
import {
  WORKSPACE_NAV_SECTIONS,
  WORKSPACE_TAB_CONFIG,
  type WorkspaceTabId
} from '../data/workspaceNavigation';
import { FasoLockLogo } from './BrandChrome';

export { WORKSPACE_TAB_CONFIG, type WorkspaceCoreTabId, type WorkspaceTabId } from '../data/workspaceNavigation';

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

interface WorkspaceTabShellProps {
  tab: WorkspaceTabId;
  headerMeta?: string;
  headerAction?: React.ReactNode;
  displayName: string;
  profilePhoto: string | null;
  isSidebarOpen: boolean;
  onOpenSidebar: () => void;
  onCloseSidebar: () => void;
  onNavigateTab: (tab: WorkspaceTabId) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const MOBILE_BOTTOM_TABS: readonly WorkspaceTabId[] = [
  'chiffrer',
  'dechiffrer',
  'contacts',
  'coffre',
  'parametres'
];

export function WorkspaceTabShell({
  tab,
  headerMeta,
  headerAction,
  displayName,
  profilePhoto,
  isSidebarOpen,
  onOpenSidebar,
  onCloseSidebar,
  onNavigateTab,
  onOpenProfile,
  onLogout,
  children
}: WorkspaceTabShellProps) {
  const cfg = WORKSPACE_TAB_CONFIG[tab];
  const headingId = `ws-page-title-${tab}`;
  const avatarInitial = displayName.trim().charAt(0).toUpperCase() || 'U';

  useEffect(() => {
    document.body.classList.toggle('has-sidebar-open', isSidebarOpen);
    return () => {
      document.body.classList.remove('has-sidebar-open');
    };
  }, [isSidebarOpen]);

  useEffect(() => {
    if (!isSidebarOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSidebarOpen, onCloseSidebar]);

  const handleSelectTab = (nextTab: WorkspaceTabId) => {
    onNavigateTab(nextTab);
    onCloseSidebar();
  };

  return (
    <div className="ws-shell">
      {isSidebarOpen && (
        <div
          className="ws-sidebar-backdrop"
          onClick={onCloseSidebar}
          aria-hidden="true"
        />
      )}

      <aside
        id="ws-sidebar-drawer"
        className={`ws-sidebar${isSidebarOpen ? ' is-open' : ''}`}
        aria-label="Menu latéral de l’espace"
      >
        <div className="ws-sidebar-top">
          <div className="ws-sidebar-brand">
            <FasoLockLogo inverted />
            <span className="ws-sidebar-brand-sub">Souveraineté numérique</span>
          </div>
          <button
            type="button"
            className="ws-sidebar-close-btn"
            onClick={onCloseSidebar}
            aria-label="Fermer le menu latéral"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="ws-sidebar-nav" aria-label="Navigation principale">
          {WORKSPACE_NAV_SECTIONS.map(section => (
            <div key={section.id} className={`ws-sidebar-group ws-sidebar-group--${section.id}`}>
              <span className="ws-sidebar-section-label">{section.title}</span>
              {section.tabs.map(itemId => {
                const item = WORKSPACE_TAB_CONFIG[itemId];
                const isActive = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`ws-sidebar-item${isActive ? ' active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span className="ws-sidebar-item-icon">
                      {renderTabIcon(item.id, 'w-[18px] h-[18px]')}
                    </span>
                    <span className="ws-sidebar-item-copy">
                      <span className="ws-sidebar-item-label">{item.sidebarLabel}</span>
                    </span>
                    {isActive && <ChevronRight className="w-4 h-4 ws-sidebar-chevron" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <svg
          className="ws-sidebar-wave-art"
          viewBox="0 0 260 320"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M-10 155 C60 120 150 185 270 110 L270 330 L-10 330 Z"
            fill="rgba(16, 108, 56, 0.24)"
          />
          <path
            d="M-10 218 C75 240 165 180 270 205 L270 330 L-10 330 Z"
            fill="rgba(10, 72, 37, 0.34)"
          />
          <path
            d="M-10 272 C75 268 175 224 270 168 L270 184 C178 240 78 282 -10 286 Z"
            fill="#e8ad04"
            fillOpacity="0.88"
          />
        </svg>

        <div className="ws-sidebar-footer-stack">
          <div className="ws-sidebar-protection">
            <span className="ws-protection-badge" aria-hidden="true">
              <ShieldCheck className="w-[18px] h-[18px]" />
            </span>
            <div className="ws-protection-copy">
              <strong>Souveraineté locale</strong>
              <span>Protection 100 % sur cet appareil</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="ws-content-column">
        <div className="ws-topbar">
          <div className="ws-topbar-left">
            <button
              type="button"
              className="ws-menu-toggle"
              onClick={onOpenSidebar}
              aria-expanded={isSidebarOpen}
              aria-controls="ws-sidebar-drawer"
              aria-label={isSidebarOpen ? 'Fermer le menu latéral' : 'Ouvrir le menu latéral'}
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
              <span>Menu</span>
            </button>

            <nav className="ws-topbar-breadcrumb" aria-label="Fil d’Ariane">
              <Home className="w-3.5 h-3.5 ws-breadcrumb-home" aria-hidden="true" />
              <span className="ws-breadcrumb-root">FASOLOCK</span>
              <ChevronRight className="w-3.5 h-3.5 ws-breadcrumb-sep" aria-hidden="true" />
              <span className="ws-breadcrumb-current">{cfg.navLabel}</span>
            </nav>
          </div>

          <div className="ws-topbar-actions">
            <button
              type="button"
              className="ws-user-pill"
              onClick={onOpenProfile}
              title="Gérer mon profil et ma photo"
            >
              <span className="ws-topbar-avatar" aria-hidden={!profilePhoto}>
                {profilePhoto ? (
                  <img src={profilePhoto} alt={displayName} className="ws-user-avatar-img" />
                ) : (
                  <span className="ws-user-avatar-initial">{avatarInitial}</span>
                )}
              </span>
              <span className="ws-user-pill-copy">
                <strong className="ws-user-pill-name">{displayName}</strong>
              </span>
              <ChevronDown className="w-3.5 h-3.5 ws-user-pill-chev" aria-hidden="true" />
            </button>
            <button type="button" onClick={onLogout} className="ws-logout-btn">
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Se déconnecter</span>
            </button>
          </div>
        </div>

        <section className="ws-workspace-page" aria-labelledby={headingId}>
          <svg
            className="ws-canvas-waves-bg"
            viewBox="0 0 1200 720"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M520 0 C565 185 745 270 1200 225 L1200 0 Z"
              fill="#e7f3ec"
              fillOpacity="0.65"
            />
            <path
              d="M680 720 C845 645 1030 650 1200 595 L1200 720 Z"
              fill="#dff0e6"
              fillOpacity="0.72"
            />
          </svg>

          <header className="ws-page-head">
            <div className="ws-page-head-main">
              <div className="ws-page-head-badge" aria-hidden="true">
                {renderTabIcon(tab, 'w-[22px] h-[22px]')}
              </div>
              <div className="ws-page-head-copy">
                <h2 id={headingId}>{cfg.cardTitle}</h2>
                <p>{cfg.cardSubtitle}</p>
              </div>
            </div>
            {(headerAction || headerMeta) && (
              <div className="ws-page-head-meta">
                {headerAction ?? (
                  <span className="ws-header-meta">
                    {tab === 'chiffrer' && <ShieldCheck className="w-4 h-4" aria-hidden="true" />}
                    {tab === 'contacts' && <Users className="w-4 h-4" aria-hidden="true" />}
                    <span>{headerMeta}</span>
                  </span>
                )}
              </div>
            )}
          </header>

          <div className="ws-page-body">{children}</div>

          <footer className="ws-dashboard-footer" aria-label="Pied de page de l’espace">
            <div className="ws-dashboard-footer-brand">
              <ShieldCheck className="w-4 h-4 ws-footer-shield" aria-hidden="true" />
              <span>FASOLOCK · Protection locale &amp; confidentialité totale</span>
            </div>
            <div className="ws-dashboard-footer-meta">
              <span>© 2026 FASOLOCK</span>
              <span aria-hidden="true">·</span>
              <span>Souveraineté numérique</span>
            </div>
          </footer>
        </section>
      </div>

      <nav className="ws-mobile-bottom-nav" aria-label="Navigation rapide mobile">
        {MOBILE_BOTTOM_TABS.map(itemId => {
          const item = WORKSPACE_TAB_CONFIG[itemId];
          const isActive = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`ws-mobile-nav-btn${isActive ? ' active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
            >
              <span className="ws-mobile-nav-icon" aria-hidden="true">
                {renderTabIcon(item.id, 'w-[18px] h-[18px]')}
              </span>
              <span className="ws-mobile-nav-label">{item.sidebarLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
