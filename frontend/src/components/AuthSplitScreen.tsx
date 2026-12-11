import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CloudDownload,
  Eye,
  EyeOff,
  FileArchive,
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

export type AuthScreenMode = 'login' | 'register' | 'restore';

interface AuthSplitScreenProps {
  showRecovery: boolean;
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
  recoveryCodeInput: string;
  onRecoveryCodeInputChange: (value: string) => void;
  recoveryError: string;
  isRevokingIdentity: boolean;
  onSubmitLogin: (event: React.FormEvent) => void;
  onOpenRecovery: () => void;
  onCloseRecovery: () => void;
  onRevokeIdentity: () => void;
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
}

export function AuthSplitScreen({
  showRecovery,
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
  recoveryCodeInput,
  onRecoveryCodeInputChange,
  recoveryError,
  isRevokingIdentity,
  onSubmitLogin,
  onOpenRecovery,
  onCloseRecovery,
  onRevokeIdentity,
  onBackHome,
  isRestoringBackup = false,
  restoreProgress = null,
  onRestoreBackup
}: AuthSplitScreenProps) {
  const [showPass, setShowPass] = useState(false);
  const [showPassConfirm, setShowPassConfirm] = useState(false);
  const [restoreSource, setRestoreSource] = useState<'file' | 'remote'>('file');
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreMnemonic, setRestoreMnemonic] = useState('');
  const [restorePass, setRestorePass] = useState('');
  const [restorePassConfirm, setRestorePassConfirm] = useState('');
  const [showRestorePass, setShowRestorePass] = useState(false);
  const [showRestorePassConfirm, setShowRestorePassConfirm] = useState(false);

  const isRegister = !showRecovery && authMode === 'register';
  const isRestore = !showRecovery && authMode === 'restore';
  const inspectedPass = isRestore ? restorePass : loginPass;

  return (
    <div className="verrou-app login-page">
      <main className="auth-viewport">
        <div className="auth-split-shell">
          {/* Panneau gauche : visuel de sécurité en arrière-plan */}
          <aside className="auth-split-showcase" aria-label="Présentation sécurité FASOLOCK">
            <div className="auth-showcase-inner">
              <div className="auth-showcase-brand">
                <span className="auth-showcase-shield-mark" aria-hidden="true">
                  <svg viewBox="0 0 40 44" fill="none">
                    <path
                      d="M20 3L35 9.5V21C35 30.8 28.5 38.4 20 41.5C11.5 38.4 5 30.8 5 21V9.5L20 3Z"
                      fill="#0d6b37"
                      stroke="#f2b705"
                      strokeWidth="2.4"
                    />
                    <rect x="14" y="19" width="12" height="10" rx="2.4" fill="#ffffff" />
                    <path
                      d="M16.5 19V16.2C16.5 14.3 18 12.8 20 12.8C22 12.8 23.5 14.3 23.5 16.2V19"
                      stroke="#ffffff"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                    />
                    <circle cx="20" cy="24" r="1.4" fill="#0d6b37" />
                  </svg>
                </span>
                <span className="auth-showcase-brand-sep" aria-hidden="true" />
                <span className="auth-showcase-brand-title">
                  Accès <span>Sécurisé</span>
                </span>
              </div>

              <div className="auth-showcase-copy">
                <h2>
                  Votre sécurité,
                  <br />
                  notre{' '}
                  <span className="auth-hero-accent">
                    priorité
                    <svg viewBox="0 0 170 14" fill="none" aria-hidden="true">
                      <path
                        d="M3 10C48 2.5 118 2 167 7"
                        stroke="#f2b705"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </h2>
                <p>
                  {showRecovery
                    ? 'Révoquez une clé locale compromise grâce à votre code de récupération hors ligne, sans dépendre d’aucun tiers.'
                    : isRestore
                      ? 'Restaurez votre identité complète, vos contacts et votre coffre chiffré sur un appareil vierge grâce à vos 24 mots.'
                      : 'Accédez à votre espace cryptographique en toute confiance et protégez vos échanges de bout en bout.'}
                </p>
              </div>

              <div className="auth-showcase-lower">
                <ul className="auth-showcase-features">
                  <li>
                    <span className="auth-feature-icon" aria-hidden="true">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    <span>Connexion ultra-sécurisée</span>
                  </li>
                  <li>
                    <span className="auth-feature-icon" aria-hidden="true">
                      <Zap className="w-4 h-4" />
                    </span>
                    <span>Accès rapide</span>
                  </li>
                  <li>
                    <span className="auth-feature-icon" aria-hidden="true">
                      <KeyRound className="w-4 h-4" />
                    </span>
                    <span>Récupération 24/7</span>
                  </li>
                </ul>
              </div>
            </div>

            <svg
              className="auth-split-curve-divider"
              viewBox="0 0 110 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="authGoldCurve" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffd343" />
                  <stop offset="50%" stopColor="#f2b705" />
                  <stop offset="100%" stopColor="#d99a00" />
                </linearGradient>
              </defs>
              <path
                d="M 74,0 C 16,22 68,54 34,80 C 24,89 16,95 10,100 L 110,100 L 110,0 Z"
                fill="url(#authGoldCurve)"
              />
              <path
                d="M 88,0 C 32,23 82,55 48,82 C 38,90 30,96 24,100 L 110,100 L 110,0 Z"
                fill="#ffffff"
              />
            </svg>
          </aside>

          {/* Panneau droit : formulaire blanc épuré */}
          <section
            className="auth-split-form-pane"
            aria-labelledby={showRecovery ? 'recovery-page-title' : 'login-page-title'}
          >
            <button type="button" onClick={onBackHome} className="auth-back-home-btn">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Retour à l’accueil</span>
            </button>
            <div className="auth-pane-dots" aria-hidden="true" />

            <div className="auth-pane-card">
              <div className="auth-padlock-ring" aria-hidden="true">
                <span className="auth-padlock-core">
                  {showRecovery ? (
                    <ShieldCheck className="w-7 h-7" />
                  ) : (
                    <Lock className="w-7 h-7" />
                  )}
                </span>
              </div>

              {showRecovery ? (
                <>
                  <header className="auth-pane-header">
                    <h1 id="recovery-page-title">
                      Révoquer une <span>Identité</span>
                    </h1>
                    <p className="auth-subtitle">
                      Saisissez votre code de récupération hors ligne. Aucun nom d’utilisateur ni phrase secrète n’est requis.
                    </p>
                  </header>

                  <div className="auth-form">
                    <label htmlFor="recovery-code" className="auth-input-label">
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                      <span>Code de récupération</span>
                    </label>
                    <textarea
                      id="recovery-code"
                      rows={4}
                      value={recoveryCodeInput}
                      onChange={event => onRecoveryCodeInputChange(event.target.value)}
                      className="cyber-textarea mono"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="VLK-RECOVERY-V2:…"
                    />
                    {recoveryError && <p className="recovery-error" role="alert">{recoveryError}</p>}
                    <p className="recovery-warning">
                      La révocation bloque cette clé pour les utilisateurs qui vérifient le registre. Elle ne restaure pas les anciens messages.
                    </p>
                    <button
                      type="button"
                      className="auth-cta-primary"
                      onClick={onRevokeIdentity}
                      disabled={isRevokingIdentity || !recoveryCodeInput.trim()}
                    >
                      <span className="auth-cta-left">
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span className="auth-cta-text">
                        {isRevokingIdentity ? 'Révocation en cours…' : 'Révoquer cette clé'}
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
                      onClick={onCloseRecovery}
                    >
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                      <span>Retour à la connexion</span>
                    </button>
                  </div>
                </>
              ) : isRestore ? (
                <>
                  <header className="auth-pane-header">
                    <h1 id="login-page-title">
                      Restaurer une <span>Sauvegarde</span>
                    </h1>
                    <p className="auth-subtitle">
                      Importez un fichier .vlkbackup ou récupérez votre sauvegarde chiffrée avec vos 24 mots et une nouvelle phrase secrète.
                    </p>
                  </header>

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
                        <span>Fichier .vlkbackup</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={restoreSource === 'remote'}
                        className={`fl-restore-source-btn${restoreSource === 'remote' ? ' is-active' : ''}`}
                        onClick={() => setRestoreSource('remote')}
                      >
                        <CloudDownload className="w-4 h-4" aria-hidden="true" />
                        <span>Serveur chiffré</span>
                      </button>
                    </div>

                    {restoreSource === 'file' && (
                      <label className={`fl-restore-file-box${restoreFile ? ' has-file' : ''}`}>
                        <Upload className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {restoreFile
                            ? `${restoreFile.name} (${formatFileSize(restoreFile.size)})`
                            : 'Sélectionner un fichier .vlkbackup…'}
                        </span>
                        <input
                          type="file"
                          accept=".vlkbackup,application/octet-stream"
                          className="fl-hidden-input"
                          onChange={event => {
                            const selected = event.currentTarget.files?.[0] ?? null;
                            setRestoreFile(selected);
                          }}
                        />
                      </label>
                    )}

                    <label htmlFor="restore-mnemonic" className="auth-input-label">
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                      <span>Kit de récupération (24 mots)</span>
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

                    <label htmlFor="restore-passphrase" className="auth-input-label">
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      <span>Nouvelle phrase secrète (12+ caractères)</span>
                    </label>
                    <div className="auth-input-shell">
                      <span className="auth-input-icon" aria-hidden="true">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        id="restore-passphrase"
                        type={showRestorePass ? 'text' : 'password'}
                        placeholder="Définissez votre nouvelle phrase secrète"
                        value={restorePass}
                        onChange={e => setRestorePass(e.target.value)}
                        className="auth-input-control"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="auth-input-eye"
                        onClick={() => setShowRestorePass(prev => !prev)}
                        aria-label={showRestorePass ? 'Masquer la phrase secrète' : 'Afficher la phrase secrète'}
                      >
                        {showRestorePass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="auth-pass-strength" aria-live="polite">
                      <div className="auth-pass-strength-bars" aria-hidden="true">
                        {[1, 2, 3, 4].map(level => {
                          const hasLen12 = inspectedPass.length >= 12;
                          const hasLen16 = inspectedPass.length >= 16;
                          const hasVariety =
                            (/[a-z]/.test(inspectedPass) ? 1 : 0) +
                            (/[A-Z]/.test(inspectedPass) ? 1 : 0) +
                            (/\d/.test(inspectedPass) ? 1 : 0) +
                            (/[^A-Za-z0-9]/.test(inspectedPass) ? 1 : 0);
                          const score = !inspectedPass
                            ? 0
                            : !hasLen12
                              ? 1
                              : hasLen16 && hasVariety >= 3
                                ? 4
                                : hasVariety >= 3 || hasLen16
                                  ? 3
                                  : 2;
                          const tone =
                            score <= 1 ? 'is-weak' : score === 2 ? 'is-fair' : score === 3 ? 'is-good' : 'is-strong';
                          return (
                            <span
                              key={level}
                              className={`auth-pass-bar ${score >= level ? tone : ''}`}
                            />
                          );
                        })}
                      </div>
                      <div className="auth-pass-strength-meta">
                        <span>
                          {inspectedPass.length < 12
                            ? `Robustesse : insuffisante (${12 - inspectedPass.length} car. restants)`
                            : 'Robustesse : conforme'}
                        </span>
                        <span>{inspectedPass.length}/12+ car.</span>
                      </div>
                    </div>

                    <label htmlFor="restore-passphrase-confirm" className="auth-input-label">
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      <span>Confirmer la nouvelle phrase secrète</span>
                    </label>
                    <div className="auth-input-shell">
                      <span className="auth-input-icon" aria-hidden="true">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        id="restore-passphrase-confirm"
                        type={showRestorePassConfirm ? 'text' : 'password'}
                        placeholder="Répétez votre phrase secrète"
                        value={restorePassConfirm}
                        onChange={e => setRestorePassConfirm(e.target.value)}
                        className="auth-input-control"
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="auth-input-eye"
                        onClick={() => setShowRestorePassConfirm(prev => !prev)}
                        aria-label={showRestorePassConfirm ? 'Masquer la confirmation' : 'Afficher la confirmation'}
                      >
                        {showRestorePassConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {restoreProgress && (
                      <div className="fl-stream-progress-card" role="status">
                        <div className="fl-stream-progress-head">
                          <span>{restoreProgress.stage} ({restoreProgress.percent} %)</span>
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
                </>
              ) : (
                <>
                  <header className="auth-pane-header">
                    <h1 id="login-page-title">
                      {isRegister ? (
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
                      {isRegister
                        ? 'Définissez votre identifiant local et votre phrase secrète pour générer vos clés sur cet appareil.'
                        : 'Identifiez-vous ou créez votre compte pour bénéficier de votre coffre cryptographique local.'}
                    </p>
                    {pendingNotice && (
                      <p className="recovery-notice" role="status">
                        {pendingNotice}
                      </p>
                    )}
                  </header>

                  <form onSubmit={onSubmitLogin} className="auth-form">
                    <label htmlFor="login-username" className="auth-input-label">
                      <User className="w-4 h-4" aria-hidden="true" />
                      <span>Nom d’utilisateur</span>
                    </label>
                    <div className="auth-input-shell">
                      <span className="auth-input-icon" aria-hidden="true">
                        <User className="w-4 h-4" />
                      </span>
                      <input
                        id="login-username"
                        type="text"
                        placeholder="Ex : Idrissa"
                        value={loginUser}
                        onChange={e => onLoginUserChange(e.target.value)}
                        className="auth-input-control"
                        autoComplete="username"
                        autoFocus
                      />
                    </div>

                    <label htmlFor="login-passphrase" className="auth-input-label">
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      <span>Phrase secrète</span>
                    </label>
                    <div className="auth-input-shell">
                      <span className="auth-input-icon" aria-hidden="true">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        id="login-passphrase"
                        type={showPass ? 'text' : 'password'}
                        placeholder="Votre phrase secrète"
                        value={loginPass}
                        onChange={e => onLoginPassChange(e.target.value)}
                        className="auth-input-control"
                        autoComplete={isRegister ? 'new-password' : 'current-password'}
                      />
                      <button
                        type="button"
                        className="auth-input-eye"
                        onClick={() => setShowPass(prev => !prev)}
                        aria-label={showPass ? 'Masquer la phrase secrète' : 'Afficher la phrase secrète'}
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {isRegister && (
                      <div className="auth-pass-strength" aria-live="polite">
                        <div className="auth-pass-strength-bars" aria-hidden="true">
                          {[1, 2, 3, 4].map(level => {
                            const hasLen12 = loginPass.length >= 12;
                            const hasLen16 = loginPass.length >= 16;
                            const hasVariety =
                              (/[a-z]/.test(loginPass) ? 1 : 0) +
                              (/[A-Z]/.test(loginPass) ? 1 : 0) +
                              (/\d/.test(loginPass) ? 1 : 0) +
                              (/[^A-Za-z0-9]/.test(loginPass) ? 1 : 0);
                            const score = !loginPass
                              ? 0
                              : !hasLen12
                                ? 1
                                : hasLen16 && hasVariety >= 3
                                  ? 4
                                  : hasVariety >= 3 || hasLen16
                                    ? 3
                                    : 2;
                            const tone =
                              score <= 1 ? 'is-weak' : score === 2 ? 'is-fair' : score === 3 ? 'is-good' : 'is-strong';
                            return (
                              <span
                                key={level}
                                className={`auth-pass-bar ${score >= level ? tone : ''}`}
                              />
                            );
                          })}
                        </div>
                        <div className="auth-pass-strength-meta">
                          <span>
                            {loginPass.length < 12
                              ? `Robustesse : insuffisante (${12 - loginPass.length} car. restants)`
                              : loginPass.length >= 16 &&
                                  (/[a-z]/.test(loginPass) && /[A-Z]/.test(loginPass) && /\d/.test(loginPass))
                                ? 'Robustesse : excellente'
                                : /[A-Z]/.test(loginPass) && /\d/.test(loginPass)
                                  ? 'Robustesse : forte'
                                  : 'Robustesse : correcte'}
                          </span>
                          <span>{loginPass.length}/12+ car.</span>
                        </div>
                      </div>
                    )}

                    {isRegister && (
                      <>
                        <label htmlFor="login-passphrase-confirm" className="auth-input-label">
                          <Lock className="w-4 h-4" aria-hidden="true" />
                          <span>Confirmer la phrase secrète</span>
                        </label>
                        <div className="auth-input-shell">
                          <span className="auth-input-icon" aria-hidden="true">
                            <Lock className="w-4 h-4" />
                          </span>
                          <input
                            id="login-passphrase-confirm"
                            type={showPassConfirm ? 'text' : 'password'}
                            placeholder="Répétez votre phrase secrète"
                            value={loginPassConfirm}
                            onChange={e => onLoginPassConfirmChange(e.target.value)}
                            className="auth-input-control"
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            className="auth-input-eye"
                            onClick={() => setShowPassConfirm(prev => !prev)}
                            aria-label={showPassConfirm ? 'Masquer la confirmation' : 'Afficher la confirmation'}
                          >
                            {showPassConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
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

                    <div className="auth-utility-row">
                      <label className="auth-remember-check">
                        <input
                          type="checkbox"
                          checked={rememberUser}
                          onChange={e => onRememberUserChange(e.target.checked)}
                        />
                        <span>Se souvenir de moi</span>
                      </label>

                      <button type="button" className="auth-forgot-link" onClick={onOpenRecovery}>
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
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>Restaurer une sauvegarde (.vlkbackup ou 24 mots)</span>
                    </button>
                  </form>

                  <div className="auth-trust-row">
                    <span><ShieldCheck className="w-4 h-4" aria-hidden="true" /> Clés privées locales</span>
                    <span><Zap className="w-4 h-4" aria-hidden="true" /> Zéro connaissance</span>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
