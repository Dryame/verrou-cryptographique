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
  id: Exclude<SettingsSectionId, 'stockage'>;
  title: string;
  subtitle: string;
}

const SETTINGS_SECTIONS: readonly SettingsSectionMeta[] = [
  {
    id: 'profil',
    title: 'Profil & Session',
    subtitle: 'Identité et verrouillage'
  },
  {
    id: 'securite',
    title: 'Clés & Sauvegarde',
    subtitle: 'Carte publique, 24 mots et blocages'
  },
  {
    id: 'preferences',
    title: 'Coffre & Stockage',
    subtitle: 'Archivage, aperçu et persistance'
  }
];

function renderSectionIcon(id: SettingsSectionId) {
  switch (id) {
    case 'profil':
      return <User className="w-4 h-4" aria-hidden="true" />;
    case 'securite':
      return <ShieldCheck className="w-4 h-4" aria-hidden="true" />;
    case 'preferences':
    case 'stockage':
      return <Sliders className="w-4 h-4" aria-hidden="true" />;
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
  const [resetNotice, setResetNotice] = useState('');
  const [isRefreshingStorage, setIsRefreshingStorage] = useState(false);
  const [showDryRun, setShowDryRun] = useState(false);
  const [dryRunInput, setDryRunInput] = useState('');
  const [dryRunResult, setDryRunResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [isCheckingDryRun, setIsCheckingDryRun] = useState(false);

  const normalizedSection: Exclude<SettingsSectionId, 'stockage'> =
    activeSection === 'stockage' ? 'preferences' : activeSection;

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
    setResetNotice('Réglages rétablis.');
    window.setTimeout(() => setResetNotice(''), 2500);
  };

  const effectiveDisplayName = settings.displayName.trim() || sessionUsername;
  const activeMeta =
    SETTINGS_SECTIONS.find(item => item.id === normalizedSection) ?? SETTINGS_SECTIONS[0];

  const storageStatusText =
    storageDiagnostics?.persisted === true
      ? 'Stockage persistant protégé'
      : storageDiagnostics?.persisted === false
        ? 'Stockage temporaire navigateur'
        : 'Vérification en cours';

  const usageLabel =
    storageDiagnostics?.usageBytes !== null && storageDiagnostics?.usageBytes !== undefined
      ? `${formatFileSize(storageDiagnostics.usageBytes)}${storageDiagnostics.quotaBytes ? ` / ${formatFileSize(storageDiagnostics.quotaBytes)}` : ''}`
      : 'Quota local actif';

  return (
    <div className="ws-tab-grid ws-tab-grid--menu">
      <nav className="ws-tab-card ws-settings-nav-card" aria-label="Catégories des paramètres">
        <div className="ws-settings-menu-list">
          {SETTINGS_SECTIONS.map(section => {
            const isActive = section.id === normalizedSection;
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
          {normalizedSection === 'profil' && (
            <div className="ws-settings-list is-clean-rows">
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
                      aria-label={profilePhoto ? 'Changer la photo' : 'Ajouter une photo'}
                      title="Changer la photo"
                    >
                      <Camera className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="ws-profile-photo-info">
                    <div className="ws-profile-name-field">
                      <label htmlFor="setting-display-name" className="ws-setting-hint">
                        Nom affiché ({sessionUsername})
                      </label>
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
                    <div className="ws-profile-photo-actions">
                      <button
                        type="button"
                        className="ws-inline-btn is-tall"
                        onClick={() => profilePhotoInput.current?.click()}
                      >
                        <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{profilePhoto ? 'Changer la photo' : 'Ajouter une photo'}</span>
                      </button>
                      {profilePhoto && (
                        <button
                          type="button"
                          className="ws-inline-btn is-danger"
                          onClick={onRemoveProfilePhoto}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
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

              <div className="ws-setting-line">
                <span className="ws-setting-row-icon" aria-hidden="true">
                  <Clock className="w-4 h-4" />
                </span>
                <div className="ws-setting-copy">
                  <label htmlFor="setting-autolock">Verrouillage automatique</label>
                  <p>Ferme la session après inactivité.</p>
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
                  <option value={5}>5 min</option>
                  <option value={15}>15 min</option>
                  <option value={30}>30 min</option>
                </select>
              </div>

              <SettingsToggleRow
                id="setting-autolock-hidden"
                icon={<Lock className="w-4 h-4" />}
                title="Verrouiller si onglet masqué"
                description="Protège la session dès que l’onglet passe en arrière-plan."
                checked={settings.autoLockOnHidden}
                onToggle={value => onUpdateSettings({ autoLockOnHidden: value })}
              />

              <div className="ws-setting-line">
                <span className="ws-setting-row-icon" aria-hidden="true">
                  <LogOut className="w-4 h-4" />
                </span>
                <div className="ws-setting-copy">
                  <strong>Application &amp; session</strong>
                  <p>Installez l’app locale ou verrouillez immédiatement.</p>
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

          {normalizedSection === 'securite' && (
            <div className="ws-settings-list is-clean-rows">
              <div className="ws-setting-line is-column">
                <div className="ws-account-card-head">
                  <span className="ws-setting-row-icon" aria-hidden="true">
                    <KeyRound className="w-4 h-4" />
                  </span>
                  <div className="ws-setting-copy">
                    <strong>Carte publique &amp; Code SAS</strong>
                    <p className="ws-mono-line">
                      {profil
                        ? `SAS ${profil.sasCode} · ${profil.empreinte.slice(0, 12)}…${profil.empreinte.slice(-8)}`
                        : 'Partagez votre lien ou QR Code avec vos correspondants.'}
                    </p>
                  </div>
                  <div className="ws-inline-actions-pair">
                    <button type="button" onClick={onOpenMyQr} className="ws-action-dark-btn">
                      <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>QR Code</span>
                    </button>
                    {profil && (
                      <button
                        type="button"
                        className="ws-inline-btn"
                        onClick={() => onCopy(profil.empreinte)}
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Empreinte</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowPublicKey(open => !open)}
                      className={`ws-inline-btn${showPublicKey ? ' is-active' : ''}`}
                      aria-expanded={showPublicKey}
                    >
                      {showPublicKey ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{showPublicKey ? 'Masquer' : 'Carte'}</span>
                    </button>
                    {profil && (
                      <button type="button" className="ws-inline-btn" onClick={onShowRecoveryCode}>
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Révocation</span>
                      </button>
                    )}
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

              <div className="ws-setting-line is-column">
                <div className="ws-setting-row-head">
                  <span className="ws-setting-row-icon" aria-hidden="true">
                    <Download className="w-4 h-4" />
                  </span>
                  <div className="ws-setting-copy">
                    <strong>Sauvegarde &amp; Kit 24 mots</strong>
                    <p className="ws-mono-line">
                      {backupMeta
                        ? `Kit configuré · ID ${backupMeta.backupId.slice(0, 10)}… · Révision #${backupMeta.lastBackupSeq}`
                        : 'Générez votre phrase de 24 mots pour sauvegarder ou restaurer votre coffre.'}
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
                    <span>Sauvegarde serveur</span>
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
                    <span>Tester 24 mots</span>
                  </button>

                  <button
                    type="button"
                    className="ws-inline-btn is-danger"
                    disabled={isBackupBusy}
                    onClick={onOpenRotationModal}
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Rotation perte/vol</span>
                  </button>
                </div>

                {showDryRun && (
                  <div className="fl-dryrun-panel">
                    <label htmlFor="setting-dryrun-mnemonic" className="ws-setting-hint">
                      Test hors ligne (rien n’est enregistré) :
                    </label>
                    <textarea
                      id="setting-dryrun-mnemonic"
                      rows={2}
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
                        <span>{isCheckingDryRun ? 'Vérification…' : 'Vérifier'}</span>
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

              {contacts.length > 0 && (
                <div className="ws-setting-line is-column">
                  <div className="ws-setting-row-head">
                    <span className="ws-setting-row-icon" aria-hidden="true">
                      <Ban className="w-4 h-4" />
                    </span>
                    <div className="ws-setting-copy">
                      <strong>Contacts bloqués ({blockedContacts.length})</strong>
                      <p>Empêche toute sélection ou lecture depuis un correspondant bloqué.</p>
                    </div>
                  </div>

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
                        Bloquer :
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
                </div>
              )}
            </div>
          )}

          {normalizedSection === 'preferences' && (
            <div className="ws-settings-list is-clean-rows">
              <SettingsToggleRow
                id="setting-auto-archive-decrypt"
                icon={<Archive className="w-4 h-4" />}
                title="Archivage auto au déchiffrement"
                description="Enregistre automatiquement les échanges vérifiés dans votre coffre."
                checked={settings.autoArchiveOnDecrypt}
                onToggle={value => onUpdateSettings({ autoArchiveOnDecrypt: value })}
              />

              <SettingsToggleRow
                id="setting-auto-archive-encrypt"
                icon={<Lock className="w-4 h-4" />}
                title="Archivage auto au chiffrement"
                description="Conserve une copie locale des enveloppes scellées."
                checked={settings.autoArchiveOnEncrypt}
                onToggle={value => onUpdateSettings({ autoArchiveOnEncrypt: value })}
              />

              <SettingsToggleRow
                id="setting-auto-preview"
                icon={<FileText className="w-4 h-4" />}
                title="Aperçu intégré automatique"
                description="Affiche directement les images et documents déchiffrés."
                checked={settings.openPreviewAutomatically}
                onToggle={value => onUpdateSettings({ openPreviewAutomatically: value })}
              />

              <SettingsToggleRow
                id="setting-compact-lists"
                icon={<Sliders className="w-4 h-4" />}
                title="Affichage compact"
                description="Densifie les listes dans Contacts et Coffre."
                checked={settings.compactLists}
                onToggle={value => onUpdateSettings({ compactLists: value })}
              />

              <div className="ws-setting-line">
                <span className="ws-setting-row-icon" aria-hidden="true">
                  <HardDrive className="w-4 h-4" />
                </span>
                <div className="ws-setting-copy">
                  <strong>Stockage local</strong>
                  <p className="ws-mono-line">{storageStatusText} · {usageLabel}</p>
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
                  <button type="button" className="ws-inline-btn is-tall" onClick={handleResetDefaults}>
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Réinitialiser</span>
                  </button>
                </div>
              </div>

              {resetNotice && (
                <p className="ws-profile-photo-note" role="status">{resetNotice}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
