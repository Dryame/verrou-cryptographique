import React, { useEffect } from 'react';
import {
  Archive,
  Check,
  ChevronRight,
  HelpCircle,
  KeyRound,
  Lightbulb,
  Lock,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Unlock,
  User,
  Users,
  X
} from 'lucide-react';
import {
  WORKSPACE_CORE_TABS,
  WORKSPACE_NAV_SECTIONS,
  WORKSPACE_TAB_CONFIG,
  type WorkspaceTabId
} from '../data/workspaceNavigation';
import { FasoLockLogo, SecurityShieldEmblem } from './BrandChrome';
import { ResilientImage } from './ResilientImage';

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
  displayName: string;
  profilePhoto: string | null;
  isSidebarOpen: boolean;
  onOpenSidebar: () => void;
  onCloseSidebar: () => void;
  onNavigateTab: (tab: WorkspaceTabId) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  rightPanelOverride?: React.ReactNode;
  hideRightPanel?: boolean;
  studioMode?: boolean;
  children: React.ReactNode;
}

export function WorkspaceTabShell({
  tab,
  headerMeta,
  displayName,
  profilePhoto,
  isSidebarOpen,
  onOpenSidebar,
  onCloseSidebar,
  onNavigateTab,
  onOpenProfile,
  onLogout,
  rightPanelOverride,
  hideRightPanel = false,
  studioMode = false,
  children
}: WorkspaceTabShellProps) {
  const cfg = WORKSPACE_TAB_CONFIG[tab];
  const headingId = `ws-card-title-${tab}`;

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

  const hasRightPanel = !hideRightPanel || Boolean(rightPanelOverride);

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
                      <span className="ws-sidebar-item-label">{item.sidebarLabel}</span>
                      {isActive && <ChevronRight className="w-4 h-4 ws-sidebar-chevron" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </React.Fragment>
          ))}
        </nav>

        <div className="ws-sidebar-footer-stack">
          <div className="ws-sidebar-emblem-wrap" aria-hidden="true">
            <SecurityShieldEmblem className="ws-sidebar-emblem" />
          </div>

          <div className="ws-sidebar-protection">
            <div className="ws-sidebar-protection-dots" aria-hidden="true" />
            <span className="ws-protection-badge" aria-hidden="true">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div className="ws-protection-copy">
              <strong>Protection active</strong>
              <span>Vos données sont en sécurité</span>
            </div>
          </div>
        </div>

        <svg className="ws-sidebar-wave" viewBox="0 0 260 64" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 10C65 10 112 46 218 64H0V10Z" fill="#0e6f3b" opacity="0.92" />
          <path d="M0 10C72 16 118 48 196 64H168C98 48 58 24 0 20V10Z" fill="#f2b705" />
        </svg>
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
              title="Gérer mon profil dans Paramètres"
            >
              {profilePhoto ? (
                <img src={profilePhoto} alt={displayName} className="ws-user-avatar-img" />
              ) : (
                <User className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{displayName}</span>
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

        {studioMode ? (
          <div className="ws-studio-canvas">
            <svg className="ws-studio-wave-tr" viewBox="0 0 360 160" preserveAspectRatio="none" aria-hidden="true">
              <path d="M60 0C160 18 240 62 360 26V0H60Z" fill="#e6f2eb" />
              <path d="M168 125C245 78 302 28 360 0V36C315 62 252 104 168 125Z" fill="#0d6635" />
              <path d="M188 122C258 76 312 34 360 8V22C312 52 254 96 188 122Z" fill="#f2b705" />
            </svg>
            <svg className="ws-studio-wave-br" viewBox="0 0 360 110" preserveAspectRatio="none" aria-hidden="true">
              <path d="M40 110C140 82 248 48 360 0V110H40Z" fill="#0d6635" />
              <path d="M84 110C184 82 268 44 360 0V24C278 62 192 94 114 110H84Z" fill="#f2b705" />
            </svg>

            <header className="ws-studio-hero">
              <div className="ws-studio-hero-badge" aria-hidden="true">
                {renderTabIcon(tab, 'w-7 h-7')}
              </div>
              <div className="ws-studio-hero-copy">
                <h2 id={headingId}>{cfg.cardTitle}</h2>
                <p>{cfg.cardSubtitle}</p>
              </div>
              {headerMeta && (
                <div className="ws-card-header-right">
                  <span className="ws-header-meta">{headerMeta}</span>
                </div>
              )}
            </header>

            <div className="ws-studio-body">{children}</div>
          </div>
        ) : (
          <div
            className={`ws-stage${rightPanelOverride ? ' has-preview-studio' : ''}${!hasRightPanel ? ' is-single-column' : ''}`}
          >
            <svg className="ws-stage-wave-br" viewBox="0 0 380 110" preserveAspectRatio="none" aria-hidden="true">
              <path d="M40 110C155 82 258 46 380 0V110H40Z" fill="#094f2a" />
              <path d="M88 110C194 82 280 42 380 0V22C292 60 206 94 120 110H88Z" fill="#f2b705" />
            </svg>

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

              <svg className="ws-card-corner-wave-bl" viewBox="0 0 180 48" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 48V10C48 16 108 32 180 48H0Z" fill="#e2f2e8" />
                <path d="M0 48V24C44 28 96 38 142 48H0Z" fill="#bfe2cd" />
              </svg>
              <svg className="ws-card-corner-wave-br" viewBox="0 0 180 48" preserveAspectRatio="none" aria-hidden="true">
                <path d="M180 48V10C132 16 72 32 0 48H180Z" fill="#e2f2e8" />
                <path d="M180 48V24C136 28 84 38 38 48H180Z" fill="#bfe2cd" />
              </svg>
            </section>

            {rightPanelOverride ?? (!hideRightPanel ? (
              <aside className={`ws-info-card is-${tab}`} aria-label={cfg.whyTitle}>
                <div className="ws-info-artwork">
                  <ResilientImage
                    sources={cfg.imageCandidates}
                    alt={cfg.cardTitle}
                    className={`ws-info-photo is-${tab}`}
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
              </aside>
            ) : null)}
          </div>
        )}
      </div>
    </div>
  );
}
