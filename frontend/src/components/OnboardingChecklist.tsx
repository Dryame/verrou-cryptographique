import { CheckCircle2, ChevronRight, KeyRound, Lock, ShieldCheck, Users, X } from 'lucide-react';
import type { SettingsSectionId } from '../data/settingsStore';
import type { WorkspaceTabId } from '../data/workspaceNavigation';

interface OnboardingChecklistProps {
  hasBackupKit: boolean;
  hasVerifiedContact: boolean;
  hasProtectedExchange: boolean;
  onDismiss: () => void;
  onNavigateTab: (tab: WorkspaceTabId, settingsSection?: SettingsSectionId) => void;
}

interface OnboardingStepItem {
  id: 'kit' | 'contact' | 'exchange';
  title: string;
  description: string;
  done: boolean;
  actionLabel: string;
  tab: WorkspaceTabId;
  settingsSection?: SettingsSectionId;
}

export function OnboardingChecklist({
  hasBackupKit,
  hasVerifiedContact,
  hasProtectedExchange,
  onDismiss,
  onNavigateTab
}: OnboardingChecklistProps) {
  const steps: readonly OnboardingStepItem[] = [
    {
      id: 'kit',
      title: 'Kit 24 mots',
      description: 'Sauvegardez votre accès.',
      done: hasBackupKit,
      actionLabel: 'Configurer',
      tab: 'parametres',
      settingsSection: 'securite'
    },
    {
      id: 'contact',
      title: 'Contact vérifié',
      description: 'Ajoutez et validez le code SAS.',
      done: hasVerifiedContact,
      actionLabel: 'Contacts',
      tab: 'contacts'
    },
    {
      id: 'exchange',
      title: 'Premier chiffrement',
      description: 'Protégez un message ou fichier.',
      done: hasProtectedExchange,
      actionLabel: 'Chiffrer',
      tab: 'chiffrer'
    }
  ];

  const completedCount = steps.filter(step => step.done).length;
  const allDone = completedCount === steps.length;

  return (
    <section className="fl-onboarding-card" aria-label="Démarrage guidé FASOLOCK">
      <div className="fl-onboarding-head">
        <div className="fl-onboarding-title">
          <span className="fl-onboarding-badge" aria-hidden="true">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div>
            <strong>
              {allDone ? 'Espace prêt' : 'Démarrage en 3 étapes'}
            </strong>
            <span>
              {completedCount} / {steps.length} complétée{completedCount > 1 ? 's' : ''}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="fl-onboarding-dismiss"
          onClick={onDismiss}
          aria-label="Masquer le guide de démarrage"
          title="Masquer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
          <span>Masquer</span>
        </button>
      </div>

      <progress className="fl-onboarding-progress" value={completedCount} max={steps.length} />

      <div className="fl-onboarding-steps">
        {steps.map(step => (
          <button
            key={step.id}
            type="button"
            className={`fl-onboarding-step${step.done ? ' is-done' : ''}`}
            onClick={() => onNavigateTab(step.tab, step.settingsSection)}
          >
            <span className="fl-onboarding-step-icon" aria-hidden="true">
              {step.done ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : step.id === 'kit' ? (
                <KeyRound className="w-4 h-4" />
              ) : step.id === 'contact' ? (
                <Users className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </span>
            <span className="fl-onboarding-step-copy">
              <strong>{step.title}</strong>
              <small>{step.description}</small>
            </span>
            <span className="fl-onboarding-step-cta">
              <span>{step.done ? 'Fait' : step.actionLabel}</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
