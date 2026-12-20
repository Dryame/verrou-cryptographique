import React, { useEffect, useState } from 'react';
import {
  LogOut,
  Menu,
  Palette,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import type { WorkspaceWallpaperId } from '../data/settingsStore';
import {
  WORKSPACE_NAV_SECTIONS,
  WORKSPACE_TAB_CONFIG,
  type WorkspaceTabId
} from '../data/workspaceNavigation';
import { FasoLockLogo } from './BrandChrome';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';
import { TabMedallionIcon } from './TabMedallionIcon';
import { WallpaperPicker } from './WallpaperPicker';

export { WORKSPACE_TAB_CONFIG, type WorkspaceCoreTabId, type WorkspaceTabId } from '../data/workspaceNavigation';

interface WorkspaceTabShellProps {
  tab: WorkspaceTabId;
  headerMeta?: string;
  headerAction?: React.ReactNode;
  displayName: string;
  profilePhoto: string | null;
  chatWallpaper: WorkspaceWallpaperId;
  customWallpaperDataUrl: string;
  onChangeWallpaper: (id: WorkspaceWallpaperId, customDataUrl?: string) => void;
  isSidebarOpen: boolean;
  onOpenSidebar: () => void;
  onCloseSidebar: () => void;
  onNavigateTab: (tab: WorkspaceTabId) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  incomingCount?: number;
  children: React.ReactNode;
}

const MOBILE_BOTTOM_TABS: readonly WorkspaceTabId[] = [
  'chiffrer',
  'dechiffrer',
  'contacts',
  'coffre',
  'parametres'
];

const WALLPAPER_TABS: ReadonlySet<WorkspaceTabId> = new Set([
  'chiffrer',
  'dechiffrer',
  'contacts',
  'coffre'
]);

export function WorkspaceTabShell({
  tab,
  headerMeta,
  headerAction,
  displayName,
  profilePhoto,
  chatWallpaper,
  customWallpaperDataUrl,
  onChangeWallpaper,
  isSidebarOpen,
  onOpenSidebar,
  onCloseSidebar,
  onNavigateTab,
  onOpenProfile,
  onLogout,
  incomingCount = 0,
  children
}: WorkspaceTabShellProps) {
  const [policyOpen, setPolicyOpen] = useState(false);
  const [wallpaperMenuOpen, setWallpaperMenuOpen] = useState(false);
  const cfg = WORKSPACE_TAB_CONFIG[tab];
  const headingId = `ws-page-title-${tab}`;
  const avatarInitial = displayName.trim().charAt(0).toUpperCase() || 'U';
  const isWallpaperTab = WALLPAPER_TABS.has(tab);
  const appliedWallpaper: WorkspaceWallpaperId = isWallpaperTab ? chatWallpaper : 'classic';
  const showCustomWallpaper =
    isWallpaperTab && chatWallpaper === 'custom' && Boolean(customWallpaperDataUrl);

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

  useEffect(() => {
    if (!wallpaperMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('.ws-wallpaper-popover-wrap')) {
        setWallpaperMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setWallpaperMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [wallpaperMenuOpen]);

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
            <FasoLockLogo inverted size="sm" />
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
                const isMainGroup = section.id === 'main';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`ws-sidebar-item${isMainGroup ? ' is-main' : ' is-utility'}${isActive ? ' active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span className="ws-sidebar-item-icon" aria-hidden="true">
                      <TabMedallionIcon
                        tab={item.id}
                        active={isActive}
                        className={isMainGroup ? 'ws-medallion-svg is-main' : 'ws-medallion-svg is-utility'}
                      />
                    </span>
                    <span className="ws-sidebar-item-copy">
                      <span className="ws-sidebar-item-label">{item.sidebarLabel}</span>
                      {item.sidebarSublabel && (
                        <span className="ws-sidebar-item-sublabel">{item.sidebarSublabel}</span>
                      )}
                    </span>
                    {item.id === 'dechiffrer' && incomingCount > 0 && (
                      <span className="ws-nav-badge" aria-label={`${incomingCount} message${incomingCount > 1 ? 's' : ''} reçu${incomingCount > 1 ? 's' : ''}`}>
                        {incomingCount > 99 ? '99+' : incomingCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="ws-sidebar-profile-dock">
          <button
            type="button"
            className="ws-sidebar-profile-btn"
            onClick={() => {
              onOpenProfile();
              onCloseSidebar();
            }}
            title="Ouvrir mon profil"
          >
            <span className="ws-sidebar-profile-avatar" aria-hidden={!profilePhoto}>
              {profilePhoto ? (
                <img src={profilePhoto} alt={displayName} className="ws-user-avatar-img" />
              ) : (
                <span className="ws-user-avatar-initial">{avatarInitial}</span>
              )}
            </span>
            <span className="ws-sidebar-profile-copy">
              <strong>{displayName}</strong>
              <span>Mon profil</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="ws-sidebar-logout-btn"
            aria-label="Se déconnecter"
            title="Se déconnecter"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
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

            <nav className="ws-topbar-breadcrumb" aria-label="Section active">
              <span className="ws-breadcrumb-current">{cfg.navLabel}</span>
            </nav>
          </div>

          <div className="ws-topbar-actions">
            {isWallpaperTab && (
              <div className="ws-wallpaper-popover-wrap">
                <button
                  type="button"
                  className={`ws-topbar-tool-btn${wallpaperMenuOpen ? ' is-open' : ''}`}
                  onClick={() => setWallpaperMenuOpen(open => !open)}
                  aria-expanded={wallpaperMenuOpen}
                  title="Personnaliser l’arrière-plan"
                >
                  <Palette className="w-4 h-4" aria-hidden="true" />
                  <span className="ws-tool-label">Fond</span>
                </button>

                {wallpaperMenuOpen && (
                  <div className="ws-wallpaper-popover" role="dialog" aria-label="Choisir un arrière-plan">
                    <div className="ws-wallpaper-popover-head">
                      <strong>Arrière-plan</strong>
                      <button
                        type="button"
                        className="ws-wallpaper-popover-close"
                        onClick={() => setWallpaperMenuOpen(false)}
                        aria-label="Fermer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <WallpaperPicker
                      selected={chatWallpaper}
                      customImageUrl={customWallpaperDataUrl}
                      onSelect={onChangeWallpaper}
                      compact
                    />
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="ws-logout-btn ws-topbar-mobile-logout"
              aria-label="Se déconnecter"
              title="Se déconnecter"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <section
          className={`ws-workspace-page ws-workspace-page--${tab}${showCustomWallpaper ? ' has-custom-wallpaper' : ''}`}
          data-ws-wallpaper={appliedWallpaper}
          aria-labelledby={headingId}
        >
          {showCustomWallpaper && (
            <img
              src={customWallpaperDataUrl}
              alt=""
              aria-hidden="true"
              className="ws-custom-wallpaper-img"
            />
          )}

          <header className="ws-page-head">
            <div className="ws-page-head-main">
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
              <span>FASOLOCK · Confidentialité locale</span>
            </div>
            <div className="ws-dashboard-footer-meta">
              <button
                type="button"
                className="ws-footer-policy-btn"
                onClick={() => setPolicyOpen(true)}
              >
                Politique de confidentialité
              </button>
              <span aria-hidden="true">·</span>
              <span>© 2026 FASOLOCK</span>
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
                <TabMedallionIcon tab={item.id} active={isActive} className="ws-medallion-svg is-mobile" />
                {item.id === 'dechiffrer' && incomingCount > 0 && (
                  <span className="ws-nav-badge is-mobile">
                    {incomingCount > 99 ? '99+' : incomingCount}
                  </span>
                )}
              </span>
              <span className="ws-mobile-nav-label">{item.sidebarLabel}</span>
            </button>
          );
        })}
      </nav>

      <PrivacyPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />
    </div>
  );
}
