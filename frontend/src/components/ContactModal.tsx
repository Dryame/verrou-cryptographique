import React, { useEffect, useState } from 'react';
import { Mail, Send, X } from 'lucide-react';
import { CONTACT_CHANNELS, CONTACT_SUPPORT_EMAIL } from '../data/landingContent';
import { GoldMedallionIcon } from './GoldMedallionIcon';

interface ContactModalProps {
  open: boolean;
  onClose: () => void;
}

function renderChannelIcon(icon: 'map' | 'phone' | 'mail') {
  return <GoldMedallionIcon name={icon} className="fl-gold-medallion-channel" />;
}

export function ContactModal({ open, onClose }: ContactModalProps) {
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [formError, setFormError] = useState('');
  const [formStatus, setFormStatus] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const nom = senderName.trim();
    const email = senderEmail.trim();
    const sujet = subject.trim();
    const msg = body.trim();

    if (!nom || !email || !sujet || !msg) {
      setFormError('Veuillez renseigner votre nom, votre email, le sujet et votre message.');
      setFormStatus('');
      return;
    }

    setFormError('');
    const mailtoBody = `Nom : ${nom}\nEmail : ${email}\n\n${msg}`;
    const mailtoHref = `mailto:${CONTACT_SUPPORT_EMAIL}?subject=${encodeURIComponent(`[FASOLOCK] ${sujet}`)}&body=${encodeURIComponent(mailtoBody)}`;
    window.location.href = mailtoHref;
    setFormStatus(`Votre message est prêt dans votre client de messagerie vers ${CONTACT_SUPPORT_EMAIL}.`);
    setSenderName('');
    setSenderEmail('');
    setSubject('');
    setBody('');
  };

  return (
    <div className="fl-modal-backdrop" onClick={onClose}>
      <section
        className="fl-modal-card fl-contact-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-modal-title"
        onClick={event => event.stopPropagation()}
      >
        <header className="fl-modal-head">
          <div className="fl-modal-title-group">
            <span className="fl-modal-badge" aria-hidden="true">
              <Mail className="w-5 h-5" />
            </span>
            <div>
              <h2 id="contact-modal-title">Contactez-moi</h2>
              <p>Une question ? Envoyez un message directement.</p>
            </div>
          </div>
          <button
            type="button"
            className="fl-modal-close"
            onClick={onClose}
            aria-label="Fermer le formulaire de contact"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <form className="fl-modal-body fl-contact-modal-form" onSubmit={handleSubmit} noValidate>
          <ul className="fl-contact-modal-channels" aria-label="Coordonnées directes">
            {CONTACT_CHANNELS.map(channel => (
              <li key={channel.id} className="fl-contact-modal-channel">
                {renderChannelIcon(channel.icon)}
                {channel.href ? (
                  <a href={channel.href}>{channel.value}</a>
                ) : (
                  <span>{channel.value}</span>
                )}
              </li>
            ))}
          </ul>

          <div className="fl-contact-row-2">
            <div className="fl-contact-field">
              <label htmlFor="modal-contact-name">Nom</label>
              <input
                id="modal-contact-name"
                type="text"
                className="cyber-input"
                placeholder="Votre nom"
                value={senderName}
                onChange={e => setSenderName(e.target.value)}
              />
            </div>
            <div className="fl-contact-field">
              <label htmlFor="modal-contact-email">Email</label>
              <input
                id="modal-contact-email"
                type="email"
                className="cyber-input"
                placeholder="votre@email.com"
                value={senderEmail}
                onChange={e => setSenderEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="fl-contact-field">
            <label htmlFor="modal-contact-subject">Sujet</label>
            <input
              id="modal-contact-subject"
              type="text"
              className="cyber-input"
              placeholder="Objet"
              value={subject}
              onChange={e => setSubject(e.target.value)}
            />
          </div>

          <div className="fl-contact-field">
            <label htmlFor="modal-contact-message">Message</label>
            <textarea
              id="modal-contact-message"
              rows={4}
              className="cyber-textarea"
              placeholder="Votre message..."
              value={body}
              onChange={e => setBody(e.target.value)}
            />
          </div>

          {formError && <p className="auth-error" role="alert">{formError}</p>}
          {formStatus && <p className="recovery-notice" role="status">{formStatus}</p>}

          <footer className="fl-modal-footer-btns">
            <button type="button" className="ws-inline-btn" onClick={onClose}>
              Fermer
            </button>
            <button type="submit" className="fl-btn-primary">
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Envoyer</span>
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
