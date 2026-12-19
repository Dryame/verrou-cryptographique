import { useEffect } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { CONTACT_INFO } from '../data/landingContent';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

const PRIVACY_SECTIONS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Traitement local sur votre appareil',
    body: 'Le chiffrement, le déchiffrement et la signature de vos messages et fichiers sont effectués localement dans votre navigateur. Vos clés privées et votre phrase secrète ne quittent jamais votre appareil en clair.'
  },
  {
    title: 'Données conservées localement',
    body: 'Votre carnet de contacts, votre coffre-fort et vos préférences d’affichage sont enregistrés localement sur votre appareil de manière isolée. Vous pouvez exporter une sauvegarde chiffrée ou effacer vos données locales à tout moment.'
  },
  {
    title: 'Absence de lecture par des tiers',
    body: 'Aucun contenu chiffré ni aucune clé secrète n’est exploité, analysé ou revendu à des fins publicitaires ou commerciales.'
  },
  {
    title: 'Votre maîtrise des échanges',
    body: 'La confirmation mutuelle des contacts, le renouvellement d’urgence et le code de révocation vous permettent de garder le contrôle complet de votre identité cryptographique.'
  }
];

export function PrivacyPolicyModal({ open, onClose }: PrivacyPolicyModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fl-modal-backdrop" onClick={onClose}>
      <section
        className="fl-modal-card fl-policy-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-policy-modal-title"
        onClick={event => event.stopPropagation()}
      >
        <header className="fl-modal-head">
          <div className="fl-modal-title-group">
            <span className="fl-modal-badge" aria-hidden="true">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 id="privacy-policy-modal-title">Politique de confidentialité</h2>
              <p>Engagements FASOLOCK sur la protection de vos données</p>
            </div>
          </div>
          <button
            type="button"
            className="fl-modal-close"
            onClick={onClose}
            aria-label="Fermer la politique de confidentialité"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="fl-modal-body fl-policy-modal-body">
          <ul className="fl-policy-list">
            {PRIVACY_SECTIONS.map(section => (
              <li key={section.title} className="fl-policy-item">
                <h3>{section.title}</h3>
                <p>{section.body}</p>
              </li>
            ))}
          </ul>

          <div className="fl-policy-contact">
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>
              Contact confidentialité :{' '}
              <a href={CONTACT_INFO.emailHref}>{CONTACT_INFO.email}</a>
            </span>
          </div>
        </div>

        <footer className="fl-modal-footer-btns">
          <button type="button" className="ws-action-dark-btn" onClick={onClose}>
            Fermer
          </button>
        </footer>
      </section>
    </div>
  );
}
