import { CheckCircle2, ChevronRight, Lock, ShieldCheck, Users, X } from 'lucide-react';
import type { SettingsSectionId } from '../data/settingsStore';
import type { WorkspaceTabId } from '../data/workspaceNavigation';

interface OnboardingChecklistProps {
  hasVerifiedContact: boolean;
  hasProtectedExchange: boolean;
  onDismiss: () => void;
  onNavigateTab: (tab: WorkspaceTabId, settingsSection?: SettingsSectionId) => void;
}

interface OnboardingStepItem {
  id: 'contact' | 'exchange';
  title: string;
  description: string;
  done: boolean;
  actionLabel: string;
  tab: WorkspaceTabId;
  settingsSection?: SettingsSectionId;
}

export function OnboardingChecklist({
  hasVerifiedContact,
  hasProtectedExchange,
  onDismiss,
  onNavigateTab
}: OnboardingChecklistProps) {
  const steps: readonly OnboardingStepItem[] = [
    {
      id: 'contact',
      title: 'Contact confirmé',
      description: 'Ajoutez et validez le code de confirmation.',
      done: hasVerifiedContact,
      actionLabel: 'Contacts',
      tab: 'contacts'
    },
    {
      id: 'exchange',
      title: 'Premier envoi protégé',
      description: 'Protégez un message ou document.',
      done: hasProtectedExchange,
      actionLabel: 'Protéger',
      tab: 'chiffrer'
    }
  ];

  const completedCount = steps.filter(step => step.done).length;
  const allDone = completedCount === steps.length;

  return (
    <section className="fl-onboarding-card" aria-label="Premiers pas FASOLOCK">
      <div className="fl-onboarding-head">
        <div className="fl-onboarding-title">
          <span className="fl-onboarding-badge" aria-hidden="true">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div>
            <strong>
              {allDone ? 'Espace prêt' : 'Premiers pas'}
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
          aria-label="Masquer les premiers pas"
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
