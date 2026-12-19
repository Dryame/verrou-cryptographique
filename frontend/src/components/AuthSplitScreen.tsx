import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Fingerprint,
  Lock,
  LogIn,
  ShieldCheck,
  User,
  UserPlus,
  Zap
} from 'lucide-react';
import { FasoLockLogo } from './BrandChrome';

export type AuthScreenMode = 'login' | 'register';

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
  canUnlockWithPasskey = false,
  isPasskeyUnlocking = false,
  onPasskeyUnlock
}: AuthSplitScreenProps) {
  const isRegister = authMode === 'register';
  const isUsernameFilled = loginUser.trim().length > 0;

  return (
    <div className="verrou-app login-page">
      <main className="auth-viewport">
        <div className="auth-split-shell">
          <aside className="auth-split-showcase" aria-label="Présentation sécurité FASOLOCK">
            {/* Lignes de circuit imprimé décoratives */}
            <svg
              className="auth-circuit-bg"
              viewBox="0 0 800 900"
              preserveAspectRatio="xMidYMid slice"
              fill="none"
              aria-hidden="true"
            >
              <g stroke="rgba(94, 214, 134, 0.2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {/* Haut gauche */}
                <path d="M 0 58 L 210 58 L 245 92 L 315 92" />
                <circle cx="318" cy="92" r="4.5" fill="rgba(94, 214, 134, 0.34)" stroke="none" />
                <path d="M 0 210 L 92 210 L 122 240 L 160 240" />
                <circle cx="164" cy="240" r="4" fill="rgba(94, 214, 134, 0.28)" stroke="none" />
                <path d="M 35 280 L 120 280 L 150 310 L 215 310" />
                <circle cx="35" cy="280" r="4" fill="rgba(94, 214, 134, 0.24)" stroke="none" />

                {/* Haut droit */}
                <path d="M 800 112 L 580 112 L 545 148 L 490 148" />
                <circle cx="486" cy="148" r="4.5" fill="rgba(94, 214, 134, 0.3)" stroke="none" />
                <path d="M 800 322 L 690 322 L 660 352 L 605 352" />
                <circle cx="690" cy="322" r="4.5" fill="rgba(94, 214, 134, 0.28)" stroke="none" />

                {/* Bas gauche */}
                <path d="M 0 518 L 70 518 L 105 552 L 155 552" />
                <circle cx="70" cy="518" r="4" fill="rgba(94, 214, 134, 0.26)" stroke="none" />
                <path d="M 48 560 L 145 560 L 180 595 L 235 595" />
                <circle cx="48" cy="560" r="4" fill="rgba(94, 214, 134, 0.24)" stroke="none" />

                {/* Bas droit */}
                <path d="M 800 470 L 668 470 L 635 504 L 560 504" />
                <circle cx="668" cy="470" r="4.5" fill="rgba(94, 214, 134, 0.3)" stroke="none" />
                <path d="M 412 722 L 560 722 L 598 760 L 722 760" />
                <circle cx="410" cy="722" r="5" fill="rgba(94, 214, 134, 0.32)" stroke="none" />
                <circle cx="724" cy="760" r="4.5" fill="rgba(94, 214, 134, 0.26)" stroke="none" />
              </g>
            </svg>

            {/* Filigranes cryptographiques */}
            <span className="auth-algo-mark is-rsa" aria-hidden="true">RSA</span>
            <span className="auth-algo-mark is-aes" aria-hidden="true">
              AES
              <br />
              GCM
            </span>
            <span className="auth-algo-mark is-ed" aria-hidden="true">Ed25519</span>
            <span className="auth-algo-mark is-x" aria-hidden="true">X25519</span>

            <div className="auth-showcase-inner">
              <div className="auth-orbital-stage">
                {/* Anneau orbital blanc épuré et sphères */}
                <svg
                  className="auth-orbital-ring-svg"
                  viewBox="0 0 540 540"
                  fill="none"
                  aria-hidden="true"
                >
                  <defs>
                    <radialGradient id="authGoldSphere" cx="35%" cy="28%" r="70%">
                      <stop offset="0%" stopColor="#FFF08A" />
                      <stop offset="55%" stopColor="#F9C307" />
                      <stop offset="100%" stopColor="#CF8800" />
                    </radialGradient>
                    <filter id="authOrbitGlow" x="-20%" y="-20%" width="140%" height="140%">
                      <feGaussianBlur stdDeviation="4" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {/* Cercle orbital blanc lumineux */}
                  <circle cx="270" cy="270" r="206" stroke="#FFFFFF" strokeOpacity="0.16" strokeWidth="10" />
                  <circle
                    cx="270"
                    cy="270"
                    r="206"
                    stroke="#FFFFFF"
                    strokeOpacity="0.92"
                    strokeWidth="4.5"
                    filter="url(#authOrbitGlow)"
                  />

                  {/* Sphères haut-droite */}
                  <circle cx="426" cy="136" r="19" fill="url(#authGoldSphere)" />
                  <circle cx="458" cy="158" r="8" fill="#FFFFFF" />

                  {/* Sphères bas-gauche */}
                  <circle cx="76" cy="368" r="12" fill="#FFFFFF" />
                  <circle cx="110" cy="408" r="22" fill="url(#authGoldSphere)" />
                </svg>

                <div className="auth-orbital-content">
                  <div className="auth-showcase-top">
                    <FasoLockLogo inverted size="lg" className="auth-showcase-logo" />
                    <span className="auth-showcase-gold-bar" aria-hidden="true" />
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
                            d="M3 12C54 3.5 128 2.5 182 8.5"
                            stroke="#f7c927"
                            strokeWidth="4.6"
                            strokeLinecap="round"
                          />
                        </svg>
                      </span>
                    </h2>
                  </div>
                </div>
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
                d="M 195,-10 C 68,128 84,295 156,465 C 218,608 165,718 42,820 L -20,820 L -20,-10 Z"
                fill="#eff6f2"
              />
              <circle cx="595" cy="495" r="128" fill="#f4f9f6" />
            </svg>

            <button type="button" onClick={onBackHome} className="auth-back-home-btn">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Retour à l’accueil</span>
            </button>
            <div className="auth-pane-dots" aria-hidden="true" />

            <div className="auth-pane-card">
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
                    ? 'Définissez votre identifiant et votre phrase secrète pour créer votre espace sur cet appareil.'
                    : 'Identifiez-vous pour accéder à votre compte et profiter de nos services.'}
                </p>
                {pendingNotice && (
                  <p className="recovery-notice" role="status">{pendingNotice}</p>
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
                </form>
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
