import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CloudDownload,
  Eye,
  EyeOff,
  FileArchive,
  Fingerprint,
  KeyRound,
  Lock,
  LogIn,
  RotateCcw,
  ShieldCheck,
  Upload,
  User,
  UserPlus,
  Zap
} from 'lucide-react';
import type { BackupProgressInfo } from '../crypto/backupService';
import { formatFileSize } from '../utils/filePreview';
import { sanitizeProgressStage } from '../utils/uiMessages';
import { FasoLockLogo } from './BrandChrome';

export type AuthScreenMode = 'login' | 'register' | 'restore';

interface AuthSplitScreenProps {
  authMode: AuthScreenMode;
  onAuthModeChange: (mode: AuthScreenMode) => void;
  loginUser: string;
  onLoginUserChange: (value: string) => void;
  loginPass: string;
  onLoginPassChange: (value: string) => void;
  loginPassConfirm: string;
  onLoginPassConfirmChange: (value: string) => void;
  rememberUser: boolean;
  onRememberUserChange: (value: boolean) => void;
  loginError: string;
  pendingNotice?: string;
  recoveryNotice: string;
  onSubmitLogin: (event: React.FormEvent) => void;
  onBackHome: () => void;
  isRestoringBackup?: boolean;
  restoreProgress?: BackupProgressInfo | null;
  onRestoreBackup?: (params: {
    source: 'file' | 'remote';
    file: File | null;
    mnemonic: string;
    newPassword: string;
    newPasswordConfirm: string;
  }) => Promise<void>;
  canUnlockWithPasskey?: boolean;
  isPasskeyUnlocking?: boolean;
  onPasskeyUnlock?: () => void;
}

interface PassphraseFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  autoComplete: string;
  onChange: (value: string) => void;
}

function PassphraseField({ id, label, placeholder, value, autoComplete, onChange }: PassphraseFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <>
      <label htmlFor={id} className="auth-input-label">
        <Lock className="w-4 h-4" aria-hidden="true" />
        <span>{label}</span>
      </label>
      <div className="auth-input-shell">
        <span className="auth-input-icon" aria-hidden="true">
          <Lock className="w-4 h-4" />
        </span>
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          placeholder={placeholder}
          value={value}
          onChange={event => onChange(event.target.value)}
          className="auth-input-control"
          autoComplete={autoComplete}
        />
        <button
          type="button"
          className="auth-input-eye"
          onClick={() => setVisible(prev => !prev)}
          aria-label={visible ? `Masquer : ${label}` : `Afficher : ${label}`}
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </>
  );
}

function PassphraseStrengthMeter({ value }: { value: string }) {
  const hasLen12 = value.length >= 12;
  const hasLen16 = value.length >= 16;
  const hasVariety =
    (/[a-z]/.test(value) ? 1 : 0) +
    (/[A-Z]/.test(value) ? 1 : 0) +
    (/\d/.test(value) ? 1 : 0) +
    (/[^A-Za-z0-9]/.test(value) ? 1 : 0);

  const score = !value
    ? 0
    : !hasLen12
      ? 1
      : hasLen16 && hasVariety >= 3
        ? 4
        : hasVariety >= 3 || hasLen16
          ? 3
          : 2;

  const tone = score <= 1 ? 'is-weak' : score === 2 ? 'is-fair' : score === 3 ? 'is-good' : 'is-strong';
  const statusLabel = !hasLen12
    ? `Robustesse : insuffisante (${12 - value.length} car. restants)`
    : score === 4
      ? 'Robustesse : excellente'
      : score === 3
        ? 'Robustesse : forte'
        : 'Robustesse : correcte';

  return (
    <div className="auth-pass-strength" aria-live="polite">
      <div className="auth-pass-strength-bars" aria-hidden="true">
        {[1, 2, 3, 4].map(level => (
          <span key={level} className={`auth-pass-bar ${score >= level ? tone : ''}`} />
        ))}
      </div>
      <div className="auth-pass-strength-meta">
        <span>{statusLabel}</span>
        <span>{value.length}/12+ car.</span>
      </div>
    </div>
  );
}

export function AuthSplitScreen({
  authMode,
  onAuthModeChange,
  loginUser,
  onLoginUserChange,
  loginPass,
  onLoginPassChange,
  loginPassConfirm,
  onLoginPassConfirmChange,
  rememberUser,
  onRememberUserChange,
  loginError,
  pendingNotice,
  recoveryNotice,
  onSubmitLogin,
  onBackHome,
  isRestoringBackup = false,
  restoreProgress = null,
  onRestoreBackup,
  canUnlockWithPasskey = false,
  isPasskeyUnlocking = false,
  onPasskeyUnlock
}: AuthSplitScreenProps) {
  const [restoreSource, setRestoreSource] = useState<'file' | 'remote'>('file');
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreMnemonic, setRestoreMnemonic] = useState('');
  const [restorePass, setRestorePass] = useState('');
  const [restorePassConfirm, setRestorePassConfirm] = useState('');

  const isRegister = authMode === 'register';
  const isRestore = authMode === 'restore';
  const isUsernameFilled = loginUser.trim().length > 0;

  return (
    <div className="verrou-app login-page">
      <main className="auth-viewport">
        <div className="auth-split-shell">
          <aside className="auth-split-showcase" aria-label="Présentation sécurité FASOLOCK">
            <div className="auth-showcase-inner">
              <div className="auth-showcase-top">
                <FasoLockLogo inverted size="lg" className="auth-showcase-logo" />
              </div>

              <div className="auth-showcase-copy">
                <h2>
                  Votre sécurité,
                  <br />
                  notre{' '}
                  <span className="auth-hero-accent">
                    priorité
                    <svg viewBox="0 0 185 16" fill="none" aria-hidden="true">
                      <path
                        d="M3 11.5C52 3 128 2.5 182 8.5"
                        stroke="#f2b705"
                        strokeWidth="4.2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </h2>
              </div>
            </div>
          </aside>

          <section className="auth-split-form-pane" aria-labelledby="login-page-title">
            <svg
              className="auth-pane-bg-waves"
              viewBox="0 0 600 800"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M 210,-10 C 90,115 110,275 185,435 C 245,565 180,695 45,820 L -20,820 L -20,-10 Z"
                fill="#eef6f1"
              />
              <circle cx="575" cy="485" r="118" fill="#f3f8f5" />
            </svg>

            <button type="button" onClick={onBackHome} className="auth-back-home-btn">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Retour à l’accueil</span>
            </button>
            <div className="auth-pane-dots" aria-hidden="true" />

            <svg
              className="auth-pane-corner-ribbon"
              viewBox="0 0 220 110"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M 40,110 L 220,38 L 220,110 Z" fill="#f2b705" />
              <path d="M 96,110 L 220,56 L 220,110 Z" fill="#065a2b" />
            </svg>

            <div className="auth-pane-card">
              <header className="auth-pane-header">
                <h1 id="login-page-title">
                  {isRestore ? (
                    <>
                      Restaurer une <span>Sauvegarde</span>
                    </>
                  ) : isRegister ? (
                    <>
                      Créer un <span>Compte</span>
                    </>
                  ) : (
                    <>
                      Accès <span>Sécurisé</span>
                    </>
                  )}
                </h1>
                <p className="auth-subtitle">
                  {isRestore
                    ? 'Importez votre fichier de sauvegarde ou récupérez votre espace avec vos 24 mots et une nouvelle phrase secrète.'
                    : isRegister
                      ? 'Définissez votre identifiant et votre phrase secrète pour créer votre espace sur cet appareil.'
                      : 'Identifiez-vous pour accéder à votre compte et profiter de nos services.'}
                </p>
                {!isRestore && pendingNotice && (
                  <p className="recovery-notice" role="status">{pendingNotice}</p>
                )}
              </header>

              <div className="auth-form-card">
                {isRestore ? (
                  <form
                    onSubmit={event => {
                      event.preventDefault();
                      if (!onRestoreBackup) return;
                      void onRestoreBackup({
                        source: restoreSource,
                        file: restoreFile,
                        mnemonic: restoreMnemonic,
                        newPassword: restorePass,
                        newPasswordConfirm: restorePassConfirm
                      }).then(() => {
                        setRestoreMnemonic('');
                        setRestorePass('');
                        setRestorePassConfirm('');
                        setRestoreFile(null);
                      });
                    }}
                    className="auth-form"
                  >
                    <div className="fl-restore-source-tabs" role="tablist" aria-label="Source de sauvegarde">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={restoreSource === 'file'}
                        className={`fl-restore-source-btn${restoreSource === 'file' ? ' is-active' : ''}`}
                        onClick={() => setRestoreSource('file')}
                      >
                        <FileArchive className="w-4 h-4" aria-hidden="true" />
                        <span>Fichier de sauvegarde</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={restoreSource === 'remote'}
                        className={`fl-restore-source-btn${restoreSource === 'remote' ? ' is-active' : ''}`}
                        onClick={() => setRestoreSource('remote')}
                      >
                        <CloudDownload className="w-4 h-4" aria-hidden="true" />
                        <span>Sauvegarde en ligne</span>
                      </button>
                    </div>

                    {restoreSource === 'file' && (
                      <label className={`fl-restore-file-box${restoreFile ? ' has-file' : ''}`}>
                        <Upload className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {restoreFile
                            ? `${restoreFile.name} (${formatFileSize(restoreFile.size)})`
                            : 'Sélectionner un fichier de sauvegarde…'}
                        </span>
                        <input
                          type="file"
                          accept=".vlkbackup,application/octet-stream"
                          className="fl-hidden-input"
                          onChange={event => setRestoreFile(event.currentTarget.files?.[0] ?? null)}
                        />
                      </label>
                    )}

                    <label htmlFor="restore-mnemonic" className="auth-input-label">
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                      <span>Phrase de récupération (24 mots)</span>
                    </label>
                    <textarea
                      id="restore-mnemonic"
                      rows={3}
                      value={restoreMnemonic}
                      onChange={event => setRestoreMnemonic(event.target.value)}
                      className="cyber-textarea mono"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="Saisissez vos 24 mots séparés par des espaces…"
                    />

                    <PassphraseField
                      id="restore-passphrase"
                      label="Nouvelle phrase secrète (12+ caractères)"
                      placeholder="Définissez votre nouvelle phrase secrète"
                      value={restorePass}
                      autoComplete="new-password"
                      onChange={setRestorePass}
                    />
                    <PassphraseStrengthMeter value={restorePass} />

                    <PassphraseField
                      id="restore-passphrase-confirm"
                      label="Confirmer la nouvelle phrase secrète"
                      placeholder="Répétez votre phrase secrète"
                      value={restorePassConfirm}
                      autoComplete="new-password"
                      onChange={setRestorePassConfirm}
                    />

                    {restoreProgress && (
                      <div className="fl-stream-progress-card" role="status">
                        <div className="fl-stream-progress-head">
                          <span>{sanitizeProgressStage(restoreProgress.stage)} ({restoreProgress.percent} %)</span>
                        </div>
                        <progress className="fl-stream-progress-bar" value={restoreProgress.percent} max={100} />
                      </div>
                    )}

                    {loginError && <p className="auth-error" role="alert">{loginError}</p>}

                    <button type="submit" className="auth-cta-primary" disabled={isRestoringBackup}>
                      <span className="auth-cta-left" aria-hidden="true">
                        <RotateCcw className="w-4 h-4" />
                      </span>
                      <span className="auth-cta-text">
                        {isRestoringBackup ? 'Restauration en cours…' : 'Restaurer et déverrouiller'}
                      </span>
                      <span className="auth-cta-arrow" aria-hidden="true">
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </button>

                    <div className="auth-or-divider">
                      <span>Ou</span>
                    </div>

                    <button
                      type="button"
                      className="auth-cta-secondary"
                      disabled={isRestoringBackup}
                      onClick={() => onAuthModeChange('login')}
                    >
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                      <span>Retour à la connexion</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={onSubmitLogin} className="auth-form">
                    <label htmlFor="login-username" className="auth-input-label">
                      <User className="w-4 h-4" aria-hidden="true" />
                      <span>Nom d’utilisateur</span>
                    </label>
                    <div className={`auth-input-shell${isUsernameFilled ? ' is-filled' : ''}`}>
                      <span className="auth-input-icon" aria-hidden="true">
                        <User className="w-4 h-4" />
                      </span>
                      <input
                        id="login-username"
                        type="text"
                        placeholder="Ex : Idrissa"
                        value={loginUser}
                        onChange={event => onLoginUserChange(event.target.value)}
                        className="auth-input-control"
                        autoComplete="username"
                        autoFocus
                      />
                      {isUsernameFilled && (
                        <span className="auth-input-valid-badge" aria-hidden="true">
                          <Check className="w-3.5 h-3.5" strokeWidth={3} />
                        </span>
                      )}
                    </div>

                    <PassphraseField
                      id="login-passphrase"
                      label="Phrase secrète"
                      placeholder="Votre phrase secrète"
                      value={loginPass}
                      autoComplete={isRegister ? 'new-password' : 'current-password'}
                      onChange={onLoginPassChange}
                    />

                    {isRegister && (
                      <>
                        <PassphraseStrengthMeter value={loginPass} />
                        <PassphraseField
                          id="login-passphrase-confirm"
                          label="Confirmer la phrase secrète"
                          placeholder="Répétez votre phrase secrète"
                          value={loginPassConfirm}
                          autoComplete="new-password"
                          onChange={onLoginPassConfirmChange}
                        />
                      </>
                    )}

                    {loginError && <p className="auth-error" role="alert">{loginError}</p>}
                    {recoveryNotice && <p className="recovery-notice" role="status">{recoveryNotice}</p>}

                    <button type="submit" className="auth-cta-primary">
                      <span className="auth-cta-left" aria-hidden="true">
                        {isRegister ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
                      </span>
                      <span className="auth-cta-text">
                        {isRegister ? 'Créer mon compte' : 'Se connecter'}
                      </span>
                      <span className="auth-cta-arrow" aria-hidden="true">
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </button>

                    {!isRegister && canUnlockWithPasskey && onPasskeyUnlock && (
                      <button
                        type="button"
                        className="auth-cta-passkey"
                        disabled={isPasskeyUnlocking}
                        onClick={onPasskeyUnlock}
                      >
                        <Fingerprint className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {isPasskeyUnlocking
                            ? 'Vérification biométrique…'
                            : 'Déverrouiller par Passkey / Biométrie'}
                        </span>
                      </button>
                    )}

                    <div className="auth-utility-row">
                      <label className="auth-remember-check">
                        <input
                          type="checkbox"
                          checked={rememberUser}
                          onChange={event => onRememberUserChange(event.target.checked)}
                        />
                        <span>Se souvenir de moi</span>
                      </label>

                      <button
                        type="button"
                        className="auth-forgot-link"
                        onClick={() => onAuthModeChange('restore')}
                      >
                        Phrase secrète oubliée ?
                      </button>
                    </div>

                    <div className="auth-or-divider">
                      <span>Ou</span>
                    </div>

                    <button
                      type="button"
                      className="auth-cta-secondary"
                      onClick={() => onAuthModeChange(isRegister ? 'login' : 'register')}
                    >
                      {isRegister ? (
                        <>
                          <LogIn className="w-4 h-4" aria-hidden="true" />
                          <span>Déjà un compte ? Se connecter</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4" aria-hidden="true" />
                          <span>Créer un compte</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      className="fl-restore-secondary-link"
                      onClick={() => onAuthModeChange('restore')}
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Restaurer une sauvegarde (fichier ou 24 mots)</span>
                    </button>
                  </form>
                )}
              </div>

              <div className="auth-trust-row">
                <span><ShieldCheck className="w-4 h-4" aria-hidden="true" /> Accès 100 % local</span>
                <em className="auth-trust-sep" aria-hidden="true" />
                <span><Zap className="w-4 h-4" aria-hidden="true" /> Confidentialité totale</span>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
