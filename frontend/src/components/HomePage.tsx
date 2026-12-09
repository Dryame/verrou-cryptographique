import React, { useState } from 'react';
import {
  BookOpen,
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
import { PWAInstallButton } from './PWAInstallButton';
import { ResilientImage } from './ResilientImage';
import { CHIFFREMENT_IMAGE_CANDIDATES } from '../data/workspaceNavigation';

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

export function HomePage({ onOpenLogin, onOpenRecovery }: HomePageProps) {
  const [contactSenderName, setContactSenderName] = useState('');
  const [contactSenderEmail, setContactSenderEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactBody, setContactBody] = useState('');
  const [contactFormError, setContactFormError] = useState('');
  const [contactFormStatus, setContactFormStatus] = useState('');
  const [openFaqIds, setOpenFaqIds] = useState<string[]>([FAQ_ENTRIES[0].id]);

  const allFaqOpen = FAQ_ENTRIES.every(entry => openFaqIds.includes(entry.id));

  const toggleFaqItem = (id: string) => {
    setOpenFaqIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  const handleFaqLearnMore = () => {
    if (allFaqOpen) {
      setOpenFaqIds([FAQ_ENTRIES[0].id]);
      return;
    }
    setOpenFaqIds(FAQ_ENTRIES.map(entry => entry.id));
    const listEl = document.getElementById('faq-accordion-list');
    if (listEl) {
      listEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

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

  const heroBackgroundStyle: React.CSSProperties = {
    backgroundImage: `linear-gradient(108deg, rgba(2, 24, 13, 0.92) 0%, rgba(4, 38, 20, 0.80) 48%, rgba(4, 38, 20, 0.56) 100%), url('${publicAsset('images/profil.png')}'), url('${publicAsset('images/accueil.png')}')`
  };

  return (
    <div className="verrou-app">
      <header className="fl-header">
        <div className="fl-header-inner">
          <a href="#accueil" aria-label="FASOLOCK Accueil">
            <FasoLockLogo />
          </a>

          <div className="fl-header-actions">
            <PWAInstallButton className="fl-btn-ghost fl-header-install-btn" label="Installer" />
            <button
              type="button"
              onClick={onOpenRecovery}
              className="fl-btn-ghost fl-header-revoke-btn"
              title="Révoquer une clé"
              aria-label="Révoquer une clé"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span className="fl-header-revoke-label">Révoquer une clé</span>
            </button>
            <button type="button" onClick={onOpenLogin} className="fl-btn-primary fl-header-login-btn">
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span className="fl-label-desktop">Accéder à mon espace</span>
              <span className="fl-label-mobile">Mon espace</span>
            </button>
          </div>
        </div>
      </header>

      <main className="fl-landing-main">
        {/* Section 1 : Hero plein arrière-plan propre */}
        <section id="accueil" className="fl-hero fl-hero-bg" style={heroBackgroundStyle}>
          <div className="fl-hero-inner is-fullbg">
            <div className="fl-hero-copy">
              <p className="fl-eyebrow">Sécurité numérique souveraine</p>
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
          </div>
        </section>

        {/* Section 2 : Principes cryptographiques (architecture claire et fluide sur mobile) */}
        <section id="fonctionnalites" className="fl-section-band fl-band-soft" aria-labelledby="pillars-title">
          <div className="fl-section fl-section-framed">
            <header className="fl-section-heading">
              <p className="fl-eyebrow is-dark">Principes cryptographiques</p>
              <h2 id="pillars-title">Une protection conçue pour la confidentialité réelle</h2>
              <p>
                Chaque échange est chiffré et signé localement avant de quitter votre navigateur.
              </p>
            </header>

            <div className="fl-pillars-grid">
              {CRYPTO_PILLARS.map(pillar => (
                <article key={pillar.id} className="fl-pillar-card">
                  <div className="fl-pillar-head">
                    <span className="fl-pillar-icon-box" aria-hidden="true">
                      {renderLandingIcon(pillar.icon, 'w-5 h-5')}
                    </span>
                    <div className="fl-pillar-meta">
                      <span className="fl-pillar-index">{pillar.number}</span>
                      <span className="fl-pillar-kicker">{pillar.kicker}</span>
                    </div>
                  </div>

                  <div className="fl-pillar-body">
                    <h3>{pillar.title}</h3>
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
                <ResilientImage
                  sources={CHIFFREMENT_IMAGE_CANDIDATES}
                  alt="Coffre et clé cryptographique souveraine FASOLOCK"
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
                <p className="fl-eyebrow is-dark">Souveraineté &amp; Contrôle</p>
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

        {/* Section 4 : Fonctionnement simple (parcours épuré en 3 étapes) */}
        <section id="comment-ca-marche" className="fl-section-band fl-band-soft" aria-labelledby="steps-title">
          <div className="fl-section fl-section-framed">
            <header className="fl-section-heading fl-section-heading-center">
              <p className="fl-eyebrow is-dark">Fonctionnement simple</p>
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
                      {renderLandingIcon(step.icon, 'w-5 h-5')}
                    </span>
                    <div className="fl-step-meta">
                      <span className="fl-step-phase">{step.phase}</span>
                      <span className="fl-step-num" aria-hidden="true">{step.number}</span>
                    </div>
                  </div>

                  <h3>{step.title}</h3>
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

        {/* Section 5 : Questions fréquentes (visuel dédié + accordéon éditorial) */}
        <section id="faq" className="fl-section-band fl-band-white" aria-labelledby="faso-faq-title">
          <div className="fl-section fl-section-framed fl-faq-layout">
            <div className="fl-faq-media-col">
              <div className="fl-faq-visual-card">
                <ResilientImage
                  sources={[publicAsset('assets/aistudio/questions_46fabb2c.png'), publicAsset('images/accueil.png')]}
                  alt="Illustration Questions fréquentes FASOLOCK — Tout comprendre sur votre sécurité"
                />
                <button
                  type="button"
                  className="fl-faq-learn-more-btn"
                  onClick={handleFaqLearnMore}
                  aria-expanded={allFaqOpen}
                  aria-controls="faq-accordion-list"
                  title={allFaqOpen ? 'Réduire toutes les réponses' : 'Déplier toutes les réponses de la FAQ'}
                >
                  <BookOpen className="w-4 h-4 fl-faq-learn-book" aria-hidden="true" />
                  <span>{allFaqOpen ? 'Réduire' : 'En savoir plus'}</span>
                  <ChevronRight className="w-4 h-4 fl-faq-learn-arrow" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="fl-faq-content">
              <header className="fl-faq-header">
                <p className="fl-eyebrow is-dark">Questions fréquentes</p>
                <h2 id="faso-faq-title">Réponses essentielles sur vos clés et votre souveraineté</h2>
                <p>
                  Gestion locale des clés, signature numérique authentifiée et révocation autonome sans serveur tiers.
                </p>
              </header>

              <div id="faq-accordion-list" className="fl-faq-list">
                {FAQ_ENTRIES.map(entry => {
                  const isOpen = openFaqIds.includes(entry.id);
                  return (
                    <details key={entry.id} className="fl-faq-item" open={isOpen}>
                      <summary
                        className="fl-faq-summary"
                        onClick={event => {
                          event.preventDefault();
                          toggleFaqItem(entry.id);
                        }}
                      >
                        <span className="fl-faq-num">{entry.number}</span>
                        <span className="fl-faq-question">{entry.question}</span>
                        <span className="fl-faq-toggle" aria-hidden="true">
                          <Plus className="w-4 h-4" />
                        </span>
                      </summary>
                      <div className="fl-faq-answer">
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
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Section 6 : Contactez-nous */}
        <section id="contactez-nous" className="fl-section-band fl-band-soft" aria-labelledby="contact-section-title">
          <div className="fl-section fl-section-framed fl-contact-section">
            <header className="fl-section-heading fl-section-heading-center">
              <p className="fl-eyebrow is-dark">Contactez-nous</p>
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
