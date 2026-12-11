import React, { useState } from 'react';
import {
  Archive,
  Ban,
  Camera,
  Check,
  ChevronRight,
  Clock,
  CloudUpload,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FileText,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Trash2,
  User
} from 'lucide-react';
import type { ProfilLocal } from '../crypto/cryptoService';
import type { NonSecretBackupProfileMeta } from '../crypto/recoveryKit';
import type { StorageDiagnosticsSnapshot } from '../crypto/vaultDatabaseV2';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  type SettingsSectionId,
  type WorkspaceUserSettings
} from '../data/settingsStore';
import type { Contact } from '../types/workspace';
import { formatFileSize } from '../utils/filePreview';
import { UnifiedShareBar } from './BrandChrome';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsSectionMeta {
  id: SettingsSectionId;
  title: string;
  subtitle: string;
}

const SETTINGS_SECTIONS: readonly SettingsSectionMeta[] = [
  {
    id: 'profil',
    title: 'Profil & Session',
    subtitle: 'Photo, nom et verrouillage'
  },
  {
    id: 'securite',
    title: 'Clés & Confidentialité',
    subtitle: 'Carte publique, récupération et blocages'
  },
  {
    id: 'preferences',
    title: 'Coffre & Affichage',
    subtitle: 'Archivage, aperçu et confort'
  },
  {
    id: 'stockage',
    title: 'État du stockage',
    subtitle: 'Persistance, coffre v2 et diagnostic'
  }
];

function renderSectionIcon(id: SettingsSectionId) {
  switch (id) {
    case 'profil':
      return <User className="w-4 h-4" aria-hidden="true" />;
    case 'securite':
      return <ShieldCheck className="w-4 h-4" aria-hidden="true" />;
    case 'preferences':
      return <Sliders className="w-4 h-4" aria-hidden="true" />;
    case 'stockage':
      return <HardDrive className="w-4 h-4" aria-hidden="true" />;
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
    <div className="ws-setting-line is-switch-row">
      <span className="ws-setting-row-icon" aria-hidden="true">{icon}</span>
      <div className="ws-setting-copy">
        <label htmlFor={id}>{title}</label>
        <p>{description}</p>
      </div>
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
  inviteUrl: string;
  copied: boolean;
  onCopy: (text: string) => void;
  onShareWhatsApp: (text: string) => void;
  onShareGmail: (text: string, subject: string) => void;
  onShowRecoveryCode: () => void;
  onOpenMyQr: () => void;
  settings: WorkspaceUserSettings;
  onUpdateSettings: (patch: Partial<WorkspaceUserSettings>) => void;
  contacts: Contact[];
  onLockNow: () => void;
  storageDiagnostics: StorageDiagnosticsSnapshot | null;
  onRefreshStorageDiagnostics: () => Promise<void>;
  onRequestStoragePersist: () => Promise<void>;
  backupMeta: NonSecretBackupProfileMeta | null;
  isBackupBusy: boolean;
  backupNotice: string;
  backupError: string;
  onGenerateKit: () => Promise<void>;
  onRequestExportVlkBackup: () => void;
  onRequestUploadRemoteBackup: () => void;
  onVerifyKitDryRun: (mnemonic: string) => Promise<{ valid: boolean; message: string }>;
  onOpenRotationModal: () => void;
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
  inviteUrl,
  copied,
  onCopy,
  onShareWhatsApp,
  onShareGmail,
  onShowRecoveryCode,
  onOpenMyQr,
  settings,
  onUpdateSettings,
  contacts,
  onLockNow,
  storageDiagnostics,
  onRefreshStorageDiagnostics,
  onRequestStoragePersist,
  backupMeta,
  isBackupBusy,
  backupNotice,
  backupError,
  onGenerateKit,
  onRequestExportVlkBackup,
  onRequestUploadRemoteBackup,
  onVerifyKitDryRun,
  onOpenRotationModal
}: SettingsPanelProps) {
  const [showPublicKey, setShowPublicKey] = useState(false);
  const [showFingerprintDetails, setShowFingerprintDetails] = useState(false);
  const [resetNotice, setResetNotice] = useState('');
  const [isRefreshingStorage, setIsRefreshingStorage] = useState(false);
  const [showDryRun, setShowDryRun] = useState(false);
  const [dryRunInput, setDryRunInput] = useState('');
  const [dryRunResult, setDryRunResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [isCheckingDryRun, setIsCheckingDryRun] = useState(false);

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
    <div className="ws-tab-grid ws-tab-grid--menu">
      <nav className="ws-tab-card ws-settings-nav-card" aria-label="Catégories des paramètres">
        <header className="ws-tab-card-head">
          <span className="ws-tab-card-icon" aria-hidden="true">
            <Sliders className="w-4 h-4" />
          </span>
          <div className="ws-tab-card-title">
            <h3>Rubriques</h3>
            <p>Gestion locale de votre espace</p>
          </div>
        </header>
        <div className="ws-settings-menu-list">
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
        </div>
      </nav>

      <div className="ws-tab-card" role="region" aria-label={activeMeta.title}>
        <header className="ws-tab-card-head">
          <span className="ws-tab-card-icon" aria-hidden="true">
            {renderSectionIcon(activeMeta.id)}
          </span>
          <div className="ws-tab-card-title">
            <h3>{activeMeta.title}</h3>
            <p>{activeMeta.subtitle}</p>
          </div>
        </header>

        <div className="ws-tab-card-body">
          {activeSection === 'profil' && (
            <div className="ws-settings-list">
              <div className="ws-setting-line is-column">
                <div className="ws-profile-photo-panel">
                  <div className="ws-profile-avatar-wrap">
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
                    <button
                      type="button"
                      className="ws-avatar-camera-badge"
                      onClick={() => profilePhotoInput.current?.click()}
                      aria-label={profilePhoto ? 'Changer la photo de profil' : 'Ajouter une photo de profil'}
                      title="Changer la photo"
                    >
                      <Camera className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="ws-profile-photo-info">
                    <strong>{effectiveDisplayName}</strong>
                    <span>Identifiant : {sessionUsername} · Stockage local uniquement</span>
                    <div className="ws-profile-photo-actions">
                      <button
                        type="button"
                        className="ws-action-dark-btn"
                        onClick={() => profilePhotoInput.current?.click()}
                      >
                        <Camera className="w-4 h-4" aria-hidden="true" />
                        <span>{profilePhoto ? 'Changer la photo' : 'Ajouter une photo'}</span>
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
                        className="fl-hidden-input"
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
                    <label htmlFor="setting-display-name">Nom affiché</label>
                    <p>Affiché dans votre barre de session et sur vos enveloppes scellées.</p>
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

              <div className="ws-setting-line">
                <span className="ws-setting-row-icon" aria-hidden="true">
                  <Clock className="w-4 h-4" />
                </span>
                <div className="ws-setting-copy">
                  <label htmlFor="setting-autolock">Verrouillage automatique</label>
                  <p>Ferme votre session locale après une période d’inactivité.</p>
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
                  <option value={5}>5 minutes</option>
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                </select>
              </div>

              <SettingsToggleRow
                id="setting-autolock-hidden"
                icon={<Lock className="w-4 h-4" />}
                title="Verrouillage si onglet masqué"
                description="Verrouille automatiquement la session si l’onglet reste caché ou réduit."
                checked={settings.autoLockOnHidden}
                onToggle={value => onUpdateSettings({ autoLockOnHidden: value })}
              />

              <div className="ws-setting-line">
                <span className="ws-setting-row-icon" aria-hidden="true">
                  <Lock className="w-4 h-4" />
                </span>
                <div className="ws-setting-copy">
                  <strong>Session &amp; Application</strong>
                  <p>Installez l’application pour ouvrir les fichiers .vlk ou verrouillez immédiatement.</p>
                </div>
                <div className="ws-inline-actions-pair">
                  <PWAInstallButton className="ws-inline-btn is-tall" label="Installer l’app" showInstalledBadge />
                  <button type="button" className="ws-action-dark-btn" onClick={onLockNow}>
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>Verrouiller</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'securite' && (
            <div className="ws-settings-list">
              <div className="ws-setting-line is-column">
                <div className="ws-account-card-head">
                  <span className="ws-setting-row-icon" aria-hidden="true">
                    <KeyRound className="w-4 h-4" />
                  </span>
                  <div className="ws-setting-copy">
                    <strong>Ma carte publique &amp; invitation</strong>
                    <p>Transmettez votre lien ou QR Code à vos correspondants pour échanger.</p>
                  </div>
                  <div className="ws-inline-actions-pair">
                    <button type="button" onClick={onOpenMyQr} className="ws-action-dark-btn">
                      <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>QR Code</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPublicKey(open => !open)}
                      className={`ws-inline-btn${showPublicKey ? ' is-active' : ''}`}
                      aria-expanded={showPublicKey}
                    >
                      {showPublicKey ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{showPublicKey ? 'Masquer carte' : 'Voir carte'}</span>
                    </button>
                  </div>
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

                <UnifiedShareBar
                  primaryUrl={inviteUrl || publicCard}
                  primaryLabel="Copier le lien"
                  secondaryCopyText={publicCard}
                  secondaryCopyLabel="Copier la carte"
                  copied={copied}
                  onCopy={onCopy}
                  onWhatsApp={() => onShareWhatsApp(inviteUrl || publicCard)}
                  onGmail={() => onShareGmail(inviteUrl || publicCard, `Invitation contact FASOLOCK — ${effectiveDisplayName}`)}
                />
              </div>

              {profil && (
                <div className="ws-setting-line">
                  <span className="ws-setting-row-icon" aria-hidden="true">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <div className="ws-setting-copy">
                    <strong>Identité SAS &amp; code de récupération</strong>
                    <p className="ws-mono-line">
                      {showFingerprintDetails
                        ? `SAS ${profil.sasCode} · ${profil.empreinte}`
                        : `Code SAS ${profil.sasCode}`}
                    </p>
                  </div>
                  <div className="ws-inline-actions-pair">
                    <button
                      type="button"
                      className="ws-inline-btn"
                      onClick={() => setShowFingerprintDetails(prev => !prev)}
                    >
                      {showFingerprintDetails ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{showFingerprintDetails ? 'Masquer' : 'Empreinte'}</span>
                    </button>
                    <button
                      type="button"
                      className="ws-inline-btn"
                      onClick={() => onCopy(profil.empreinte)}
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copier</span>
                    </button>
                    <button type="button" className="ws-action-dark-btn" onClick={onShowRecoveryCode}>
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Révocation</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="ws-setting-line is-column">
                <div className="ws-setting-row-head">
                  <span className="ws-setting-row-icon" aria-hidden="true">
                    <Download className="w-4 h-4" />
                  </span>
                  <div className="ws-setting-copy">
                    <strong>Sauvegarde complète, kit 24 mots &amp; rotation (perte/vol)</strong>
                    <p className="ws-mono-line">
                      {backupMeta
                        ? `Kit 24 mots configuré · ID ${backupMeta.backupId.slice(0, 12)}… · Séquence #${backupMeta.lastBackupSeq}`
                        : 'Aucun kit 24 mots confirmé pour cette identité. Générez-le avant toute exportation.'}
                    </p>
                  </div>
                </div>

                <div className="fl-backup-actions-grid">
                  <button
                    type="button"
                    className="ws-action-dark-btn"
                    disabled={isBackupBusy}
                    onClick={() => void onGenerateKit()}
                  >
                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{backupMeta ? 'Régénérer kit 24 mots' : 'Générer kit 24 mots'}</span>
                  </button>

                  <button
                    type="button"
                    className="ws-inline-btn"
                    disabled={!backupMeta || isBackupBusy}
                    onClick={onRequestExportVlkBackup}
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Exporter .vlkbackup</span>
                  </button>

                  <button
                    type="button"
                    className="ws-inline-btn"
                    disabled={!backupMeta || isBackupBusy}
                    onClick={onRequestUploadRemoteBackup}
                  >
                    <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sauvegarde serveur chiffrée</span>
                  </button>

                  <button
                    type="button"
                    className={`ws-inline-btn${showDryRun ? ' is-active' : ''}`}
                    disabled={!backupMeta || isBackupBusy}
                    onClick={() => {
                      setShowDryRun(prev => !prev);
                      setDryRunResult(null);
                    }}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Vérifier mes 24 mots (Dry-run)</span>
                  </button>

                  <button
                    type="button"
                    className="ws-inline-btn is-danger"
                    disabled={isBackupBusy}
                    onClick={onOpenRotationModal}
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Rotation après perte ou vol</span>
                  </button>
                </div>

                {showDryRun && (
                  <div className="fl-dryrun-panel">
                    <label htmlFor="setting-dryrun-mnemonic" className="ws-setting-hint">
                      Saisissez vos 24 mots sans les enregistrer pour vérifier qu’ils ouvrent ce compte :
                    </label>
                    <textarea
                      id="setting-dryrun-mnemonic"
                      rows={3}
                      className="cyber-textarea mono"
                      autoComplete="off"
                      spellCheck={false}
                      value={dryRunInput}
                      onChange={event => setDryRunInput(event.target.value)}
                      placeholder="Saisissez vos 24 mots séparés par des espaces…"
                    />
                    <div className="ws-inline-actions-pair">
                      <button
                        type="button"
                        className="ws-action-dark-btn"
                        disabled={isCheckingDryRun || !dryRunInput.trim()}
                        onClick={async () => {
                          setIsCheckingDryRun(true);
                          try {
                            const res = await onVerifyKitDryRun(dryRunInput);
                            setDryRunResult(res);
                            if (res.valid) {
                              setDryRunInput('');
                            }
                          } finally {
                            setIsCheckingDryRun(false);
                          }
                        }}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isCheckingDryRun ? 'Vérification…' : 'Tester mes 24 mots'}</span>
                      </button>
                    </div>
                    {dryRunResult && (
                      <p
                        className={`fl-dryrun-status${dryRunResult.valid ? ' is-ok' : ' is-err'}`}
                        role="status"
                      >
                        {dryRunResult.message}
                      </p>
                    )}
                  </div>
                )}

                {backupNotice && (
                  <p className="ws-profile-photo-note" role="status">{backupNotice}</p>
                )}
                {backupError && (
                  <p className="recovery-error" role="alert">{backupError}</p>
                )}
              </div>

              <div className="ws-setting-line is-column">
                <div className="ws-setting-row-head">
                  <span className="ws-setting-row-icon" aria-hidden="true">
                    <Ban className="w-4 h-4" />
                  </span>
                  <div className="ws-setting-copy">
                    <strong>Contacts bloqués ({blockedContacts.length})</strong>
                    <p>Un contact bloqué ne peut ni être sélectionné ni être déchiffré.</p>
                  </div>
                </div>

                {contacts.length > 0 && (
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
                          Bloquer un contact :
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

          {activeSection === 'preferences' && (
            <div className="ws-settings-list">
              <SettingsToggleRow
                id="setting-auto-archive-decrypt"
                icon={<Archive className="w-4 h-4" />}
                title="Archivage auto au déchiffrement"
                description="Enregistre chaque contenu vérifié dans votre coffre local après lecture."
                checked={settings.autoArchiveOnDecrypt}
                onToggle={value => onUpdateSettings({ autoArchiveOnDecrypt: value })}
              />

              <SettingsToggleRow
                id="setting-auto-archive-encrypt"
                icon={<Lock className="w-4 h-4" />}
                title="Archivage auto au chiffrement"
                description="Conserve une copie locale des enveloppes que vous scellez."
                checked={settings.autoArchiveOnEncrypt}
                onToggle={value => onUpdateSettings({ autoArchiveOnEncrypt: value })}
              />

              <SettingsToggleRow
                id="setting-auto-preview"
                icon={<FileText className="w-4 h-4" />}
                title="Aperçu intégré automatique"
                description="Affiche directement les images, PDF et textes déchiffrés."
                checked={settings.openPreviewAutomatically}
                onToggle={value => onUpdateSettings({ openPreviewAutomatically: value })}
              />

              <SettingsToggleRow
                id="setting-reveal-cipher"
                icon={<Eye className="w-4 h-4" />}
                title="Afficher le contenu technique par défaut"
                description="Déplie le bloc chiffré brut immédiatement après scellement."
                checked={settings.revealCipherByDefault}
                onToggle={value => onUpdateSettings({ revealCipherByDefault: value })}
              />

              <SettingsToggleRow
                id="setting-compact-lists"
                icon={<Sliders className="w-4 h-4" />}
                title="Listes compactes"
                description="Affiche plus de lignes simultanément dans Contacts et Coffre."
                checked={settings.compactLists}
                onToggle={value => onUpdateSettings({ compactLists: value })}
              />

              <div className="ws-setting-line">
                <span className="ws-setting-row-icon" aria-hidden="true">
                  <RotateCcw className="w-4 h-4" />
                </span>
                <div className="ws-setting-copy">
                  <strong>Valeurs recommandées</strong>
                  <p>Rétablit les réglages d’origine tout en conservant votre profil.</p>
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

          {activeSection === 'stockage' && (
            <div className="ws-settings-list">
              <div className="ws-setting-line">
                <span className="ws-setting-row-icon" aria-hidden="true">
                  <HardDrive className="w-4 h-4" />
                </span>
                <div className="ws-setting-copy">
                  <strong>Persistance du navigateur</strong>
                  <p>
                    {storageDiagnostics?.persisted === true
                      ? 'Stockage persistant accordé : vos données locales sont protégées contre l’effacement automatique.'
                      : storageDiagnostics?.persisted === false
                        ? 'Stockage temporaire : le navigateur peut libérer l’espace si le disque sature.'
                        : 'Statut de persistance en cours de vérification.'}
                  </p>
                </div>
                <div className="ws-inline-actions-pair">
                  {storageDiagnostics?.persistSupported && storageDiagnostics.persisted !== true && (
                    <button
                      type="button"
                      className="ws-action-dark-btn"
                      onClick={() => void onRequestStoragePersist()}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Protéger</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="ws-inline-btn is-tall"
                    disabled={isRefreshingStorage}
                    onClick={async () => {
                      setIsRefreshingStorage(true);
                      try {
                        await onRefreshStorageDiagnostics();
                      } finally {
                        setIsRefreshingStorage(false);
                      }
                    }}
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isRefreshingStorage ? 'Analyse…' : 'Actualiser'}</span>
                  </button>
                </div>
              </div>

              <div className="ws-storage-grid">
                <div className="ws-storage-card">
                  <span className="ws-storage-kicker">Espace utilisé / Quota</span>
                  <strong>
                    {storageDiagnostics?.usageBytes !== null && storageDiagnostics?.usageBytes !== undefined
                      ? formatFileSize(storageDiagnostics.usageBytes)
                      : 'Indisponible'}
                    {storageDiagnostics?.quotaBytes
                      ? ` / ${formatFileSize(storageDiagnostics.quotaBytes)}`
                      : ''}
                  </strong>
                  <small>Base locale chiffrée v2</small>
                </div>

                <div className="ws-storage-card">
                  <span className="ws-storage-kicker">Protection de session</span>
                  <strong>
                    {storageDiagnostics?.kdf?.kdfProfile === 'moderate'
                      ? 'Profil renforcé (256 Mo)'
                      : storageDiagnostics?.kdf?.kdfProfile === 'interactive'
                        ? 'Profil mobile allégé'
                        : 'Session active'}
                  </strong>
                  <small>
                    {storageDiagnostics?.kdf
                      ? `Format v2 authentifié · ${storageDiagnostics.kdf.kdfDurationMs} ms`
                      : 'Clés isolées en mémoire'}
                  </small>
                </div>
              </div>

              <div className="ws-setting-line is-column">
                <div className="ws-setting-row-head">
                  <span className="ws-setting-row-icon" aria-hidden="true">
                    <Database className="w-4 h-4" />
                  </span>
                  <div className="ws-setting-copy">
                    <strong>Magasins locaux chiffrés (base v2)</strong>
                    <p>Chaque enregistrement est authentifié et vérifié par relecture après écriture.</p>
                  </div>
                </div>

                <div className="ws-storage-counts">
                  <span><strong>{storageDiagnostics?.counts.contacts ?? 0}</strong>Contacts</span>
                  <span><strong>{storageDiagnostics?.counts.messages ?? 0}</strong>Messages</span>
                  <span><strong>{storageDiagnostics?.counts.fichiers ?? 0}</strong>Fichiers</span>
                  <span><strong>{storageDiagnostics?.counts.blocs ?? 0}</strong>Blocs</span>
                  <span><strong>{storageDiagnostics?.counts.vus ?? 0}</strong>Anti-rejeu</span>
                  <span><strong>{storageDiagnostics?.counts.meta ?? 0}</strong>Métadonnées</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
