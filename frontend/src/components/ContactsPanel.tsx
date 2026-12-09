import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronRight,
  Copy,
  CreditCard,
  Eye,
  FileText,
  Lock,
  MessageSquare,
  Plus,
  QrCode,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  User,
  UserPlus,
  Users
} from 'lucide-react';
import type { VaultEntry } from '../crypto/vaultStore';
import type { Contact } from '../types/workspace';
import { formatFileSize } from '../utils/filePreview';
import { extractCardFromScannedPayload } from '../utils/magicLinks';

type ContactDetailTab = 'profil' | 'fichiers' | 'activite';

interface ContactsPanelProps {
  contacts: Contact[];
  vaultEntries: VaultEntry[];
  blockedFingerprints: string[];
  compactLists: boolean;
  onDeleteContact: (contactId: string) => void;
  onAddContact: (name: string, cardText: string) => Promise<void>;
  onOpenMyQr: () => void;
  onOpenScanQr: () => void;
  onOpenVaultEntry: (entry: VaultEntry) => void;
  onQuickCompose: (contactId: string, mode: 'message' | 'file') => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0]?.slice(0, 2) || 'CO').toUpperCase();
}

function formatArchiveDate(iso?: string): string {
  if (!iso) return 'Archive locale';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Archive locale';
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function ContactsPanel({
  contacts,
  vaultEntries,
  blockedFingerprints,
  compactLists,
  onDeleteContact,
  onAddContact,
  onOpenMyQr,
  onOpenScanQr,
  onOpenVaultEntry,
  onQuickCompose
}: ContactsPanelProps) {
  const [contactSearch, setContactSearch] = useState('');
  const [selectedContactId, setSelectedContactId] = useState<string>('');
  const [detailTab, setDetailTab] = useState<ContactDetailTab>('profil');
  const [isAddingContact, setIsAddingContact] = useState(false);

  const [contactName, setContactName] = useState('');
  const [contactKey, setContactKey] = useState('');
  const [contactError, setContactError] = useState('');
  const [contactSuccess, setContactSuccess] = useState('');
  const [copiedFp, setCopiedFp] = useState(false);
  const detailCardRef = useRef<HTMLElement | null>(null);

  const handleSelectContact = (contactId: string) => {
    setSelectedContactId(contactId);
    setIsAddingContact(false);
    if (typeof window !== 'undefined' && window.innerWidth <= 1120) {
      window.requestAnimationFrame(() => {
        detailCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  const blockedSet = useMemo(() => new Set(blockedFingerprints), [blockedFingerprints]);
  const activeContacts = useMemo(
    () => contacts.filter(contact => !blockedSet.has(contact.empreinte)),
    [contacts, blockedSet]
  );

  const filteredContacts = useMemo(() => {
    const query = contactSearch.trim().toLowerCase();
    if (!query) return activeContacts;
    return activeContacts.filter(contact =>
      contact.name.toLowerCase().includes(query) ||
      contact.sasCode.toLowerCase().includes(query)
    );
  }, [activeContacts, contactSearch]);

  const selectedContact = useMemo(() => {
    if (activeContacts.length === 0) return null;
    return (
      activeContacts.find(c => c.id === selectedContactId) ??
      filteredContacts[0] ??
      activeContacts[0]
    );
  }, [activeContacts, filteredContacts, selectedContactId]);

  const contactArchives = useMemo(() => {
    if (!selectedContact) return [];
    return vaultEntries.filter(
      entry =>
        entry.contactFingerprint === selectedContact.empreinte ||
        (entry.contactName && entry.contactName.toLowerCase() === selectedContact.name.toLowerCase())
    );
  }, [selectedContact, vaultEntries]);

  const contactFiles = useMemo(
    () => contactArchives.filter(entry => Boolean(entry.fileName)),
    [contactArchives]
  );

  const handleSubmitAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    const rawInput = contactKey.trim();
    if (!rawInput) {
      setContactError('Collez une carte VERROU-CARTE ou un lien d’invitation.');
      return;
    }
    try {
      const normalizedCard = rawInput.startsWith('http://') || rawInput.startsWith('https://')
        ? extractCardFromScannedPayload(rawInput)
        : rawInput;
      await onAddContact(contactName, normalizedCard);
      setContactName('');
      setContactKey('');
      setContactError('');
      setContactSuccess('Contact vérifié et ajouté à votre répertoire.');
      setIsAddingContact(false);
      window.setTimeout(() => setContactSuccess(''), 3000);
    } catch (error) {
      setContactSuccess('');
      setContactError(error instanceof Error ? error.message : 'Carte contact invalide.');
    }
  };

  const handleCopyFingerprint = async (empreinte: string) => {
    try {
      await navigator.clipboard.writeText(empreinte);
      setCopiedFp(true);
      window.setTimeout(() => setCopiedFp(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const showAddForm = isAddingContact || activeContacts.length === 0;

  return (
    <div className="fl-contacts-layout">
      {/* Top Search & Action Bar matching the reference */}
      <div className="fl-contacts-toolbar">
        <div className="fl-contacts-search">
          <Search className="w-4 h-4" aria-hidden="true" />
          <input
            type="search"
            value={contactSearch}
            onChange={event => setContactSearch(event.target.value)}
            placeholder="Rechercher un contact…"
            aria-label="Rechercher un contact"
          />
        </div>

        <div className="fl-contacts-toolbar-actions">
          <button type="button" className="ws-inline-btn is-tall" onClick={onOpenMyQr}>
            <QrCode className="w-4 h-4" aria-hidden="true" />
            <span>Mon QR &amp; lien</span>
          </button>
          <button type="button" className="ws-inline-btn is-tall" onClick={onOpenScanQr}>
            <Camera className="w-4 h-4" aria-hidden="true" />
            <span>Scanner QR</span>
          </button>
          <button
            type="button"
            className="ws-action-dark-btn"
            onClick={() => {
              setContactError('');
              setIsAddingContact(prev => (activeContacts.length > 0 ? !prev : true));
            }}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{showAddForm && activeContacts.length > 0 ? 'Voir le profil' : 'Nouveau contact'}</span>
          </button>
        </div>
      </div>

      {contactSuccess && <p role="status" className="vault-notice">{contactSuccess}</p>}

      <div className="ws-tab-grid ws-tab-grid--contacts">
        {/* Left Card: Mes contacts (N) */}
        <section className="ws-tab-card fl-contacts-list-card" aria-label="Liste de mes contacts">
          <header className="fl-contacts-subhead">
            <Users className="w-4 h-4" aria-hidden="true" />
            <h3>Mes contacts ({activeContacts.length})</h3>
          </header>

          {activeContacts.length === 0 ? (
            <div className="ws-tab-empty">
              <Users className="w-8 h-8" aria-hidden="true" />
              <strong>Aucun contact enregistré</strong>
              <p>
                Partagez votre lien d’invitation, scannez un QR Code ou collez une carte VERROU ci-contre.
              </p>
            </div>
          ) : filteredContacts.length === 0 ? (
            <div className="ws-empty-inline">
              <Search className="w-5 h-5" aria-hidden="true" />
              <p>Aucun contact ne correspond à « {contactSearch} ».</p>
            </div>
          ) : (
            <ul className={`fl-contact-rows${compactLists ? ' is-compact' : ''}`} aria-label="Correspondants">
              {filteredContacts.map(contact => {
                const isSelected = !showAddForm && selectedContact?.id === contact.id;
                return (
                  <li key={contact.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectContact(contact.id)}
                      onKeyDown={event => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          handleSelectContact(contact.id);
                        }
                      }}
                      className={`fl-contact-row${isSelected ? ' is-selected' : ''}`}
                    >
                      <span className="fl-contact-avatar" aria-hidden="true">
                        {getInitials(contact.name)}
                      </span>
                      <div className="fl-contact-row-copy">
                        <strong>{contact.name}</strong>
                        <small>SAS {contact.sasCode} · {contact.empreinte.slice(0, 8)}…{contact.empreinte.slice(-4)}</small>
                      </div>
                      <button
                        type="button"
                        onClick={event => {
                          event.stopPropagation();
                          onDeleteContact(contact.id);
                        }}
                        className="ws-icon-danger-btn"
                        aria-label={`Supprimer ${contact.name}`}
                        title={`Supprimer ${contact.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right Card: Contact Profile Detail OR Add Contact Form */}
        <aside
          ref={detailCardRef}
          className="ws-tab-card fl-contact-detail-card"
          aria-label={showAddForm ? 'Ajouter un contact' : 'Détails du contact'}
        >
          {showAddForm ? (
            <>
              <header className="ws-tab-card-head">
                <span className="ws-tab-card-icon" aria-hidden="true">
                  <UserPlus className="w-4 h-4" />
                </span>
                <div className="ws-tab-card-title">
                  <h3>Nouveau contact</h3>
                  <p>QR Code, lien d’invitation ou carte VERROU</p>
                </div>
              </header>

              <div className="ws-tab-card-body">
                <div className="fl-contact-quickbar" role="group" aria-label="Échange rapide de contact">
                  <button type="button" className="ws-inline-btn is-tall" onClick={onOpenMyQr}>
                    <QrCode className="w-4 h-4" aria-hidden="true" />
                    <span>Mon QR &amp; lien</span>
                  </button>
                  <button type="button" className="ws-inline-btn is-tall" onClick={onOpenScanQr}>
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    <span>Scanner un QR</span>
                  </button>
                </div>

                <form onSubmit={handleSubmitAdd} className="ws-contact-form is-clean">
                  <div className="ws-field-panel">
                    <label htmlFor="new-contact-name" className="ws-model2-field-label">
                      <User className="w-4 h-4" aria-hidden="true" />
                      <span>Nom affiché (facultatif)</span>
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
                      <span>Carte VERROU ou lien d’invitation</span>
                    </label>
                    <div className="ws-model2-textarea-shell">
                      <span className="ws-model2-textarea-icon" aria-hidden="true">
                        <FileText className="w-4 h-4" />
                      </span>
                      <textarea
                        id="new-contact-card"
                        rows={4}
                        placeholder="Collez la carte VERROU-CARTE ou un lien #invite=…"
                        value={contactKey}
                        onChange={event => setContactKey(event.target.value)}
                        className="ws-model2-textarea mono"
                      />
                    </div>
                  </div>

                  {contactError && <p role="alert" className="auth-error">{contactError}</p>}

                  <button type="submit" className="ws-model2-submit-btn">
                    <Save className="w-4 h-4" aria-hidden="true" />
                    <span>Ajouter le contact</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              </div>
            </>
          ) : selectedContact ? (
            <>
              <div className="fl-detail-head">
                <div className="fl-detail-identity">
                  <span className="fl-detail-avatar" aria-hidden="true">
                    {getInitials(selectedContact.name)}
                  </span>
                  <div className="fl-detail-name-col">
                    <h3>{selectedContact.name}</h3>
                    <span className="fl-detail-verified">
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Identité vérifiée</span>
                    </span>
                  </div>
                </div>

                <div className="fl-detail-icon-actions">
                  <button
                    type="button"
                    className="fl-circle-icon-btn"
                    onClick={() => onQuickCompose(selectedContact.id, 'message')}
                    title="Chiffrer un message"
                    aria-label="Chiffrer un message pour ce contact"
                  >
                    <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="fl-circle-icon-btn"
                    onClick={() => void handleCopyFingerprint(selectedContact.empreinte)}
                    title="Copier l’empreinte"
                    aria-label="Copier l’empreinte du contact"
                  >
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="fl-circle-icon-btn is-danger"
                    onClick={() => onDeleteContact(selectedContact.id)}
                    title="Supprimer le contact"
                    aria-label={`Supprimer ${selectedContact.name}`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="fl-detail-tabs" role="tablist" aria-label="Détails du correspondant">
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'profil'}
                  className={`fl-detail-tab${detailTab === 'profil' ? ' is-active' : ''}`}
                  onClick={() => setDetailTab('profil')}
                >
                  Profil
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'fichiers'}
                  className={`fl-detail-tab${detailTab === 'fichiers' ? ' is-active' : ''}`}
                  onClick={() => setDetailTab('fichiers')}
                >
                  Fichiers ({contactFiles.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'activite'}
                  className={`fl-detail-tab${detailTab === 'activite' ? ' is-active' : ''}`}
                  onClick={() => setDetailTab('activite')}
                >
                  Activité ({contactArchives.length})
                </button>
              </div>

              <div className="fl-detail-panel">
                {detailTab === 'profil' && (
                  <dl className="fl-detail-kv-list">
                    <div className="fl-detail-kv-row">
                      <dt>Code SAS</dt>
                      <dd>
                        <span className="fl-sas-inline-chip">{selectedContact.sasCode}</span>
                      </dd>
                    </div>
                    <div className="fl-detail-kv-row">
                      <dt>Empreinte</dt>
                      <dd className="ws-mono-inline">
                        {selectedContact.empreinte.slice(0, 14)}…{selectedContact.empreinte.slice(-10)}
                        {copiedFp && <span className="fl-copied-tag"> Copié</span>}
                      </dd>
                    </div>
                    <div className="fl-detail-kv-row">
                      <dt>Statut</dt>
                      <dd>
                        <span className="fl-status-inline">Correspondant actif</span>
                      </dd>
                    </div>
                    <div className="fl-detail-kv-row">
                      <dt>Échanges archivés</dt>
                      <dd>{contactArchives.length} archive(s)</dd>
                    </div>
                  </dl>
                )}

                {detailTab === 'fichiers' && (
                  contactFiles.length === 0 ? (
                    <div className="ws-empty-inline">
                      <FileText className="w-4 h-4" aria-hidden="true" />
                      <p>Aucun fichier archivé avec {selectedContact.name}.</p>
                    </div>
                  ) : (
                    <ul className="fl-detail-archive-list">
                      {contactFiles.map(entry => (
                        <li key={entry.id} className="fl-detail-archive-item">
                          <div className="fl-detail-archive-meta">
                            <strong>{entry.fileName}</strong>
                            <small>
                              {entry.direction === 'sent' ? 'Envoyé' : 'Reçu'}
                              {entry.sizeBytes ? ` · ${formatFileSize(entry.sizeBytes)}` : ''}
                              {` · ${formatArchiveDate(entry.createdAt)}`}
                            </small>
                          </div>
                          <button
                            type="button"
                            className="ws-inline-btn"
                            onClick={() => onOpenVaultEntry(entry)}
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Ouvrir</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )
                )}

                {detailTab === 'activite' && (
                  contactArchives.length === 0 ? (
                    <div className="ws-empty-inline">
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      <p>Aucun échange archivé avec {selectedContact.name}.</p>
                    </div>
                  ) : (
                    <ul className="fl-detail-archive-list">
                      {contactArchives.map(entry => (
                        <li key={entry.id} className="fl-detail-archive-item">
                          <div className="fl-detail-archive-meta">
                            <strong>{entry.fileName || 'Message chiffré'}</strong>
                            <small>
                              {entry.direction === 'sent' ? 'Envoyé' : 'Reçu'} · {formatArchiveDate(entry.createdAt)}
                            </small>
                          </div>
                          <button
                            type="button"
                            className="ws-inline-btn"
                            onClick={() => onOpenVaultEntry(entry)}
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Ouvrir</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )
                )}
              </div>

              <div className="fl-detail-quick-actions">
                <span className="fl-detail-actions-label">Actions rapides</span>
                <div className="fl-detail-actions-row">
                  <button
                    type="button"
                    className="fl-quick-primary-btn"
                    onClick={() => onQuickCompose(selectedContact.id, 'message')}
                  >
                    <MessageSquare className="w-4 h-4" aria-hidden="true" />
                    <span>Envoyer un message</span>
                  </button>
                  <button
                    type="button"
                    className="fl-quick-outline-btn"
                    onClick={() => onQuickCompose(selectedContact.id, 'file')}
                  >
                    <FileText className="w-4 h-4" aria-hidden="true" />
                    <span>Partager un fichier</span>
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
