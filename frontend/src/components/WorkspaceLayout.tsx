import React, { useEffect } from 'react';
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
  isSidebarOpen: boolean;
  onCloseSidebar: () => void;
  onNavigateTab: (tab: WorkspaceTabId) => void;
  children: React.ReactNode;
}

export function WorkspaceTabShell({
  tab,
  headerMeta,
  isSidebarOpen,
  onCloseSidebar,
  onNavigateTab,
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
          {WORKSPACE_NAV_SECTIONS.map((section, sectionIndex) => {
            const isMainSection = section.id === 'main';
            return (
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
                        className={`ws-sidebar-item${isMainSection ? ' is-main' : ' is-utility'}${isActive ? ' active' : ''}`}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <span className="ws-sidebar-item-icon">
                          {renderTabIcon(item.id, isMainSection ? 'w-4 h-4' : 'w-4 h-4')}
                        </span>
                        <span className="ws-sidebar-item-copy">
                          <span className="ws-sidebar-item-label">{item.sidebarLabel}</span>
                          {isMainSection && item.sidebarSublabel && (
                            <span className="ws-sidebar-item-sub">{item.sidebarSublabel}</span>
                          )}
                        </span>
                        {isActive && <ChevronRight className="w-4 h-4 ws-sidebar-chevron" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </React.Fragment>
            );
          })}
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

      <div className="ws-content-column">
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

            <svg className="ws-info-wave" viewBox="0 0 380 86" preserveAspectRatio="none" aria-hidden="true">
              <path d="M120 86C205 62 276 22 380 8V86H120Z" fill="#094f2a" />
              <path d="M120 86C215 68 292 26 380 8V24C302 40 232 76 154 86H120Z" fill="#f2b705" />
            </svg>
          </aside>
        </div>
      </div>
    </div>
  );
}
