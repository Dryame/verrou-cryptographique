import React, { useState } from 'react';
import {
  Archive,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileText,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Unlock,
  Users
} from 'lucide-react';
import { CONTACT_INFO } from '../data/landingContent';
import type { WorkspaceTabId } from '../data/workspaceNavigation';
import { SecurityShieldEmblem } from './BrandChrome';

type HelpSectionId = 'demarrage' | 'chiffrement' | 'contacts' | 'securite' | 'support';

interface HelpSectionMeta {
  id: HelpSectionId;
  title: string;
  subtitle: string;
  badgeText: string;
  tipTitle: string;
  tipBody: string;
}

const HELP_SECTIONS: readonly HelpSectionMeta[] = [
  {
    id: 'demarrage',
    title: 'Démarrage rapide',
    subtitle: 'Parcours complet en 4 étapes',
    badgeText: 'Guide prêt',
    tipTitle: 'Conseil de sécurité',
    tipBody:
      'Vérifiez toujours le code SAS avec votre correspondant lors du premier ajout et conservez votre code de récupération hors ligne.'
  },
  {
    id: 'chiffrement',
    title: 'Chiffrement & Coffre',
    subtitle: 'Enveloppes .vlk, aperçu et archives',
    badgeText: 'E2EE actif',
    tipTitle: 'Conseil de sécurité',
    tipBody:
      'Activez l’archivage automatique dans Paramètres > Confidentialité pour retrouver instantanément vos échanges triés par contact.'
  },
  {
    id: 'contacts',
    title: 'Contacts & Vérification',
    subtitle: 'Cartes publiques et code SAS',
    badgeText: 'Ed25519 prêt',
    tipTitle: 'Conseil de sécurité',
    tipBody:
      'Ne partagez jamais votre phrase secrète. Seule votre carte VERROU-CARTE publique doit être transmise à vos interlocuteurs.'
  },
  {
    id: 'securite',
    title: 'Sécurité & Révocation',
    subtitle: 'Argon2id local et code hors ligne',
    badgeText: 'Protection active',
    tipTitle: 'Conseil de sécurité',
    tipBody:
      'En cas de perte ou de vol d’appareil, utilisez votre code VLK-RECOVERY-V1 pour révoquer immédiatement votre ancienne clé.'
  },
  {
    id: 'support',
    title: 'Support direct',
    subtitle: 'Coordonnées et assistance FASOLOCK',
    badgeText: 'Assistance ouverte',
    tipTitle: 'Conseil de sécurité',
    tipBody:
      'L’équipe FASOLOCK ne vous demandera jamais votre phrase secrète ni vos clés privées par téléphone ou par e-mail.'
  }
];

function renderHelpSectionIcon(id: HelpSectionId) {
  switch (id) {
    case 'demarrage':
      return <HelpCircle className="w-4 h-4" aria-hidden="true" />;
    case 'chiffrement':
      return <Lock className="w-4 h-4" aria-hidden="true" />;
    case 'contacts':
      return <Users className="w-4 h-4" aria-hidden="true" />;
    case 'securite':
      return <ShieldCheck className="w-4 h-4" aria-hidden="true" />;
    case 'support':
      return <Mail className="w-4 h-4" aria-hidden="true" />;
  }
}

interface HelpSupportPanelProps {
  onNavigateTab: (tab: WorkspaceTabId) => void;
}

export function HelpSupportPanel({ onNavigateTab }: HelpSupportPanelProps) {
  const [activeSection, setActiveSection] = useState<HelpSectionId>('demarrage');
  const activeMeta = HELP_SECTIONS.find(item => item.id === activeSection) ?? HELP_SECTIONS[0];

  return (
    <div className="ws-settings-studio">
      <nav className="ws-settings-menu" aria-label="Rubriques d’aide et de support">
        {HELP_SECTIONS.map(section => {
          const isActive = section.id === activeSection;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => setActiveSection(section.id)}
              className={`ws-settings-nav-item${isActive ? ' active' : ''}`}
              aria-current={isActive ? 'true' : undefined}
            >
              <span className="ws-settings-nav-icon">{renderHelpSectionIcon(section.id)}</span>
              <span className="ws-settings-nav-copy">
                <strong>{section.title}</strong>
                <small>{section.subtitle}</small>
              </span>
              <ChevronRight className="w-4 h-4 ws-settings-nav-chevron" aria-hidden="true" />
            </button>
          );
        })}
      </nav>

      <div className="ws-settings-detail" role="region" aria-label={activeMeta.title}>
        <header className="ws-settings-detail-head">
          <div className="ws-settings-detail-title">
            <span className="ws-settings-detail-icon">{renderHelpSectionIcon(activeMeta.id)}</span>
            <div>
              <h3>{activeMeta.title}</h3>
              <p>{activeMeta.subtitle}</p>
            </div>
          </div>
          <span className="ws-detail-status-pill">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{activeMeta.badgeText}</span>
          </span>
        </header>

        {activeSection === 'demarrage' && (
          <div className="ws-settings-list">
            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><KeyRound className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>01 · Partagez votre carte depuis Paramètres</strong>
                <p>Copiez ou envoyez votre clé publique VERROU-CARTE et configurez l’archivage automatique.</p>
              </div>
              <button type="button" className="ws-action-dark-btn" onClick={() => onNavigateTab('parametres')}>
                <span>Paramètres</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><Users className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>02 · Ajoutez vos correspondants dans Contacts</strong>
                <p>Collez une seule fois la carte VERROU-CARTE d’un interlocuteur pour l’enregistrer localement.</p>
              </div>
              <button type="button" className="ws-inline-btn is-tall" onClick={() => onNavigateTab('contacts')}>
                <span>Contacts</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><Lock className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>03 · Prévisualisez et chiffrez vos échanges</strong>
                <p>Rédigez votre message ou joignez un document à gauche et vérifiez l’aperçu en direct à droite.</p>
              </div>
              <button type="button" className="ws-inline-btn is-tall" onClick={() => onNavigateTab('chiffrer')}>
                <span>Chiffrer</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><Archive className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>04 · Consultez vos archives dans le Coffre</strong>
                <p>Vos fichiers et messages authentifiés sont classés automatiquement par type et par contact.</p>
              </div>
              <button type="button" className="ws-inline-btn is-tall" onClick={() => onNavigateTab('coffre')}>
                <span>Coffre</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {activeSection === 'chiffrement' && (
          <div className="ws-settings-list">
            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><Lock className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Enveloppes chiffrées VLK2 &amp; fichiers .vlk</strong>
                <p>Chaque contenu est chiffré en AES-256-GCM avec scellement de clé pour le destinataire et signature Ed25519.</p>
              </div>
              <button type="button" className="ws-action-dark-btn" onClick={() => onNavigateTab('chiffrer')}>
                <span>Ouvrir Chiffrer</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><Unlock className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Déchiffrement et visionneuse sécurisée</strong>
                <p>Collez un bloc VLK2 ou déposez un fichier .vlk pour vérifier la signature et ouvrir le document en local.</p>
              </div>
              <button type="button" className="ws-inline-btn is-tall" onClick={() => onNavigateTab('dechiffrer')}>
                <span>Ouvrir Déchiffrer</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><FileText className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Coffre local chiffré par identité</strong>
                <p>Les archives stockées dans le coffre restent chiffrées avec votre clé locale et isolées par empreinte.</p>
              </div>
              <button type="button" className="ws-inline-btn is-tall" onClick={() => onNavigateTab('coffre')}>
                <span>Voir le coffre</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {activeSection === 'contacts' && (
          <div className="ws-settings-list">
            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><Users className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Importation par carte VERROU-CARTE</strong>
                <p>Une carte contact contient uniquement le prénom et les clés publiques de chiffrement et de signature.</p>
              </div>
              <button type="button" className="ws-action-dark-btn" onClick={() => onNavigateTab('contacts')}>
                <span>Gérer mes contacts</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><ShieldCheck className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Vérification mutuelle par code SAS</strong>
                <p>Comparez les 6 chiffres du code SAS par téléphone ou de vive voix pour écarter toute interception.</p>
              </div>
              <button type="button" className="ws-inline-btn is-tall" onClick={() => onNavigateTab('parametres')}>
                <span>Mon code SAS</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {activeSection === 'securite' && (
          <div className="ws-settings-list">
            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><ShieldCheck className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Architecture Zéro Connaissance (Argon2id + X25519)</strong>
                <p>Vos clés privées sont dérivées et chiffrées sur votre appareil. Le serveur ne reçoit jamais vos secrets.</p>
              </div>
              <span className="ws-switch-state is-on">Active</span>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><KeyRound className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Code de récupération hors ligne VLK-RECOVERY-V1</strong>
                <p>Permet de révoquer votre identité dans l’annuaire même sans accès à votre appareil ou phrase secrète.</p>
              </div>
              <button type="button" className="ws-action-dark-btn" onClick={() => onNavigateTab('parametres')}>
                <span>Voir dans Compte</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {activeSection === 'support' && (
          <div className="ws-settings-list">
            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><MapPin className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Localisation</strong>
                <p>{CONTACT_INFO.address}</p>
              </div>
              <span className="ws-switch-state is-on">Burkina Faso</span>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><Phone className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>Téléphone</strong>
                <p>{CONTACT_INFO.phoneDisplay}</p>
              </div>
              <a href={CONTACT_INFO.phoneHref} className="ws-action-dark-btn">
                <Phone className="w-4 h-4" aria-hidden="true" />
                <span>Appeler</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><Mail className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>E-mail</strong>
                <p>{CONTACT_INFO.email}</p>
              </div>
              <a href={CONTACT_INFO.emailHref} className="ws-inline-btn is-tall">
                <Mail className="w-4 h-4" aria-hidden="true" />
                <span>Écrire</span>
              </a>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon"><ExternalLink className="w-4 h-4" aria-hidden="true" /></span>
              <div className="ws-setting-copy">
                <strong>LinkedIn</strong>
                <p>{CONTACT_INFO.linkedinLabel}</p>
              </div>
              <a
                href={CONTACT_INFO.linkedinHref}
                target="_blank"
                rel="noopener noreferrer"
                className="ws-inline-btn is-tall"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>Ouvrir</span>
              </a>
            </div>
          </div>
        )}

        <aside className="ws-advice-banner" aria-label={activeMeta.tipTitle}>
          <div className="ws-advice-emblem">
            <SecurityShieldEmblem className="ws-advice-emblem-svg" />
          </div>
          <span className="ws-advice-divider" aria-hidden="true" />
          <div className="ws-advice-copy">
            <strong>{activeMeta.tipTitle}</strong>
            <p>{activeMeta.tipBody}</p>
          </div>
          <div className="ws-advice-dots" aria-hidden="true" />
        </aside>
      </div>
    </div>
  );
}
