import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  FileText,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Unlock,
  Users,
  Zap
} from 'lucide-react';
import {
  CONTACT_CHANNELS,
  CONTACT_SUPPORT_EMAIL,
  CRYPTO_PILLARS,
  FAQ_ENTRIES,
  SOVEREIGNTY_HIGHLIGHTS,
  WORKFLOW_STEPS,
  publicAsset,
  type ContactChannel,
  type PillarIconKey
} from '../data/landingContent';
import { AppFooter, FasoLockLogo } from './BrandChrome';

interface HomePageProps {
  onOpenLogin: () => void;
  onOpenRecovery: () => void;
}

function renderLandingIcon(icon: PillarIconKey, className: string) {
  switch (icon) {
    case 'lock':
      return <Lock className={className} aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck className={className} aria-hidden="true" />;
    case 'file':
      return <FileText className={className} aria-hidden="true" />;
    case 'zap':
      return <Zap className={className} aria-hidden="true" />;
    case 'users':
      return <Users className={className} aria-hidden="true" />;
    case 'key':
      return <KeyRound className={className} aria-hidden="true" />;
  }
}

function renderContactIcon(icon: ContactChannel['icon']) {
  switch (icon) {
    case 'map':
      return <MapPin className="w-5 h-5" aria-hidden="true" />;
    case 'phone':
      return <Phone className="w-5 h-5" aria-hidden="true" />;
    case 'mail':
      return <Mail className="w-5 h-5" aria-hidden="true" />;
    case 'linkedin':
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
          <rect width="4" height="12" x="2" y="9" />
          <circle cx="4" cy="4" r="2" />
        </svg>
      );
  }
}

function renderSovereigntyIcon(icon: 'key' | 'shield' | 'refresh') {
  switch (icon) {
    case 'key':
      return <KeyRound className="w-4 h-4" aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck className="w-4 h-4" aria-hidden="true" />;
    case 'refresh':
      return <RefreshCw className="w-4 h-4" aria-hidden="true" />;
  }
}

function handleImageFallback(event: React.SyntheticEvent<HTMLImageElement>) {
  const target = event.currentTarget;
  if (!target.dataset.fallbackApplied) {
    target.dataset.fallbackApplied = '1';
    target.src = publicAsset('images/accueil.png');
  }
}

export function HomePage({ onOpenLogin, onOpenRecovery }: HomePageProps) {
  const [contactSenderName, setContactSenderName] = useState('');
  const [contactSenderEmail, setContactSenderEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactBody, setContactBody] = useState('');
  const [contactFormError, setContactFormError] = useState('');
  const [contactFormStatus, setContactFormStatus] = useState('');

  const handleContactSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const nom = contactSenderName.trim();
    const email = contactSenderEmail.trim();
    const sujet = contactSubject.trim();
    const msg = contactBody.trim();

    if (!nom || !email || !sujet || !msg) {
      setContactFormError('Veuillez renseigner votre nom, votre email, le sujet et votre message.');
      setContactFormStatus('');
      return;
    }

    setContactFormError('');
    const mailtoBody = `Nom : ${nom}\nEmail : ${email}\n\n${msg}`;
    const mailtoHref = `mailto:${CONTACT_SUPPORT_EMAIL}?subject=${encodeURIComponent(`[FASOLOCK] ${sujet}`)}&body=${encodeURIComponent(mailtoBody)}`;
    window.location.href = mailtoHref;
    setContactFormStatus(`Votre message est prêt dans votre client de messagerie vers ${CONTACT_SUPPORT_EMAIL}.`);
    setContactSenderName('');
    setContactSenderEmail('');
    setContactSubject('');
    setContactBody('');
  };

  return (
    <div className="verrou-app">
      <header className="fl-header">
        <div className="fl-header-inner">
          <a href="#accueil" aria-label="FASOLOCK Accueil">
            <FasoLockLogo />
          </a>

          <div className="fl-header-actions">
            <button type="button" onClick={onOpenRecovery} className="fl-btn-ghost">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>Révoquer une clé</span>
            </button>
            <button type="button" onClick={onOpenLogin} className="fl-btn-primary">
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>Accéder à mon espace</span>
            </button>
          </div>
        </div>
      </header>

      <main className="fl-landing-main">
        {/* Section 1 : Hero */}
        <section id="accueil" className="fl-hero">
          <div className="fl-hero-inner">
            <div className="fl-hero-copy">
              <div className="fl-eyebrow">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Sécurité numérique souveraine</span>
              </div>
              <h1>
                Vos données. Vos clés.
                <span>Votre souveraineté.</span>
              </h1>
              <p>
                FASOLOCK chiffre et protège vos messages et documents de bout en bout,
                avec des clés générées et conservées exclusivement sur votre appareil.
              </p>
              <div className="fl-hero-cta">
                <button type="button" onClick={onOpenLogin} className="fl-btn-gold">
                  <Unlock className="w-4 h-4" aria-hidden="true" />
                  <span>Accéder à mon espace</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <a href="#fonctionnalites" className="fl-hero-secondary">
                  <span>Découvrir l’architecture</span>
                </a>
              </div>
            </div>

            <div className="fl-hero-media">
              <img
                src={publicAsset('images/profil.png')}
                alt="Bouclier et cadenas cryptographique FASOLOCK au Burkina Faso"
                referrerPolicy="no-referrer"
                onError={handleImageFallback}
              />
            </div>
          </div>
        </section>

        {/* Section 2 : Principes cryptographiques (4 cartes hexagonales horizontales) */}
        <section id="fonctionnalites" className="fl-section-band fl-band-soft" aria-labelledby="pillars-title">
          <div className="fl-section fl-section-framed">
            <header className="fl-section-heading">
              <div className="fl-eyebrow is-dark">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Principes cryptographiques</span>
              </div>
              <h2 id="pillars-title">Une protection conçue pour la confidentialité réelle</h2>
              <p>
                Chaque échange est chiffré et signé localement avant de quitter votre navigateur.
              </p>
            </header>

            <div className="fl-pillars-grid">
              {CRYPTO_PILLARS.map(pillar => (
                <article key={pillar.id} className="fl-pillar-card">
                  <div className="fl-pillar-stage">
                    <div className="fl-pillar-hex-shadow" aria-hidden="true">
                      <div className="fl-pillar-hex">
                        <span className="fl-pillar-diamond">
                          {renderLandingIcon(pillar.icon, 'w-5 h-5')}
                        </span>
                      </div>
                    </div>
                    <span className="fl-pillar-index" aria-hidden="true">{pillar.number}</span>
                  </div>

                  <div className="fl-pillar-body">
                    <span className="fl-pillar-kicker">{pillar.kicker}</span>
                    <h3>{pillar.title}</h3>
                    <span className="fl-pillar-rule" aria-hidden="true" />
                    <p>{pillar.description}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3 : Souveraineté & Contrôle */}
        <section id="securite" className="fl-section-band fl-band-white" aria-labelledby="sovereignty-title">
          <div className="fl-section">
            <div className="fl-sovereignty-shell fl-showcase-grid">
              <div className="fl-sovereignty-visual">
                <img
                  src={publicAsset('images/chiffrement.png')}
                  alt="Coffre et clé cryptographique souveraine FASOLOCK"
                  referrerPolicy="no-referrer"
                  onError={handleImageFallback}
                />
                <svg
                  className="fl-sovereignty-diagonal"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="flGoldSlice" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f7c93b" />
                      <stop offset="55%" stopColor="#f2b705" />
                      <stop offset="100%" stopColor="#d99a00" />
                    </linearGradient>
                  </defs>
                  <path d="M 10,0 Q 78,50 14,100 L 100,100 L 100,0 Z" fill="url(#flGoldSlice)" />
                  <path d="M 24,0 Q 92,50 28,100 L 100,100 L 100,0 Z" fill="#fbfdfb" />
                </svg>
              </div>

              <div className="fl-showcase-copy">
                <div className="fl-sovereignty-tag">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Souveraineté & Contrôle</span>
                </div>
                <h2 id="sovereignty-title">
                  Le verrou numérique de référence au{' '}
                  <span className="fl-highlight-burkina">Burkina Faso.</span>
                </h2>
                <p>
                  FASOLOCK vous redonne le contrôle complet de vos communications sensibles et de vos
                  documents confidentiels, sans confier vos secrets à un tiers.
                </p>
                <ul className="fl-sovereignty-list">
                  {SOVEREIGNTY_HIGHLIGHTS.map(item => (
                    <li key={item.id}>
                      <a href={item.href} className="fl-sovereignty-row">
                        <span className="fl-sovereignty-row-icon" aria-hidden="true">
                          {renderSovereigntyIcon(item.icon)}
                        </span>
                        <span className="fl-sovereignty-row-label">{item.label}</span>
                        <ChevronRight className="w-4 h-4 fl-sovereignty-row-arrow" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4 : Fonctionnement simple (parcours en 3 étapes connectées) */}
        <section id="comment-ca-marche" className="fl-section-band fl-band-soft" aria-labelledby="steps-title">
          <div className="fl-section fl-section-framed">
          <header className="fl-section-heading fl-section-heading-center">
            <div className="fl-eyebrow is-dark">
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Fonctionnement simple</span>
            </div>
            <h2 id="steps-title">Trois étapes pour sécuriser vos échanges</h2>
            <p>
              Créez votre identité en quelques secondes et échangez des contenus scellés avec vos contacts.
            </p>
          </header>

          <ol className="fl-steps-grid">
            {WORKFLOW_STEPS.map(step => (
              <li key={step.id} className="fl-step-card">
                <div className="fl-step-head">
                  <span className="fl-step-icon" aria-hidden="true">
                    {renderLandingIcon(step.icon, 'w-6 h-6')}
                  </span>
                  <div className="fl-step-badge-group">
                    <span className="fl-step-phase">{step.phase}</span>
                    <span className="fl-step-num" aria-hidden="true">{step.number}</span>
                  </div>
                </div>

                <h3>{step.title}</h3>
                <span className="fl-step-rule" aria-hidden="true" />
                <p>{step.description}</p>

                <div className="fl-step-footer">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>{step.outcome}</span>
                </div>
              </li>
            ))}
          </ol>

            <div className="fl-steps-cta">
              <button type="button" onClick={onOpenLogin} className="fl-btn-primary">
                <Unlock className="w-4 h-4" aria-hidden="true" />
                <span>Créer ou ouvrir mon espace</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* Section 5 : Questions fréquentes */}
        <section id="faq" className="fl-section-band fl-band-white" aria-labelledby="faso-faq-title">
          <div className="fl-section fl-section-framed fl-faq-radial-layout">
            <div className="fl-faq-hub-col">
              <div className="fl-faq-hub-ring">
                <div className="fl-faq-hub-core">
                  <span className="fl-faq-hub-kicker">Questions fréquentes</span>
                  <h2 id="faso-faq-title">Tout comprendre sur votre sécurité</h2>
                  <p>Réponses essentielles sur vos clés locales, la confidentialité et la révocation.</p>
                  <button type="button" onClick={onOpenRecovery} className="fl-btn-gold">
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>Révoquer une clé</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="fl-faq-steps-list">
              {FAQ_ENTRIES.map(entry => (
                <details key={entry.id} className="fl-faq-step-item">
                  <summary className="fl-faq-step-summary">
                    <span className="fl-faq-step-medallion" aria-hidden="true">
                      {renderLandingIcon(entry.icon, 'w-5 h-5')}
                    </span>
                    <span className="fl-faq-step-bar">
                      <span className="fl-faq-step-num">{entry.number}</span>
                      <span className="fl-faq-step-title">{entry.question}</span>
                      <span className="fl-faq-plus" aria-hidden="true">
                        <Plus className="w-4 h-4" />
                      </span>
                    </span>
                  </summary>
                  <div className="fl-faq-step-body">
                    <p>
                      {entry.answer}
                      {entry.actionLabel && (
                        <>
                          {' '}
                          <button type="button" onClick={onOpenRecovery} className="fl-inline-link-btn">
                            {entry.actionLabel}
                          </button>
                        </>
                      )}
                    </p>
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Section 6 : Contactez-nous */}
        <section id="contactez-nous" className="fl-section-band fl-band-soft" aria-labelledby="contact-section-title">
          <div className="fl-section fl-section-framed fl-contact-section">
            <header className="fl-section-heading fl-section-heading-center">
              <div className="fl-eyebrow is-dark">
                <Mail className="w-4 h-4" aria-hidden="true" />
                <span>Contactez-nous</span>
              </div>
              <h2 id="contact-section-title">Discutons de vos besoins de sécurité</h2>
              <p>
                Une question sur FASOLOCK, un déploiement ou un accompagnement ? Envoyez-nous un message directement.
              </p>
            </header>

            <div className="fl-contact-grid">
              <aside className="fl-contact-info-card" aria-label="Coordonnées directes">
                {CONTACT_CHANNELS.map(channel => (
                  <div key={channel.id} className="fl-contact-info-item">
                    <span className="fl-contact-info-icon" aria-hidden="true">
                      {renderContactIcon(channel.icon)}
                    </span>
                    <div>
                      <h3>{channel.label}</h3>
                      {channel.href ? (
                        <a
                          href={channel.href}
                          {...(channel.href.startsWith('http')
                            ? { target: '_blank', rel: 'noopener noreferrer' }
                            : {})}
                        >
                          {channel.value}
                        </a>
                      ) : (
                        <p>{channel.value}</p>
                      )}
                    </div>
                  </div>
                ))}
              </aside>

              <form className="fl-contact-form-card" onSubmit={handleContactSubmit} noValidate>
                <div className="fl-contact-row-2">
                  <div className="fl-contact-field">
                    <label htmlFor="contact-name">Votre Nom</label>
                    <input
                      id="contact-name"
                      type="text"
                      className="cyber-input"
                      placeholder="Votre nom complet"
                      value={contactSenderName}
                      onChange={e => setContactSenderName(e.target.value)}
                    />
                  </div>
                  <div className="fl-contact-field">
                    <label htmlFor="contact-email">Votre Email</label>
                    <input
                      id="contact-email"
                      type="email"
                      className="cyber-input"
                      placeholder="votre@email.com"
                      value={contactSenderEmail}
                      onChange={e => setContactSenderEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="fl-contact-field">
                  <label htmlFor="contact-subject">Sujet</label>
                  <input
                    id="contact-subject"
                    type="text"
                    className="cyber-input"
                    placeholder="Objet de votre message"
                    value={contactSubject}
                    onChange={e => setContactSubject(e.target.value)}
                  />
                </div>

                <div className="fl-contact-field">
                  <label htmlFor="contact-message">Message</label>
                  <textarea
                    id="contact-message"
                    rows={5}
                    className="cyber-textarea"
                    placeholder="Décrivez votre besoin ou votre question..."
                    value={contactBody}
                    onChange={e => setContactBody(e.target.value)}
                  />
                </div>

                {contactFormError && <p className="auth-error" role="alert">{contactFormError}</p>}
                {contactFormStatus && <p className="recovery-notice" role="status">{contactFormStatus}</p>}

                <div>
                  <button type="submit" className="fl-btn-primary">
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>Envoyer le message</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      <AppFooter />
    </div>
  );
}
