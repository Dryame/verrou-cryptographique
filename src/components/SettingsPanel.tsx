import React, { useState } from 'react';
import {
  AlertTriangle,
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
  Fingerprint,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Smartphone,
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
  mobileTitle: string;
  subtitle: string;
}

const SETTINGS_SECTIONS: readonly SettingsSectionMeta[] = [
  {
    id: 'profil',
    title: 'Mon identité',
    mobileTitle: 'Identité',
    subtitle: 'Profil, photo & carte QR'
  },
  {
    id: 'securite',
    title: 'Sécurité & Sauvegarde',
    mobileTitle: 'Sécurité',
    subtitle: 'Verrouillage, Passkey & 24 mots'
  },
  {
    id: 'preferences',
    title: 'Application & Coffre',
    mobileTitle: 'Coffre & App',
    subtitle: 'PWA, archivage & stockage'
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
  recoveryCodeInput: string;
  onRecoveryCodeInputChange: (value: string) => void;
  recoveryError: string;
  recoveryNotice: string;
  isRevokingIdentity: boolean;
  onRevokeIdentity: () => void;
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
  passkeySupported: boolean;
  passkeyEnrolled: boolean;
  isPasskeyBusy: boolean;
  passkeyNotice: string;
  passkeyError: string;
  onEnrollPasskey: (currentPassphrase: string) => Promise<void>;
  onRemovePasskey: () => void;
}

function IdentitySettingsSection({
  effectiveDisplayName,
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
  onOpenMyQr,
  settings,
  onUpdateSettings
}: Pick<
  SettingsPanelProps,
  | 'sessionUsername'
  | 'profil'
  | 'profilePhoto'
  | 'profilePhotoNotice'
  | 'profilePhotoInput'
  | 'onProfilePhotoChange'
  | 'onRemoveProfilePhoto'
  | 'publicCard'
  | 'inviteUrl'
  | 'copied'
  | 'onCopy'
  | 'onShareWhatsApp'
  | 'onShareGmail'
  | 'onOpenMyQr'
  | 'settings'
  | 'onUpdateSettings'
> & { effectiveDisplayName: string }) {
  const [showPublicKey, setShowPublicKey] = useState(false);

  return (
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

      <div className="ws-setting-line is-column">
        <div className="ws-account-card-head">
          <span className="ws-setting-row-icon" aria-hidden="true">
            <KeyRound className="w-4 h-4" />
          </span>
          <div className="ws-setting-copy">
            <strong>Ma carte &amp; Code SAS</strong>
            <p className="ws-mono-line">
              {profil ? `Code ${profil.sasCode}` : 'Partagez votre lien ou QR Code.'}
            </p>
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
              <span>{showPublicKey ? 'Masquer' : 'Carte'}</span>
            </button>
          </div>
        </div>

        {showPublicKey && (
          <textarea
            readOnly
            value={publicCard}
            aria-label="Ma carte de contact FASOLOCK"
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
    </div>
  );
}

function SecuritySettingsSection({
  profil,
  settings,
  onUpdateSettings,
  onLockNow,
  onShowRecoveryCode,
  recoveryCodeInput,
  onRecoveryCodeInputChange,
  recoveryError,
  recoveryNotice,
  isRevokingIdentity,
  onRevokeIdentity,
  contacts,
  blockedContacts,
  unblockedContacts,
  onToggleBlock,
  backupMeta,
  isBackupBusy,
  backupNotice,
  backupError,
  onGenerateKit,
  onRequestExportVlkBackup,
  onRequestUploadRemoteBackup,
  onVerifyKitDryRun,
  onOpenRotationModal,
  passkeySupported,
  passkeyEnrolled,
  isPasskeyBusy,
  passkeyNotice,
  passkeyError,
  onEnrollPasskey,
  onRemovePasskey
}: Pick<
  SettingsPanelProps,
  | 'profil'
  | 'settings'
  | 'onUpdateSettings'
  | 'onLockNow'
  | 'onShowRecoveryCode'
  | 'recoveryCodeInput'
  | 'onRecoveryCodeInputChange'
  | 'recoveryError'
  | 'recoveryNotice'
  | 'isRevokingIdentity'
  | 'onRevokeIdentity'
  | 'contacts'
  | 'backupMeta'
  | 'isBackupBusy'
  | 'backupNotice'
  | 'backupError'
  | 'onGenerateKit'
  | 'onRequestExportVlkBackup'
  | 'onRequestUploadRemoteBackup'
  | 'onVerifyKitDryRun'
  | 'onOpenRotationModal'
  | 'passkeySupported'
  | 'passkeyEnrolled'
  | 'isPasskeyBusy'
  | 'passkeyNotice'
  | 'passkeyError'
  | 'onEnrollPasskey'
  | 'onRemovePasskey'
> & {
  blockedContacts: Contact[];
  unblockedContacts: Contact[];
  onToggleBlock: (fingerprint: string) => void;
}) {
  const [showDryRun, setShowDryRun] = useState(false);
  const [dryRunInput, setDryRunInput] = useState('');
  const [dryRunResult, setDryRunResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [isCheckingDryRun, setIsCheckingDryRun] = useState(false);
  const [showRevokeForm, setShowRevokeForm] = useState(false);
  const [showPasskeyEnroll, setShowPasskeyEnroll] = useState(false);
  const [passkeySecretInput, setPasskeySecretInput] = useState('');

  return (
    <div className="ws-settings-list is-clean-rows">
      <div className="ws-settings-group-label">Session &amp; verrouillage</div>
      <div className="ws-setting-line">
        <span className="ws-setting-row-icon" aria-hidden="true">
          <Clock className="w-4 h-4" />
        </span>
          <div className="ws-setting-copy">
            <label htmlFor="setting-autolock">Verrouillage auto</label>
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
          description="Protège dès que l’onglet passe en arrière-plan."
          checked={settings.autoLockOnHidden}
          onToggle={value => onUpdateSettings({ autoLockOnHidden: value })}
        />

        <div className="ws-setting-line">
          <span className="ws-setting-row-icon" aria-hidden="true">
            <Copy className="w-4 h-4" />
          </span>
          <div className="ws-setting-copy">
            <label htmlFor="setting-clipboard-clear">Effacement presse-papiers</label>
            <p>Efface après copie sensible (selon navigateur).</p>
          </div>
          <select
            id="setting-clipboard-clear"
            className="ws-setting-select"
            value={settings.clipboardAutoClearSeconds}
            onChange={event =>
              onUpdateSettings({
                clipboardAutoClearSeconds: Number(event.target.value) as 0 | 30 | 45 | 90
              })
            }
          >
            <option value={0}>Désactivé</option>
            <option value={30}>30 s</option>
            <option value={45}>45 s</option>
            <option value={90}>90 s</option>
          </select>
        </div>

      <div className="ws-settings-group-label">Accès &amp; sauvegarde</div>
      <div className="ws-setting-line is-column">
        <div className="ws-setting-row-head">
            <span className="ws-setting-row-icon" aria-hidden="true">
              <Fingerprint className="w-4 h-4" />
            </span>
            <div className="ws-setting-copy">
              <strong>Passkey (WebAuthn PRF)</strong>
              <p>
                {!passkeySupported
                  ? 'Indisponible ici. Phrase secrète active.'
                  : passkeyEnrolled
                    ? 'Passkey active (phrase secrète conservée en secours).'
                    : 'Déverrouillage rapide par biométrie.'}
              </p>
            </div>
          <div className="ws-inline-actions-pair">
            {passkeySupported && !passkeyEnrolled && (
              <button
                type="button"
                className="ws-action-dark-btn"
                disabled={isPasskeyBusy}
                onClick={() => setShowPasskeyEnroll(prev => !prev)}
              >
                <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showPasskeyEnroll ? 'Fermer' : 'Activer'}</span>
              </button>
            )}
            {passkeyEnrolled && (
              <button
                type="button"
                className="ws-inline-btn is-danger"
                disabled={isPasskeyBusy}
                onClick={onRemovePasskey}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retirer</span>
              </button>
            )}
          </div>
        </div>

        {showPasskeyEnroll && !passkeyEnrolled && (
          <div className="fl-dryrun-panel">
            <label htmlFor="setting-passkey-secret" className="ws-setting-hint">
              Confirmez votre phrase secrète actuelle pour la sceller avec votre Passkey locale :
            </label>
            <input
              id="setting-passkey-secret"
              type="password"
              autoComplete="current-password"
              value={passkeySecretInput}
              onChange={event => setPasskeySecretInput(event.target.value)}
              placeholder="Votre phrase secrète actuelle"
              className="cyber-input"
            />
            <div className="ws-inline-actions-pair">
              <button
                type="button"
                className="ws-action-dark-btn"
                disabled={isPasskeyBusy || !passkeySecretInput}
                onClick={async () => {
                  try {
                    await onEnrollPasskey(passkeySecretInput);
                    setPasskeySecretInput('');
                    setShowPasskeyEnroll(false);
                  } catch {
                    // Notice/error handled by hook
                  }
                }}
              >
                <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isPasskeyBusy ? 'Configuration…' : 'Lier cette Passkey'}</span>
              </button>
            </div>
          </div>
        )}

        {passkeyNotice && <p className="ws-profile-photo-note" role="status">{passkeyNotice}</p>}
        {passkeyError && <p className="recovery-error" role="alert">{passkeyError}</p>}
      </div>

      <div className="ws-setting-line">
        <span className="ws-setting-row-icon" aria-hidden="true">
          <LogOut className="w-4 h-4" />
        </span>
        <div className="ws-setting-copy">
          <strong>Session active</strong>
          <p>Fermez votre session sur cet appareil.</p>
        </div>
        <button type="button" className="ws-action-dark-btn" onClick={onLockNow}>
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>Verrouiller</span>
        </button>
      </div>

      <div className="ws-setting-line is-column">
        <div className="ws-setting-row-head">
          <span className="ws-setting-row-icon" aria-hidden="true">
            <Download className="w-4 h-4" />
          </span>
          <div className="ws-setting-copy">
            <strong>Kit 24 mots &amp; sauvegarde</strong>
            <p className="ws-mono-line">
              {backupMeta
                ? `Kit actif · Révision #${backupMeta.lastBackupSeq}`
                : 'Générez vos 24 mots pour sauvegarder votre accès.'}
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
            <span>{backupMeta ? 'Régénérer 24 mots' : 'Générer 24 mots'}</span>
          </button>

          <button
            type="button"
            className="ws-inline-btn"
            disabled={!backupMeta || isBackupBusy}
            onClick={onRequestExportVlkBackup}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Exporter .vlk</span>
          </button>

          <button
            type="button"
            className="ws-inline-btn"
            disabled={!backupMeta || isBackupBusy}
            onClick={onRequestUploadRemoteBackup}
          >
            <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sauvegarde en ligne</span>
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
                    if (res.valid) setDryRunInput('');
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
              <p className={`fl-dryrun-status${dryRunResult.valid ? ' is-ok' : ' is-err'}`} role="status">
                {dryRunResult.message}
              </p>
            )}
          </div>
        )}

        {backupNotice && <p className="ws-profile-photo-note" role="status">{backupNotice}</p>}
        {backupError && <p className="recovery-error" role="alert">{backupError}</p>}
      </div>

      <div className="ws-settings-group-label">Urgence &amp; blocage</div>
      <div className="ws-setting-line is-column">
        <div className="ws-setting-row-head">
          <span className="ws-setting-row-icon" aria-hidden="true">
            <ShieldAlert className="w-4 h-4" />
          </span>
          <div className="ws-setting-copy">
            <strong>Révocation &amp; Urgence</strong>
            <p>Code d’urgence, renouvellement ou révocation.</p>
          </div>
        </div>

        <div className="fl-backup-actions-grid">
          {profil && (
            <button type="button" className="ws-inline-btn" onClick={onShowRecoveryCode}>
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Voir code de révocation</span>
            </button>
          )}

          <button
            type="button"
            className="ws-inline-btn is-danger"
            disabled={isBackupBusy}
            onClick={onOpenRotationModal}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Renouveler (perte/vol)</span>
          </button>

          <button
            type="button"
            className={`ws-inline-btn is-danger${showRevokeForm ? ' is-active' : ''}`}
            onClick={() => setShowRevokeForm(prev => !prev)}
            aria-expanded={showRevokeForm}
          >
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Révoquer avec un code</span>
          </button>
        </div>

        {recoveryNotice && <p className="ws-profile-photo-note" role="status">{recoveryNotice}</p>}

        {showRevokeForm && (
          <div className="fl-revoke-panel">
            <label htmlFor="settings-recovery-code" className="ws-setting-hint">
              Saisissez le code de révocation de l’accès à désactiver :
            </label>
            <textarea
              id="settings-recovery-code"
              rows={3}
              value={recoveryCodeInput}
              onChange={event => onRecoveryCodeInputChange(event.target.value)}
              className="cyber-textarea mono"
              autoComplete="off"
              spellCheck={false}
              placeholder="Collez ici votre code de révocation…"
            />
            <p className="recovery-warning">
              La révocation bloque définitivement l’accès ciblé pour vos correspondants.
            </p>
            {recoveryError && <p className="recovery-error" role="alert">{recoveryError}</p>}
            <div className="fl-revoke-panel-actions">
              <button
                type="button"
                className="ws-inline-btn is-danger is-tall"
                onClick={onRevokeIdentity}
                disabled={isRevokingIdentity || !recoveryCodeInput.trim()}
              >
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                <span>{isRevokingIdentity ? 'Révocation en cours…' : 'Confirmer la révocation'}</span>
              </button>
              <button
                type="button"
                className="ws-inline-btn is-tall"
                onClick={() => setShowRevokeForm(false)}
              >
                <span>Annuler</span>
              </button>
            </div>
          </div>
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
                    onClick={() => onToggleBlock(contact.empreinte)}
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
                    onToggleBlock(event.target.value);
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
  );
}

function ApplicationVaultSettingsSection({
  settings,
  onUpdateSettings,
  storageDiagnostics,
  onRefreshStorageDiagnostics,
  onRequestStoragePersist
}: Pick<
  SettingsPanelProps,
  | 'settings'
  | 'onUpdateSettings'
  | 'storageDiagnostics'
  | 'onRefreshStorageDiagnostics'
  | 'onRequestStoragePersist'
>) {
  const [resetNotice, setResetNotice] = useState('');
  const [isRefreshingStorage, setIsRefreshingStorage] = useState(false);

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

  const handleResetDefaults = () => {
    onUpdateSettings({
      ...DEFAULT_WORKSPACE_SETTINGS,
      displayName: settings.displayName
    });
    setResetNotice('Réglages rétablis.');
    window.setTimeout(() => setResetNotice(''), 2500);
  };

  return (
    <div className="ws-settings-list is-clean-rows">
      <div className="ws-settings-group-label">Application &amp; stockage</div>
      <div className="ws-setting-line">
        <span className="ws-setting-row-icon" aria-hidden="true">
          <Smartphone className="w-4 h-4" />
        </span>
        <div className="ws-setting-copy">
          <strong>Application hors ligne</strong>
          <p>Installez FASOLOCK sur votre appareil.</p>
        </div>
        <PWAInstallButton
          className="ws-action-dark-btn"
          label="Installer"
          showInstalledBadge
          showManualFallback
        />
      </div>

      <div className="ws-settings-group-label">Comportement du coffre</div>
      <SettingsToggleRow
        id="setting-auto-archive-decrypt"
        icon={<Archive className="w-4 h-4" />}
        title="Archiver à l’ouverture"
        description="Enregistre les échanges reçus dans le coffre."
        checked={settings.autoArchiveOnDecrypt}
        onToggle={value => onUpdateSettings({ autoArchiveOnDecrypt: value })}
      />

      <SettingsToggleRow
        id="setting-auto-archive-encrypt"
        icon={<Lock className="w-4 h-4" />}
        title="Archiver à l’envoi"
        description="Garde une copie locale des envois."
        checked={settings.autoArchiveOnEncrypt}
        onToggle={value => onUpdateSettings({ autoArchiveOnEncrypt: value })}
      />

      <SettingsToggleRow
        id="setting-auto-preview"
        icon={<FileText className="w-4 h-4" />}
        title="Aperçu automatique"
        description="Affiche les images et textes ouverts."
        checked={settings.openPreviewAutomatically}
        onToggle={value => onUpdateSettings({ openPreviewAutomatically: value })}
      />

      <SettingsToggleRow
        id="setting-compact-lists"
        icon={<Sliders className="w-4 h-4" />}
        title="Affichage compact"
        description="Condense les listes Contacts et Coffre."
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

      {resetNotice && <p className="ws-profile-photo-note" role="status">{resetNotice}</p>}
    </div>
  );
}

export function SettingsPanel(props: SettingsPanelProps) {
  const normalizedSection: Exclude<SettingsSectionId, 'stockage'> =
    props.activeSection === 'stockage' ? 'preferences' : props.activeSection;

  const blockedSet = new Set(props.settings.blockedContactFingerprints);
  const blockedContacts = props.contacts.filter(contact => blockedSet.has(contact.empreinte));
  const unblockedContacts = props.contacts.filter(contact => !blockedSet.has(contact.empreinte));

  const handleToggleBlock = (fingerprint: string) => {
    const next = blockedSet.has(fingerprint)
      ? props.settings.blockedContactFingerprints.filter(item => item !== fingerprint)
      : [...props.settings.blockedContactFingerprints, fingerprint];
    props.onUpdateSettings({ blockedContactFingerprints: next });
  };

  const effectiveDisplayName = props.settings.displayName.trim() || props.sessionUsername;
  const activeMeta =
    SETTINGS_SECTIONS.find(item => item.id === normalizedSection) ?? SETTINGS_SECTIONS[0];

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
                onClick={() => props.onSelectSection(section.id)}
                className={`ws-settings-nav-item${isActive ? ' active' : ''}`}
                aria-current={isActive ? 'true' : undefined}
              >
                <span className="ws-settings-nav-icon">{renderSectionIcon(section.id)}</span>
                <span className="ws-settings-nav-copy">
                  <strong className="ws-settings-title-full">{section.title}</strong>
                  <strong className="ws-settings-title-short">{section.mobileTitle}</strong>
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
          <div className="ws-tab-card-title">
            <h3>{activeMeta.title}</h3>
            <p>{activeMeta.subtitle}</p>
          </div>
        </header>

        <div className="ws-tab-card-body">
          {normalizedSection === 'profil' && (
            <IdentitySettingsSection
              effectiveDisplayName={effectiveDisplayName}
              sessionUsername={props.sessionUsername}
              profil={props.profil}
              profilePhoto={props.profilePhoto}
              profilePhotoNotice={props.profilePhotoNotice}
              profilePhotoInput={props.profilePhotoInput}
              onProfilePhotoChange={props.onProfilePhotoChange}
              onRemoveProfilePhoto={props.onRemoveProfilePhoto}
              publicCard={props.publicCard}
              inviteUrl={props.inviteUrl}
              copied={props.copied}
              onCopy={props.onCopy}
              onShareWhatsApp={props.onShareWhatsApp}
              onShareGmail={props.onShareGmail}
              onOpenMyQr={props.onOpenMyQr}
              settings={props.settings}
              onUpdateSettings={props.onUpdateSettings}
            />
          )}

          {normalizedSection === 'securite' && (
            <SecuritySettingsSection
              profil={props.profil}
              settings={props.settings}
              onUpdateSettings={props.onUpdateSettings}
              onLockNow={props.onLockNow}
              onShowRecoveryCode={props.onShowRecoveryCode}
              recoveryCodeInput={props.recoveryCodeInput}
              onRecoveryCodeInputChange={props.onRecoveryCodeInputChange}
              recoveryError={props.recoveryError}
              recoveryNotice={props.recoveryNotice}
              isRevokingIdentity={props.isRevokingIdentity}
              onRevokeIdentity={props.onRevokeIdentity}
              contacts={props.contacts}
              blockedContacts={blockedContacts}
              unblockedContacts={unblockedContacts}
              onToggleBlock={handleToggleBlock}
              backupMeta={props.backupMeta}
              isBackupBusy={props.isBackupBusy}
              backupNotice={props.backupNotice}
              backupError={props.backupError}
              onGenerateKit={props.onGenerateKit}
              onRequestExportVlkBackup={props.onRequestExportVlkBackup}
              onRequestUploadRemoteBackup={props.onRequestUploadRemoteBackup}
              onVerifyKitDryRun={props.onVerifyKitDryRun}
              onOpenRotationModal={props.onOpenRotationModal}
              passkeySupported={props.passkeySupported}
              passkeyEnrolled={props.passkeyEnrolled}
              isPasskeyBusy={props.isPasskeyBusy}
              passkeyNotice={props.passkeyNotice}
              passkeyError={props.passkeyError}
              onEnrollPasskey={props.onEnrollPasskey}
              onRemovePasskey={props.onRemovePasskey}
            />
          )}

          {normalizedSection === 'preferences' && (
            <ApplicationVaultSettingsSection
              settings={props.settings}
              onUpdateSettings={props.onUpdateSettings}
              storageDiagnostics={props.storageDiagnostics}
              onRefreshStorageDiagnostics={props.onRefreshStorageDiagnostics}
              onRequestStoragePersist={props.onRequestStoragePersist}
            />
          )}
        </div>
      </div>
    </div>
  );
}
