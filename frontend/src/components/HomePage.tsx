import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Lock,
  Unlock
} from 'lucide-react';
import {
  CRYPTO_PILLARS,
  FAQ_ENTRIES,
  SOVEREIGNTY_HIGHLIGHTS,
  WORKFLOW_STEPS,
  publicAsset
} from '../data/landingContent';
import heroBgImage from '../assets/images/hero_fasolock_phone_clean_1797676410663.jpg';
import { AppFooter, FasoLockLogo } from './BrandChrome';
import { GoldMedallionIcon } from './GoldMedallionIcon';
import { ResilientImage } from './ResilientImage';
import { PWAInstallButton } from './PWAInstallButton';
import { CHIFFREMENT_IMAGE_CANDIDATES } from '../data/workspaceNavigation';

interface HomePageProps {
  onOpenLogin: () => void;
}

function renderSovereigntyIcon(icon: 'key' | 'shield' | 'refresh') {
  return <GoldMedallionIcon name={icon} className="fl-gold-medallion-row" />;
}

function renderPillarIcon(icon: 'lock' | 'shield' | 'file' | 'zap') {
  return <GoldMedallionIcon name={icon} className="fl-gold-medallion-pillar" />;
}

export function HomePage({ onOpenLogin }: HomePageProps) {
  const [openFaqIds, setOpenFaqIds] = useState<string[]>([]);

  const allFaqOpen = FAQ_ENTRIES.every(entry => openFaqIds.includes(entry.id));

  const toggleFaqItem = (id: string) => {
    setOpenFaqIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  const handleFaqLearnMore = () => {
    if (allFaqOpen) {
      setOpenFaqIds([]);
      return;
    }
    setOpenFaqIds(FAQ_ENTRIES.map(entry => entry.id));
    const listEl = document.getElementById('faq-accordion-list');
    if (listEl) {
      listEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  return (
    <div className="verrou-app">
      <header className="fl-header">
        <div className="fl-header-inner">
          <a href="#accueil" aria-label="FASOLOCK Accueil">
            <FasoLockLogo />
          </a>

          <div className="fl-header-actions">
            <PWAInstallButton
              showManualFallback
              className="fl-btn-ghost fl-home-install-btn"
              label="Installer"
            />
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
              <h1>
                Vos données.
                <span>Votre souveraineté.</span>
              </h1>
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
                <button
                  key={pillar.id}
                  type="button"
                  className="fl-pillar-card"
                  onClick={onOpenLogin}
                >
                  <span className="fl-pillar-circle-icon" aria-hidden="true">
                    {renderPillarIcon(pillar.icon)}
                  </span>
                  <div className="fl-pillar-body">
                    <h3>{pillar.title}</h3>
                    <p>{pillar.description}</p>
                  </div>
                  <span className="fl-pillar-arrow" aria-hidden="true">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </button>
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
        <section id="comment-ca-marche" className="fl-section-band fl-band-soft fl-steps-band" aria-labelledby="steps-title">
          <div className="fl-section fl-steps-container">
            <header className="fl-steps-header">
              <div className="fl-steps-eyebrow-row">
                <span className="fl-steps-eyebrow-line" aria-hidden="true" />
                <span className="fl-steps-eyebrow-badge">EN 3 ÉTAPES</span>
                <span className="fl-steps-eyebrow-line" aria-hidden="true" />
              </div>
              <h2 id="steps-title">
                Simple et <span>immédiat</span>
              </h2>
              <p>Créez votre accès et échangez en toute sécurité.</p>
              <span className="fl-steps-header-bar" aria-hidden="true" />
            </header>

            <ol className="fl-steps-grid">
              {WORKFLOW_STEPS.map((step, index) => {
                const isMiddle = index === 1;
                const ctaLabel =
                  index === 0
                    ? 'Créer un compte'
                    : index === 1
                      ? 'Confirmer un contact'
                      : 'Se connecter';

                return (
                  <li
                    key={step.id}
                    className={`fl-step-card${isMiddle ? ' is-featured' : ''}`}
                  >
                    <span className="fl-step-circle-badge" aria-hidden="true">
                      {step.number}
                    </span>
                    <div className="fl-step-body">
                      <h3>{step.title}</h3>
                      <p>{step.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className={`fl-step-action-btn${isMiddle ? ' is-gold' : ' is-outline'}`}
                    >
                      <span>{ctaLabel}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ol>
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
                {FAQ_ENTRIES.map((entry, index) => {
                  const isOpen = openFaqIds.includes(entry.id);
                  const toneClass =
                    index === 0
                      ? 'is-emerald'
                      : index === 1
                        ? 'is-forest'
                        : index === 2
                          ? 'is-jade'
                          : 'is-gold';
                  return (
                    <details key={entry.id} className={`fl-faq-item ${toneClass}`} open={isOpen}>
                      <summary
                        className="fl-faq-summary"
                        onClick={event => {
                          event.preventDefault();
                          toggleFaqItem(entry.id);
                        }}
                      >
                        <span className="fl-faq-question">{entry.question}</span>
                        <span className="fl-faq-toggle" aria-hidden="true">
                          <ChevronRight className="w-4 h-4" />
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

      </main>

      <AppFooter />
    </div>
  );
}
