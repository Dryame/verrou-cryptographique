import { useState } from 'react';
import { CheckCircle2, Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  label?: string;
  showInstalledBadge?: boolean;
  showManualFallback?: boolean;
}

export function PWAInstallButton({
  className = 'fl-btn-ghost',
  label = 'Installer l’application',
  showInstalledBadge = false,
  showManualFallback = false
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showManualModal, setShowManualModal] = useState(false);

  if (isInstalled) {
    if (!showInstalledBadge) return null;
    return (
      <span className="fl-pwa-installed-badge">
        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
        <span>Application installée</span>
      </span>
    );
  }

  if (!isInstallable && !showManualFallback) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void promptInstall();
      return;
    }
    setShowManualModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={className}
        title="Installer FASOLOCK sur cet appareil"
      >
        <Download className="w-4 h-4" aria-hidden="true" />
        <span>{label}</span>
      </button>

      {showManualModal && (
        <div className="fl-modal-backdrop" onClick={() => setShowManualModal(false)}>
          <section
            className="fl-modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            onClick={event => event.stopPropagation()}
          >
            <header className="fl-modal-head">
              <div className="fl-modal-title-group">
                <span className="fl-modal-badge" aria-hidden="true">
                  <Smartphone className="w-5 h-5" />
                </span>
                <div>
                  <h2 id="pwa-install-guide-title">Installer FASOLOCK sur cet appareil</h2>
                  <p>Accédez directement à votre espace hors ligne depuis votre écran d’accueil.</p>
                </div>
              </div>
              <button
                type="button"
                className="fl-modal-close"
                onClick={() => setShowManualModal(false)}
                aria-label="Fermer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            <div className="fl-modal-body">
              {isIOS ? (
                <ol className="fl-pwa-steps-list">
                  <li>Appuyez sur le bouton <strong>Partager</strong> dans la barre de Safari.</li>
                  <li>Faites défiler puis sélectionnez <strong>Sur l’écran d’accueil</strong>.</li>
                  <li>Appuyez sur <strong>Ajouter</strong> pour finaliser l’installation.</li>
                </ol>
              ) : (
                <ol className="fl-pwa-steps-list">
                  <li>Ouvrez le menu de votre navigateur (Chrome, Edge ou Brave).</li>
                  <li>Sélectionnez <strong>Installer l’application</strong> ou <strong>Ajouter à l’écran d’accueil</strong>.</li>
                  <li>Validez pour lancer FASOLOCK comme une application dédiée.</li>
                </ol>
              )}

              <div className="fl-modal-footer-btns">
                <button
                  type="button"
                  className="ws-action-dark-btn"
                  onClick={() => setShowManualModal(false)}
                >
                  <span>Compris</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
