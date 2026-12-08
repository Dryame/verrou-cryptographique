import React, { useState } from 'react';
import {
  ChevronRight,
  CreditCard,
  FileText,
  Plus,
  Save,
  Search,
  Trash2,
  User,
  Users
} from 'lucide-react';
import type { Contact } from '../types/workspace';

interface ContactsPanelProps {
  contacts: Contact[];
  blockedFingerprints: string[];
  compactLists: boolean;
  onDeleteContact: (contactId: string) => void;
  onAddContact: (name: string, cardText: string) => Promise<void>;
}

function ContactsEmptyIllustration() {
  return (
    <svg className="ws-model2-illustration" viewBox="0 0 180 150" fill="none" aria-hidden="true">
      <ellipse cx="86" cy="134" rx="54" ry="8" fill="#e5f2ea" />
      <path d="M36 96C26 84 22 68 32 54C42 66 44 82 36 96Z" fill="#d9efe2" />
      <path d="M138 98C150 86 156 70 144 56C134 68 132 84 138 98Z" fill="#e6f5ec" />
      <rect x="44" y="28" width="14" height="90" rx="5" fill="#064724" />
      <rect x="52" y="26" width="68" height="94" rx="12" fill="#23b361" />
      <rect x="58" y="32" width="58" height="82" rx="9" fill="#ffffff" />
      <rect x="38" y="42" width="14" height="8" rx="4" fill="#18954e" />
      <rect x="38" y="66" width="14" height="8" rx="4" fill="#18954e" />
      <rect x="38" y="90" width="14" height="8" rx="4" fill="#18954e" />
      <circle cx="87" cy="60" r="11" fill="#0f7c40" />
      <path d="M69 91C69 80 77 74 87 74C97 74 105 80 105 91" fill="#0f7c40" />
      <circle cx="118" cy="106" r="20" fill="#0a6a35" stroke="#ffffff" strokeWidth="3.5" />
      <path d="M118 98V114M110 106H126" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M126 36L134 26M134 45L145 38M136 56L146 54" stroke="#f2b705" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

export function ContactsPanel({
  contacts,
  blockedFingerprints,
  compactLists,
  onDeleteContact,
  onAddContact
}: ContactsPanelProps) {
  const [contactSearch, setContactSearch] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactKey, setContactKey] = useState('');
  const [contactError, setContactError] = useState('');
  const [contactSuccess, setContactSuccess] = useState('');

  const blockedSet = new Set(blockedFingerprints);
  const activeContacts = contacts.filter(contact => !blockedSet.has(contact.empreinte));

  const filteredContacts = activeContacts.filter(contact => {
    const query = contactSearch.trim().toLowerCase();
    if (!query) return true;
    return contact.name.toLowerCase().includes(query);
  });

  const handleSubmitAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!contactKey.trim()) {
      setContactError('Veuillez coller une carte VERROU-CARTE valide.');
      return;
    }
    try {
      await onAddContact(contactName, contactKey);
      setContactName('');
      setContactKey('');
      setContactError('');
      setContactSuccess('Contact ajouté à votre répertoire.');
      window.setTimeout(() => setContactSuccess(''), 3000);
    } catch (error) {
      setContactSuccess('');
      setContactError(error instanceof Error ? error.message : 'Carte contact invalide.');
    }
  };

  return (
    <div className="ws-model2-grid">
      <section className="ws-model2-card has-bottom-wave" aria-label="Répertoire des contacts">
        <div className="ws-model2-toolbar">
          <span className="ws-model2-count-pill">
            <Users className="w-4 h-4" aria-hidden="true" />
            <span>Mes contacts ({activeContacts.length})</span>
          </span>

          <div className="ws-model2-search">
            <Search className="w-4 h-4" aria-hidden="true" />
            <input
              type="search"
              value={contactSearch}
              onChange={event => setContactSearch(event.target.value)}
              placeholder="Rechercher"
              aria-label="Rechercher un contact"
            />
          </div>
        </div>

        {activeContacts.length === 0 ? (
          <div className="ws-model2-empty">
            <ContactsEmptyIllustration />
            <h3>Aucun contact enregistré</h3>
            <p>
              Ajoutez votre premier contact à l’aide du formulaire ci-contre pour commencer à échanger en toute sécurité.
            </p>
          </div>
        ) : filteredContacts.length === 0 ? (
          <div className="ws-empty-inline">
            <Search className="w-5 h-5" aria-hidden="true" />
            <p>Aucun contact ne correspond à « {contactSearch} ».</p>
          </div>
        ) : (
          <div className={`ws-wa-directory${compactLists ? ' is-compact' : ''}`}>
            <ul className="ws-wa-list" aria-label="Liste des contacts enregistrés">
              {filteredContacts.map(contact => (
                <li key={contact.id} className="ws-wa-row">
                  <div className="ws-wa-avatar-wrap" aria-hidden="true">
                    <span className="ws-wa-avatar">
                      {contact.name.trim().charAt(0).toUpperCase() || 'C'}
                    </span>
                  </div>

                  <div className="ws-wa-body">
                    <div className="ws-wa-top-line">
                      <strong>{contact.name}</strong>
                    </div>
                    <div className="ws-wa-bottom-line">
                      <span className="ws-wa-meta-text">Correspondant prêt pour l’échange chiffré</span>
                    </div>
                  </div>

                  <div className="ws-wa-actions">
                    <button
                      type="button"
                      onClick={() => onDeleteContact(contact.id)}
                      className="ws-icon-danger-btn"
                      aria-label={`Supprimer ${contact.name}`}
                      title={`Supprimer ${contact.name}`}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <svg className="ws-model2-card-wave" viewBox="0 0 420 56" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 56V26C98 14 218 44 332 22C368 15 398 12 420 16V56H0Z" fill="#edf7f1" />
          <path d="M0 56V36C116 24 234 52 420 28V56H0Z" fill="#dff1e7" />
        </svg>
      </section>

      <aside className="ws-model2-card is-form-card" aria-label="Ajouter un contact">
        <div className="ws-model2-dots" aria-hidden="true" />

        <header className="ws-model2-form-head">
          <span className="ws-model2-form-badge" aria-hidden="true">
            <Plus className="w-5 h-5" />
          </span>
          <div>
            <h3>Ajouter un contact</h3>
            <p>Créez un nouveau contact dans votre répertoire.</p>
          </div>
        </header>

        <div className="ws-model2-accent-rule" aria-hidden="true">
          <span className="is-green" />
          <span className="is-gold" />
        </div>

        <form onSubmit={handleSubmitAdd} className="ws-contact-form is-clean">
          <div className="ws-field-panel">
            <label htmlFor="new-contact-name" className="ws-model2-field-label">
              <User className="w-4 h-4" aria-hidden="true" />
              <span>Nom du contact (facultatif)</span>
            </label>
            <div className="ws-model2-input-shell">
              <span className="ws-model2-input-icon" aria-hidden="true">
                <User className="w-4 h-4" />
              </span>
              <input
                id="new-contact-name"
                type="text"
                placeholder="Ex : Aminata Ouédraogo"
                value={contactName}
                onChange={event => setContactName(event.target.value)}
                className="ws-model2-input"
              />
            </div>
          </div>

          <div className="ws-field-panel">
            <label htmlFor="new-contact-card" className="ws-model2-field-label">
              <CreditCard className="w-4 h-4" aria-hidden="true" />
              <span>Carte publique VERROU-CARTE</span>
            </label>
            <div className="ws-model2-textarea-shell">
              <span className="ws-model2-textarea-icon" aria-hidden="true">
                <FileText className="w-4 h-4" />
              </span>
              <textarea
                id="new-contact-card"
                rows={5}
                placeholder="Collez ici la carte VERROU-CARTE complète…"
                value={contactKey}
                onChange={event => setContactKey(event.target.value)}
                className="ws-model2-textarea mono"
              />
            </div>
          </div>

          {contactError && <p role="alert" className="auth-error">{contactError}</p>}
          {contactSuccess && <p role="status" className="ws-profile-photo-note">{contactSuccess}</p>}

          <button type="submit" className="ws-model2-submit-btn">
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>Ajouter le contact</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      </aside>
    </div>
  );
}
