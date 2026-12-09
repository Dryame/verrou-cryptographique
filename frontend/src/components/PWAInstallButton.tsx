import { CheckCircle2, Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  label?: string;
  showInstalledBadge?: boolean;
}

export function PWAInstallButton({
  className = 'fl-btn-ghost',
  label = 'Installer l’app',
  showInstalledBadge = false
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, promptInstall } = usePWAInstall();

  if (isInstalled) {
    if (!showInstalledBadge) return null;
    return (
      <span className="fl-pwa-installed-badge">
        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
        <span>Application installée</span>
      </span>
    );
  }

  if (!isInstallable) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      className={className}
      title="Installer FASOLOCK sur votre appareil pour ouvrir les fichiers .vlk"
    >
      <Download className="w-4 h-4" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
