import React, { useState } from 'react';
import {
  Archive,
  Ban,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Mail,
  MailOpen,
  MessageSquare,
  RotateCcw,
  Share2,
  ShieldCheck,
  Trash2,
  User
} from 'lucide-react';
import type { ProfilLocal } from '../crypto/cryptoService';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  type SettingsSectionId,
  type ShareChannelPreference,
  type WorkspaceUserSettings
} from '../data/settingsStore';
import type { Contact } from '../types/workspace';
import { SecurityShieldEmblem, ShareOptions } from './BrandChrome';

interface SettingsSectionMeta {
  id: SettingsSectionId;
  title: string;
  subtitle: string;
  badgeText: string;
  tipBody: string;
}

const SETTINGS_SECTIONS: readonly SettingsSectionMeta[] = [
  {
    id: 'general',
    title: 'Général',
    subtitle: 'Verrouillage et réinitialisation',
    badgeText: 'Espace prêt',
    tipBody:
      'Activez le verrouillage automatique pour effacer vos clés déverrouillées dès que vous quittez votre poste.'
  },
  {
    id: 'profil',
    title: 'Profil',
    subtitle: 'Photo et nom d’affichage',
    badgeText: 'Profil local',
    tipBody:
      'Votre nom et votre photo sont enregistrés uniquement sur cet appareil et ne sont jamais envoyés au registre.'
  },
  {
    id: 'compte',
    title: 'Compte',
    subtitle: 'Clé publique et récupération',
    badgeText: 'Compte sécurisé',
    tipBody:
      'Conservez votre code de récupération hors ligne dans un endroit sûr afin de pouvoir révoquer votre clé en cas de perte.'
  },
  {
    id: 'confidentialite',
    title: 'Confidentialité',
    subtitle: 'Coffre automatique et blocages',
    badgeText: 'Protection active',
    tipBody:
      'L’archivage automatique chiffre localement vos copies dans votre coffre avec isolation stricte par empreinte.'
  },
  {
    id: 'discussions',
    title: 'Discussions',
    subtitle: 'Visionneuse et partage rapide',
    badgeText: 'Préférences prêtes',
    tipBody:
      'Contrôlez vos documents dans la visionneuse locale intégrée avant de les télécharger sur votre appareil.'
  }
];

function renderSectionIcon(id: SettingsSectionId) {
  switch (id) {
    case 'general':
      return <Laptop className="w-4 h-4" aria-hidden="true" />;
    case 'profil':
      return <User className="w-4 h-4" aria-hidden="true" />;
    case 'compte':
      return <ShieldCheck className="w-4 h-4" aria-hidden="true" />;
    case 'confidentialite':
      return <Lock className="w-4 h-4" aria-hidden="true" />;
    case 'discussions':
      return <MessageSquare className="w-4 h-4" aria-hidden="true" />;
  }
}

interface SettingsToggleRowProps {
  id: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onToggle: (next: boolean) => void;
}

function SettingsToggleRow({ id, icon, title, description, checked, onToggle }: SettingsToggleRowProps) {
  return (
    <div className="ws-setting-line">
      <span className="ws-setting-row-icon" aria-hidden="true">{icon}</span>
      <div className="ws-setting-copy">
        <label htmlFor={id}>{title}</label>
        <p>{description}</p>
      </div>
      <div className="ws-switch-cluster">
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={() => onToggle(!checked)}
          className={`ws-switch${checked ? ' is-on' : ''}`}
        >
          <span className="ws-switch-thumb" aria-hidden="true" />
          <span className="sr-only">{checked ? 'Activée' : 'Désactivée'}</span>
        </button>
        <span className={`ws-switch-state${checked ? ' is-on' : ''}`}>
          {checked ? 'Activée' : 'Désactivée'}
        </span>
      </div>
    </div>
  );
}

interface SettingsPanelProps {
  activeSection: SettingsSectionId;
  onSelectSection: (section: SettingsSectionId) => void;
  sessionUsername: string;
  profil: ProfilLocal | null;
  profilePhoto: string | null;
  profilePhotoNotice: string;
  profilePhotoInput: React.RefObject<HTMLInputElement | null>;
  onProfilePhotoChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveProfilePhoto: () => void;
  publicCard: string;
  copied: boolean;
  onCopy: (text: string) => void;
  onShareWhatsApp: (text: string) => void;
  onShareGmail: (text: string, subject: string) => void;
  onShowRecoveryCode: () => void;
  settings: WorkspaceUserSettings;
  onUpdateSettings: (patch: Partial<WorkspaceUserSettings>) => void;
  contacts: Contact[];
  onLockNow: () => void;
}

export function SettingsPanel({
  activeSection,
  onSelectSection,
  sessionUsername,
  profil,
  profilePhoto,
  profilePhotoNotice,
  profilePhotoInput,
  onProfilePhotoChange,
  onRemoveProfilePhoto,
  publicCard,
  copied,
  onCopy,
  onShareWhatsApp,
  onShareGmail,
  onShowRecoveryCode,
  settings,
  onUpdateSettings,
  contacts,
  onLockNow
}: SettingsPanelProps) {
  const [showPublicKey, setShowPublicKey] = useState(false);
  const [showCardShare, setShowCardShare] = useState(false);
  const [showFingerprintDetails, setShowFingerprintDetails] = useState(false);
  const [resetNotice, setResetNotice] = useState('');

  const blockedSet = new Set(settings.blockedContactFingerprints);
  const blockedContacts = contacts.filter(contact => blockedSet.has(contact.empreinte));
  const unblockedContacts = contacts.filter(contact => !blockedSet.has(contact.empreinte));

  const handleToggleBlock = (fingerprint: string) => {
    const next = blockedSet.has(fingerprint)
      ? settings.blockedContactFingerprints.filter(item => item !== fingerprint)
      : [...settings.blockedContactFingerprints, fingerprint];
    onUpdateSettings({ blockedContactFingerprints: next });
  };

  const handleResetDefaults = () => {
    onUpdateSettings({
      ...DEFAULT_WORKSPACE_SETTINGS,
      displayName: settings.displayName
    });
    setResetNotice('Préférences réinitialisées aux valeurs recommandées.');
    window.setTimeout(() => setResetNotice(''), 3000);
  };

  const effectiveDisplayName = settings.displayName.trim() || sessionUsername;
  const activeMeta = SETTINGS_SECTIONS.find(item => item.id === activeSection) ?? SETTINGS_SECTIONS[0];

  return (
    <div className="ws-settings-studio">
      <nav className="ws-settings-menu" aria-label="Catégories des paramètres">
        {SETTINGS_SECTIONS.map(section => {
          const isActive = section.id === activeSection;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => onSelectSection(section.id)}
              className={`ws-settings-nav-item${isActive ? ' active' : ''}`}
              aria-current={isActive ? 'true' : undefined}
            >
              <span className="ws-settings-nav-icon">{renderSectionIcon(section.id)}</span>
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
            <span className="ws-settings-detail-icon">{renderSectionIcon(activeMeta.id)}</span>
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

        {activeSection === 'general' && (
          <div className="ws-settings-list">
            <div className="ws-setting-line">
              <span className="ws-setting-row-icon" aria-hidden="true">
                <Clock className="w-4 h-4" />
              </span>
              <div className="ws-setting-copy">
                <label htmlFor="setting-autolock">Verrouillage automatique après inactivité</label>
                <p>Ferme automatiquement votre session locale si aucune interaction n’a lieu.</p>
              </div>
              <select
                id="setting-autolock"
                className="ws-setting-select"
                value={settings.autoLockMinutes}
                onChange={event =>
                  onUpdateSettings({
                    autoLockMinutes: Number(event.target.value) as 0 | 5 | 15 | 30
                  })
                }
              >
                <option value={0}>Désactivé</option>
                <option value={5}>Après 5 minutes</option>
                <option value={15}>Après 15 minutes</option>
                <option value={30}>Après 30 minutes</option>
              </select>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon" aria-hidden="true">
                <Lock className="w-4 h-4" />
              </span>
              <div className="ws-setting-copy">
                <strong>Verrouiller l’espace maintenant</strong>
                <p>Efface les clés déverrouillées de la mémoire vive et revient à l’écran de verrouillage.</p>
              </div>
              <button type="button" className="ws-action-dark-btn" onClick={onLockNow}>
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Verrouiller</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon" aria-hidden="true">
                <RotateCcw className="w-4 h-4" />
              </span>
              <div className="ws-setting-copy">
                <strong>Réinitialiser les préférences</strong>
                <p>Rétablit l’archivage automatique au déchiffrement et l’ouverture directe de l’aperçu.</p>
              </div>
              <button type="button" className="ws-inline-btn is-tall" onClick={handleResetDefaults}>
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Réinitialiser</span>
              </button>
            </div>

            {resetNotice && (
              <p className="ws-profile-photo-note" role="status">{resetNotice}</p>
            )}
          </div>
        )}

        {activeSection === 'profil' && (
          <div className="ws-settings-list">
            <div className="ws-setting-line is-column">
              <div className="ws-profile-photo-panel is-flat">
                <div className="ws-profile-avatar-frame">
                  {profilePhoto ? (
                    <img
                      src={profilePhoto}
                      alt={`Photo de ${effectiveDisplayName}`}
                      className="ws-profile-avatar-img"
                    />
                  ) : (
                    <span className="ws-profile-avatar-fallback" aria-hidden="true">
                      {effectiveDisplayName.trim().charAt(0).toUpperCase() || 'U'}
                    </span>
                  )}
                </div>

                <div className="ws-profile-photo-info">
                  <strong>{effectiveDisplayName}</strong>
                  <span>Identifiant local · {sessionUsername}</span>
                  <div className="ws-profile-photo-actions">
                    <button
                      type="button"
                      className="ws-action-dark-btn"
                      onClick={() => profilePhotoInput.current?.click()}
                    >
                      <Camera className="w-4 h-4" aria-hidden="true" />
                      <span>{profilePhoto ? 'Modifier la photo' : 'Ajouter une photo'}</span>
                    </button>
                    {profilePhoto && (
                      <button
                        type="button"
                        className="ws-inline-btn is-danger"
                        onClick={onRemoveProfilePhoto}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>Supprimer</span>
                      </button>
                    )}
                    <input
                      ref={profilePhotoInput}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      style={{ display: 'none' }}
                      onChange={onProfilePhotoChange}
                    />
                  </div>
                  {profilePhotoNotice && (
                    <small className="ws-profile-photo-note" role="status">{profilePhotoNotice}</small>
                  )}
                </div>
              </div>
            </div>

            <div className="ws-setting-line is-column">
              <div className="ws-setting-row-head">
                <span className="ws-setting-row-icon" aria-hidden="true">
                  <User className="w-4 h-4" />
                </span>
                <div className="ws-setting-copy">
                  <label htmlFor="setting-display-name">Nom de profil affiché</label>
                  <p>Ce nom apparaît dans votre barre de session et sur les enveloppes que vous préparez.</p>
                </div>
              </div>
              <input
                id="setting-display-name"
                type="text"
                maxLength={60}
                value={settings.displayName}
                onChange={event => onUpdateSettings({ displayName: event.target.value })}
                placeholder={sessionUsername}
                className="cyber-input"
              />
            </div>
          </div>
        )}

        {activeSection === 'compte' && (
          <div className="ws-settings-list">
            <div className="ws-setting-line is-column">
              <div className="ws-account-card-head">
                <span className="ws-setting-row-icon" aria-hidden="true">
                  <KeyRound className="w-4 h-4" />
                </span>
                <div className="ws-setting-copy">
                  <strong>Ma clé publique VERROU</strong>
                  <p>Partagez cette carte avec vos correspondants pour qu’ils puissent vous écrire.</p>
                </div>
                <div className="ws-inline-actions-pair">
                  <button type="button" onClick={() => onCopy(publicCard)} className="ws-action-dark-btn">
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{copied ? 'Copié !' : 'Copier'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCardShare(value => !value)}
                    className={`ws-inline-btn${showCardShare ? ' is-active' : ''}`}
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Partager</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPublicKey(open => !open)}
                    className={`ws-inline-btn${showPublicKey ? ' is-active' : ''}`}
                    aria-expanded={showPublicKey}
                  >
                    {showPublicKey ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{showPublicKey ? 'Masquer' : 'Afficher'}</span>
                  </button>
                </div>
              </div>

              <div className="ws-key-status-strip">
                {showPublicKey ? <MailOpen className="w-4 h-4" aria-hidden="true" /> : <Mail className="w-4 h-4" aria-hidden="true" />}
                <span>
                  {showPublicKey
                    ? 'Carte publique affichée ci-dessous.'
                    : 'Carte publique scellée à l’écran · prête à copier ou partager.'}
                </span>
              </div>

              {showPublicKey && (
                <textarea
                  readOnly
                  value={publicCard}
                  aria-label="Ma carte contact VERROU"
                  className="cyber-textarea mono"
                  rows={3}
                />
              )}

              {showCardShare && (
                <ShareOptions
                  onWhatsApp={() => onShareWhatsApp(publicCard)}
                  onGmail={() => onShareGmail(publicCard, 'Ma carte contact VERROU')}
                />
              )}
            </div>

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon" aria-hidden="true">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <div className="ws-setting-copy">
                <strong>Mon code de récupération</strong>
                <p>Permet de révoquer cette identité hors ligne si vous perdez votre phrase secrète.</p>
              </div>
              <button type="button" className="ws-action-dark-btn" onClick={onShowRecoveryCode}>
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <span>Afficher</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {profil && (
              <div className="ws-setting-line">
                <span className="ws-setting-row-icon" aria-hidden="true">
                  <Eye className="w-4 h-4" />
                </span>
                <div className="ws-setting-copy">
                  <strong>Empreinte cryptographique &amp; code SAS</strong>
                  <p className="ws-mono-line">
                    {showFingerprintDetails
                      ? `SAS ${profil.sasCode} · ${profil.empreinte}`
                      : `Vérification automatique active · Code SAS ${profil.sasCode}`}
                  </p>
                </div>
                <div className="ws-inline-actions-pair">
                  <button
                    type="button"
                    className="ws-inline-btn"
                    onClick={() => setShowFingerprintDetails(prev => !prev)}
                  >
                    {showFingerprintDetails ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{showFingerprintDetails ? 'Masquer' : 'Voir'}</span>
                  </button>
                  <button
                    type="button"
                    className="ws-inline-btn"
                    onClick={() => onCopy(profil.empreinte)}
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copier</span>
                  </button>
                </div>
              </div>
            )}

            <SettingsToggleRow
              id="setting-sec-notifs"
              icon={<ShieldCheck className="w-4 h-4" />}
              title="Notifications de sécurité"
              description="Afficher les confirmations de vérification Ed25519 et d’archivage automatique dans l’espace."
              checked={settings.securityNotifications}
              onToggle={value => onUpdateSettings({ securityNotifications: value })}
            />
          </div>
        )}

        {activeSection === 'confidentialite' && (
          <div className="ws-settings-list">
            <SettingsToggleRow
              id="setting-auto-archive-decrypt"
              icon={<Archive className="w-4 h-4" />}
              title="Enregistrement automatique dans le coffre (déchiffrement)"
              description="Archive automatiquement chaque message et document vérifié dans votre coffre local après déchiffrement."
              checked={settings.autoArchiveOnDecrypt}
              onToggle={value => onUpdateSettings({ autoArchiveOnDecrypt: value })}
            />

            <SettingsToggleRow
              id="setting-auto-archive-encrypt"
              icon={<Lock className="w-4 h-4" />}
              title="Enregistrement automatique dans le coffre (chiffrement)"
              description="Conserve une copie scellée des enveloppes que vous chiffrez dans votre coffre local, classée par contact."
              checked={settings.autoArchiveOnEncrypt}
              onToggle={value => onUpdateSettings({ autoArchiveOnEncrypt: value })}
            />

            <SettingsToggleRow
              id="setting-reveal-cipher"
              icon={<Eye className="w-4 h-4" />}
              title="Afficher directement le bloc chiffré VLK2"
              description="Ouvre automatiquement le bloc cryptogramme après chiffrement au lieu de le laisser masqué."
              checked={settings.revealCipherByDefault}
              onToggle={value => onUpdateSettings({ revealCipherByDefault: value })}
            />

            <div className="ws-setting-line is-column">
              <div className="ws-setting-row-head">
                <span className="ws-setting-row-icon" aria-hidden="true">
                  <Ban className="w-4 h-4" />
                </span>
                <div className="ws-setting-copy">
                  <strong>Contacts bloqués ({blockedContacts.length})</strong>
                  <p>Un contact bloqué est masqué du chiffrement et ne peut pas être déchiffré tant qu’il reste bloqué.</p>
                </div>
              </div>

              {contacts.length === 0 ? (
                <p className="ws-setting-hint">Aucun contact enregistré dans votre répertoire.</p>
              ) : (
                <>
                  {blockedContacts.length > 0 && (
                    <ul className="ws-blocked-list">
                      {blockedContacts.map(contact => (
                        <li key={contact.id} className="ws-blocked-item">
                          <span>{contact.name}</span>
                          <button
                            type="button"
                            className="ws-inline-btn"
                            onClick={() => handleToggleBlock(contact.empreinte)}
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Débloquer</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {unblockedContacts.length > 0 && (
                    <div className="ws-block-select-row">
                      <label htmlFor="setting-block-contact" className="ws-setting-hint">
                        Bloquer un correspondant :
                      </label>
                      <select
                        id="setting-block-contact"
                        className="ws-setting-select"
                        value=""
                        onChange={event => {
                          if (event.target.value) {
                            handleToggleBlock(event.target.value);
                          }
                        }}
                      >
                        <option value="">Choisir un contact…</option>
                        {unblockedContacts.map(contact => (
                          <option key={contact.id} value={contact.empreinte}>
                            {contact.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {activeSection === 'discussions' && (
          <div className="ws-settings-list">
            <SettingsToggleRow
              id="setting-auto-preview"
              icon={<FileText className="w-4 h-4" />}
              title="Aperçu automatique dans la visionneuse"
              description="Ouvre automatiquement le document déchiffré dans le panneau d’aperçu intégré sur le côté droit."
              checked={settings.openPreviewAutomatically}
              onToggle={value => onUpdateSettings({ openPreviewAutomatically: value })}
            />

            <div className="ws-setting-line">
              <span className="ws-setting-row-icon" aria-hidden="true">
                <Share2 className="w-4 h-4" />
              </span>
              <div className="ws-setting-copy">
                <label htmlFor="setting-share-channel">Canal de partage prioritaire</label>
                <p>Met en avant votre mode d’envoi favori lors du partage d’une enveloppe.</p>
              </div>
              <select
                id="setting-share-channel"
                className="ws-setting-select"
                value={settings.defaultShareChannel}
                onChange={event =>
                  onUpdateSettings({
                    defaultShareChannel: event.target.value as ShareChannelPreference
                  })
                }
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="gmail">Gmail</option>
                <option value="copy">Copier le texte</option>
              </select>
            </div>

            <SettingsToggleRow
              id="setting-compact-lists"
              icon={<MessageSquare className="w-4 h-4" />}
              title="Affichage compact des listes"
              description="Réduit l’espacement vertical dans vos contacts et votre coffre pour afficher davantage d’éléments."
              checked={settings.compactLists}
              onToggle={value => onUpdateSettings({ compactLists: value })}
            />
          </div>
        )}

        <aside className="ws-advice-banner" aria-label="Conseil de sécurité">
          <div className="ws-advice-emblem">
            <SecurityShieldEmblem className="ws-advice-emblem-svg" />
          </div>
          <span className="ws-advice-divider" aria-hidden="true" />
          <div className="ws-advice-copy">
            <strong>Conseil de sécurité</strong>
            <p>{activeMeta.tipBody}</p>
          </div>
          <div className="ws-advice-dots" aria-hidden="true" />
        </aside>
      </div>
    </div>
  );
}
