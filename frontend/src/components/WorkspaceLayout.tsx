import React, { useEffect } from 'react';
import {
  Archive,
  ChevronDown,
  ChevronRight,
  HelpCircle,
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
  WORKSPACE_CORE_TABS,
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
          {WORKSPACE_NAV_SECTIONS.map((section, sectionIndex) => (
            <React.Fragment key={section.id}>
              {sectionIndex > 0 && <div className="ws-sidebar-divider" aria-hidden="true" />}
              <div className={`ws-sidebar-group ws-sidebar-group--${section.id}`}>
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
                        {renderTabIcon(item.id, 'w-4 h-4')}
                      </span>
                      <span className="ws-sidebar-item-copy">
                        <span className="ws-sidebar-item-label">{item.sidebarLabel}</span>
                        {item.sidebarSublabel && (
                          <span className="ws-sidebar-item-sub">{item.sidebarSublabel}</span>
                        )}
                      </span>
                      {isActive && <ChevronRight className="w-4 h-4 ws-sidebar-chevron" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </React.Fragment>
          ))}
        </nav>

        <div className="ws-sidebar-footer-stack">
          <div className="ws-sidebar-protection">
            <span className="ws-protection-badge" aria-hidden="true">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div className="ws-protection-copy">
              <strong>Protection active</strong>
              <span>Vos données sont en sécurité</span>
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
                <small className="ws-user-pill-role">Mon profil</small>
              </span>
              <ChevronDown className="w-3.5 h-3.5 ws-user-pill-chev" aria-hidden="true" />
            </button>
            <button type="button" onClick={onLogout} className="ws-logout-btn">
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Se déconnecter</span>
            </button>
          </div>
        </div>

        <nav className="ws-mobile-quicknav" aria-label="Accès rapide aux onglets">
          {WORKSPACE_CORE_TABS.map(itemId => {
            const item = WORKSPACE_TAB_CONFIG[itemId];
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`ws-mobile-quicktab${isActive ? ' active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                {renderTabIcon(item.id, 'w-4 h-4')}
                <span>{item.sidebarLabel}</span>
              </button>
            );
          })}
        </nav>

        <section className="ws-workspace-page" aria-labelledby={headingId}>
          <header className="ws-page-head">
            <div className="ws-page-head-main">
              <div className="ws-page-head-badge" aria-hidden="true">
                {renderTabIcon(tab, 'w-6 h-6')}
              </div>
              <div className="ws-page-head-copy">
                <h2 id={headingId}>{cfg.cardTitle}</h2>
                <p>{cfg.cardSubtitle}</p>
              </div>
            </div>
            {(headerAction || headerMeta) && (
              <div className="ws-page-head-meta">
                {headerAction ?? <span className="ws-header-meta">{headerMeta}</span>}
              </div>
            )}
          </header>

          <div className="ws-page-body">{children}</div>

          <svg
            className="ws-page-bottom-wave"
            viewBox="0 0 1440 84"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0 72C260 44 480 86 780 62C1060 40 1250 18 1440 36V84H0V72Z"
              fill="#f2b705"
              opacity="0.72"
            />
            <path
              d="M0 78C320 56 620 88 940 58C1180 35 1330 28 1440 48V84H0V78Z"
              fill="#0c6e3a"
              opacity="0.92"
            />
          </svg>
        </section>
      </div>
    </div>
  );
}
