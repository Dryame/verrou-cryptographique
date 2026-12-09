import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  ShieldCheck,
  User,
  UserPlus,
  Zap
} from 'lucide-react';
import { SecurityShieldEmblem } from './BrandChrome';

export type AuthScreenMode = 'login' | 'register';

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
  onBackHome
}: AuthSplitScreenProps) {
  const [showPass, setShowPass] = useState(false);
  const [showPassConfirm, setShowPassConfirm] = useState(false);

  const isRegister = !showRecovery && authMode === 'register';

  return (
    <div className="verrou-app login-page">
      <main className="auth-viewport">
        <div className="auth-split-shell">
          {/* Panneau gauche : univers sombre émeraude & or */}
          <aside className="auth-split-showcase" aria-label="Présentation sécurité FASOLOCK">
            <div className="auth-showcase-dots" aria-hidden="true" />
            <svg
              className="auth-showcase-fingerprint"
              viewBox="0 0 120 140"
              fill="none"
              aria-hidden="true"
            >
              <ellipse cx="60" cy="70" rx="52" ry="62" stroke="currentColor" strokeWidth="1.4" strokeDasharray="8 5" />
              <ellipse cx="60" cy="70" rx="40" ry="49" stroke="currentColor" strokeWidth="1.5" strokeDasharray="12 6" />
              <ellipse cx="60" cy="70" rx="28" ry="36" stroke="currentColor" strokeWidth="1.6" strokeDasharray="9 4" />
              <ellipse cx="60" cy="70" rx="16" ry="22" stroke="currentColor" strokeWidth="1.6" />
              <path d="M60 56 V84" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>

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

                <div className="auth-showcase-visual" aria-hidden="true">
                  <SecurityShieldEmblem className="auth-emblem-svg" />
                </div>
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
                      placeholder="VLK-RECOVERY-V1:…"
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
