import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Unlock
} from 'lucide-react';
import {
  CONTACT_CHANNELS,
  CONTACT_SUPPORT_EMAIL,
  CRYPTO_PILLARS,
  FAQ_ENTRIES,
  SOVEREIGNTY_HIGHLIGHTS,
  WORKFLOW_STEPS,
  publicAsset
} from '../data/landingContent';
import heroBgImage from '../assets/images/hero_fasolock_clean_1797452549805.jpg';
import { AppFooter, FasoLockLogo } from './BrandChrome';
import { ResilientImage } from './ResilientImage';
import { CHIFFREMENT_IMAGE_CANDIDATES } from '../data/workspaceNavigation';

interface HomePageProps {
  onOpenLogin: () => void;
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

export function HomePage({ onOpenLogin }: HomePageProps) {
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

  return (
    <div className="verrou-app">
      <header className="fl-header">
        <div className="fl-header-inner">
          <a href="#accueil" aria-label="FASOLOCK Accueil">
            <FasoLockLogo />
          </a>

          <div className="fl-header-actions">
            <button type="button" onClick={onOpenLogin} className="fl-btn-primary fl-header-login-btn">
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span className="fl-label-desktop">Accéder à mon espace</span>
              <span className="fl-label-mobile">Mon espace</span>
            </button>
          </div>
        </div>
      </header>

      <main className="fl-landing-main">
        {/* Section 1 : Hero plein arrière-plan étendu */}
        <section id="accueil" className="fl-hero">
          <ResilientImage
            sources={[heroBgImage, publicAsset('images/accueil.png')]}
            alt=""
            className="fl-hero-bg-media"
            aria-hidden="true"
          />
          <div className="fl-hero-scrim" aria-hidden="true" />
          <div className="fl-hero-inner">
            <div className="fl-hero-copy">
              <p className="fl-eyebrow">Souveraineté numérique</p>
              <h1>
                Vos données.
                <span>Votre souveraineté.</span>
              </h1>
              <p>
                Chiffrez vos messages et fichiers directement sur votre appareil.
              </p>
              <div className="fl-hero-cta">
                <button type="button" onClick={onOpenLogin} className="fl-btn-gold">
                  <Unlock className="w-4 h-4" aria-hidden="true" />
                  <span>Accéder à mon espace</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <a href="#fonctionnalites" className="fl-hero-secondary">
                  <span>Découvrir</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2 : Engagements de confidentialité */}
        <section id="fonctionnalites" className="fl-section-band fl-band-soft" aria-labelledby="pillars-title">
          <div className="fl-section fl-section-framed">
            <header className="fl-section-heading">
              <p className="fl-eyebrow is-dark">Garanties</p>
              <h2 id="pillars-title">Confidentialité native</h2>
              <p>Protection locale avant tout envoi.</p>
            </header>

            <div className="fl-pillars-grid">
              {CRYPTO_PILLARS.map(pillar => (
                <article key={pillar.id} className="fl-pillar-card">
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
                  alt="Coffre de protection numérique FASOLOCK"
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
                <p className="fl-eyebrow is-dark">Souveraineté</p>
                <h2 id="sovereignty-title">
                  Le verrou numérique du{' '}
                  <span className="fl-highlight-burkina">Burkina Faso.</span>
                </h2>
                <p>
                  Maîtrisez vos communications et documents sensibles sans intermédiaire.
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
              <p className="fl-eyebrow is-dark">En 3 étapes</p>
              <h2 id="steps-title">Simple et immédiat</h2>
              <p>Créez votre accès et échangez en toute sécurité.</p>
            </header>

            <ol className="fl-steps-grid">
              {WORKFLOW_STEPS.map(step => (
                <li key={step.id} className="fl-step-card">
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
                <span>Ouvrir mon espace</span>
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
                  alt="Questions fréquentes FASOLOCK"
                />
                <button
                  type="button"
                  className="fl-faq-learn-more-btn"
                  onClick={handleFaqLearnMore}
                  aria-expanded={allFaqOpen}
                  aria-controls="faq-accordion-list"
                  title={allFaqOpen ? 'Réduire toutes les réponses' : 'Déplier toutes les réponses'}
                >
                  <BookOpen className="w-4 h-4 fl-faq-learn-book" aria-hidden="true" />
                  <span>{allFaqOpen ? 'Réduire' : 'Tout afficher'}</span>
                  <ChevronRight className="w-4 h-4 fl-faq-learn-arrow" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="fl-faq-content">
              <header className="fl-faq-header">
                <p className="fl-eyebrow is-dark">FAQ</p>
                <h2 id="faso-faq-title">Questions clés</h2>
                <p>Accès, clés locales et sauvegarde.</p>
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
                        <p>{entry.answer}</p>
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
              <p className="fl-eyebrow is-dark">Contact</p>
              <h2 id="contact-section-title">Nous écrire</h2>
              <p>Une question ? Contactez notre équipe.</p>
            </header>

            <div className="fl-contact-grid">
              <aside className="fl-contact-info-card" aria-label="Coordonnées directes">
                {CONTACT_CHANNELS.map(channel => (
                  <div key={channel.id} className="fl-contact-info-item">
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
                    <label htmlFor="contact-name">Nom</label>
                    <input
                      id="contact-name"
                      type="text"
                      className="cyber-input"
                      placeholder="Votre nom"
                      value={contactSenderName}
                      onChange={e => setContactSenderName(e.target.value)}
                    />
                  </div>
                  <div className="fl-contact-field">
                    <label htmlFor="contact-email">Email</label>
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
                    placeholder="Objet"
                    value={contactSubject}
                    onChange={e => setContactSubject(e.target.value)}
                  />
                </div>

                <div className="fl-contact-field">
                  <label htmlFor="contact-message">Message</label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    className="cyber-textarea"
                    placeholder="Votre message..."
                    value={contactBody}
                    onChange={e => setContactBody(e.target.value)}
                  />
                </div>

                {contactFormError && <p className="auth-error" role="alert">{contactFormError}</p>}
                {contactFormStatus && <p className="recovery-notice" role="status">{contactFormStatus}</p>}

                <div>
                  <button type="submit" className="fl-btn-primary">
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>Envoyer</span>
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
