import React, { useId, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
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

function AuthShieldIcon({ className = '' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const greenGradId = `fl-auth-green-${uid}`;
  const goldGradId = `fl-auth-gold-${uid}`;

  return (
    <svg viewBox="0 0 44 48" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={greenGradId} x1="6" y1="4" x2="38" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#17944f" />
          <stop offset="60%" stopColor="#085329" />
          <stop offset="100%" stopColor="#043017" />
        </linearGradient>
        <linearGradient id={goldGradId} x1="22" y1="2" x2="22" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe169" />
          <stop offset="52%" stopColor="#f2b705" />
          <stop offset="100%" stopColor="#d49300" />
        </linearGradient>
      </defs>
      <path
        d="M22 3L39 10.2V22.8C39 33.6 31.7 42.1 22 45.4C12.3 42.1 5 33.6 5 22.8V10.2L22 3Z"
        fill={`url(#${greenGradId})`}
        stroke={`url(#${goldGradId})`}
        strokeWidth="2.8"
      />
      <path
        d="M17.4 20.6V17.4C17.4 14.8 19.4 12.8 22 12.8C24.6 12.8 26.6 14.8 26.6 17.4V20.6"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <rect x="14.5" y="20.4" width="15" height="11.4" rx="2.8" fill={`url(#${goldGradId})`} />
      <circle cx="22" cy="25" r="1.6" fill="#042b15" />
      <path d="M22 25.8V28.6" stroke="#042b15" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function AuthPaneShieldMark() {
  const uid = useId().replace(/:/g, '');
  const leftGreenId = `fl-pane-green-${uid}`;
  const goldRimId = `fl-pane-gold-${uid}`;

  return (
    <svg viewBox="0 0 60 66" fill="none" className="auth-pane-shield-svg" aria-hidden="true">
      <defs>
        <linearGradient id={leftGreenId} x1="8" y1="10" x2="48" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1a9652" />
          <stop offset="100%" stopColor="#075b2c" />
        </linearGradient>
        <linearGradient id={goldRimId} x1="6" y1="4" x2="54" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffd748" />
          <stop offset="50%" stopColor="#f2b705" />
          <stop offset="100%" stopColor="#0e8744" />
        </linearGradient>
      </defs>
      {/* Contour bicolore or (gauche) / vert (droite) fidèle au blason FASOLOCK */}
      <path
        d="M30 4L52 13.4V30.8C52 45.6 42.4 57.2 30 61.8C17.6 57.2 8 45.6 8 30.8V13.4L30 4Z"
        fill="#ffffff"
        stroke={`url(#${goldRimId})`}
        strokeWidth="3.6"
      />
      <path
        d="M30 8.5L12.5 16V30.6C12.5 42.9 20.1 52.7 30 56.8V8.5Z"
        fill="#f2b705"
        opacity="0.16"
      />
      <path
        d="M23.5 28.4V23.8C23.5 20 26.4 17 30 17C33.6 17 36.5 20 36.5 23.8V28.4"
        stroke="#0b6f37"
        strokeWidth="3.3"
        strokeLinecap="round"
      />
      <rect x="19" y="28" width="22" height="16.5" rx="3.8" fill={`url(#${leftGreenId})`} />
      <circle cx="30" cy="34.8" r="2.2" fill="#ffd447" />
      <path d="M30 35.8V40" stroke="#ffd447" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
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
  const isUsernameFilled = loginUser.trim().length > 0;

  return (
    <div className="verrou-app login-page">
      <main className="auth-viewport">
        <div className="auth-split-shell">
          {/* Panneau gauche : visuel de sécurité plein écran avec signature courbe or & blanc */}
          <aside className="auth-split-showcase" aria-label="Présentation sécurité FASOLOCK">
            <div className="auth-showcase-inner">
              <div className="auth-showcase-top">
                <div className="auth-showcase-brand">
                  <span className="auth-showcase-shield-mark">
                    <AuthShieldIcon />
                  </span>
                  <span className="auth-showcase-brand-wordmark">
                    <span className="is-white">FASO</span>
                    <span className="is-gold">LOCK</span>
                  </span>
                </div>

                <div className="auth-showcase-eyebrow">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Accès Sécurisé</span>
                </div>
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
                      <Lock className="w-3.5 h-3.5" />
                    </span>
                    <span>Connexion ultra-sécurisée</span>
                  </li>
                  <li>
                    <span className="auth-feature-icon" aria-hidden="true">
                      <Zap className="w-3.5 h-3.5" />
                    </span>
                    <span>Accès rapide</span>
                  </li>
                  <li>
                    <span className="auth-feature-icon" aria-hidden="true">
                      <Lock className="w-3.5 h-3.5" />
                    </span>
                    <span>Récupération 24/7</span>
                  </li>
                </ul>
              </div>
            </div>

            <svg
              className="auth-split-curve-divider"
              viewBox="0 0 120 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="authGoldCurve" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffd743" />
                  <stop offset="50%" stopColor="#f2b705" />
                  <stop offset="100%" stopColor="#d99a00" />
                </linearGradient>
              </defs>
              <path
                d="M 102,0 C 70,30 56,72 0,100 L 120,100 L 120,0 Z"
                fill="url(#authGoldCurve)"
              />
              <path
                d="M 109,0 C 81,31 69,72 16,100 L 120,100 L 120,0 Z"
                fill="#ffffff"
              />
            </svg>
          </aside>

          {/* Panneau droit : fond clair épuré + carte formulaire flottante */}
          <section
            className="auth-split-form-pane"
            aria-labelledby={showRecovery ? 'recovery-page-title' : 'login-page-title'}
          >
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
              <div className="auth-pane-emblem" aria-hidden="true">
                <AuthPaneShieldMark />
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

                  <div className="auth-form-card">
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
                        <span className="auth-cta-left" aria-hidden="true">
                          <ShieldCheck className="w-4 h-4" />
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
                  </div>

                  <div className="auth-trust-row">
                    <span><ShieldCheck className="w-4 h-4" aria-hidden="true" /> Clés privées locales</span>
                    <em className="auth-trust-sep" aria-hidden="true" />
                    <span><Zap className="w-4 h-4" aria-hidden="true" /> Zéro connaissance</span>
                  </div>
                </>
              ) : isRestore ? (
                <>
                  <header className="auth-pane-header">
                    <h1 id="login-page-title">
                      Restaurer une <span>Sauvegarde</span>
                    </h1>
                    <p className="auth-subtitle">
                      Importez un fichier .vlkbackup ou récupérez votre coffre chiffré avec vos 24 mots et une nouvelle phrase secrète.
                    </p>
                  </header>

                  <div className="auth-form-card">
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
                  </div>

                  <div className="auth-trust-row">
                    <span><ShieldCheck className="w-4 h-4" aria-hidden="true" /> Clés privées locales</span>
                    <em className="auth-trust-sep" aria-hidden="true" />
                    <span><Zap className="w-4 h-4" aria-hidden="true" /> Zéro connaissance</span>
                  </div>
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
                        : 'Identifiez-vous pour accéder à votre compte et profiter de nos services.'}
                    </p>
                    {pendingNotice && (
                      <p className="recovery-notice" role="status">
                        {pendingNotice}
                      </p>
                    )}
                  </header>

                  <div className="auth-form-card">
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
                          onChange={e => onLoginUserChange(e.target.value)}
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
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Restaurer une sauvegarde (.vlkbackup ou 24 mots)</span>
                      </button>
                    </form>
                  </div>

                  <div className="auth-trust-row">
                    <span><ShieldCheck className="w-4 h-4" aria-hidden="true" /> Clés privées locales</span>
                    <em className="auth-trust-sep" aria-hidden="true" />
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
