import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fl-offline-toast" role="status" aria-live="polite">
      <WifiOff className="w-4 h-4" aria-hidden="true" />
      <span>Mode hors ligne actif · Chiffrement et coffre locaux disponibles</span>
    </div>
  );
}
