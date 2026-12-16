import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Eye,
  FileText,
  FolderOpen,
  KeyRound,
  Lock,
  MessageSquare,
  Plus,
  QrCode,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Upload,
  User,
  Users
} from 'lucide-react';
import type { VaultEntry } from '../crypto/vaultStore';
import type { Contact } from '../types/workspace';
import { formatFileSize } from '../utils/filePreview';
import { extractCardFromScannedPayload } from '../utils/magicLinks';
import { sanitizeUiErrorMessage } from '../utils/uiMessages';

type ContactDetailTab = 'profil' | 'fichiers' | 'activite' | 'securite';

interface ContactsPanelProps {
  contacts: Contact[];
  vaultEntries: VaultEntry[];
  blockedFingerprints: string[];
  compactLists: boolean;
  contactsError?: string;
  inviteUrl?: string;
  copied?: boolean;
  onCopyInvite?: (text: string) => void;
  onAddContact: (name: string, cardText: string) => Promise<void>;
  onToggleContactVerified?: (contactId: string, verified: boolean) => Promise<void>;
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
  contactsError,
  inviteUrl = '',
  copied = false,
  onCopyInvite,
  onAddContact,
  onToggleContactVerified,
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
  const [copiedId, setCopiedId] = useState(false);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const listCardRef = useRef<HTMLElement | null>(null);
  const detailCardRef = useRef<HTMLElement | null>(null);

  const handleSelectContact = (contactId: string) => {
    setSelectedContactId(contactId);
    setIsAddingContact(false);
    setMobileDetailOpen(true);
    if (typeof window !== 'undefined' && window.innerWidth <= 1120) {
      window.requestAnimationFrame(() => {
        detailCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const handleBackToList = () => {
    setMobileDetailOpen(false);
    setIsAddingContact(false);
    if (typeof window !== 'undefined' && window.innerWidth <= 1120) {
      window.requestAnimationFrame(() => {
        listCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      setContactError('Collez une carte de contact ou un lien d’invitation.');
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
      setContactError(sanitizeUiErrorMessage(error, 'Carte de contact invalide.'));
    }
  };

  const handleCopyIdentifier = async (empreinte: string) => {
    try {
      await navigator.clipboard.writeText(empreinte);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const showAddForm = isAddingContact || activeContacts.length === 0;
  const isMobileDetailActive = mobileDetailOpen || showAddForm;

  return (
    <div className={`fl-contacts-layout${isMobileDetailActive ? ' is-mobile-detail' : ''}`}>
      {/* Barre compacte d'invitation et d'ajout */}
      <div className="fl-contacts-topbar">
        <div className="fl-contacts-invite-inline">
          <span className="fl-contacts-invite-label">
            <Share2 className="w-4 h-4" aria-hidden="true" />
            <span>Inviter</span>
          </span>
          <div className="fl-contacts-invite-btns">
            {inviteUrl && onCopyInvite && (
              <button
                type="button"
                className="ws-inline-btn"
                onClick={() => onCopyInvite(inviteUrl)}
              >
                {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{copied ? 'Copié' : 'Copier lien'}</span>
              </button>
            )}
            <button type="button" className="ws-inline-btn" onClick={onOpenMyQr}>
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mon QR</span>
            </button>
            <button type="button" className="ws-inline-btn" onClick={onOpenScanQr}>
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Scanner</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          className="fl-contacts-add-btn"
          onClick={() => {
            setContactError('');
            if (activeContacts.length > 0) {
              const nextAdd = !isAddingContact;
              setIsAddingContact(nextAdd);
              setMobileDetailOpen(nextAdd);
            } else {
              setIsAddingContact(true);
              setMobileDetailOpen(true);
            }
          }}
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{showAddForm && activeContacts.length > 0 ? 'Voir le profil' : 'Ajouter un contact'}</span>
        </button>
      </div>

      {contactsError && <p role="alert" className="auth-error">{contactsError}</p>}
      {contactSuccess && <p role="status" className="vault-notice">{contactSuccess}</p>}

      <div className="ws-tab-grid ws-tab-grid--contacts">
        {/* Colonne gauche : Mes contacts + recherche intégrée */}
        <section ref={listCardRef} className="ws-tab-card fl-contacts-list-card" aria-label="Liste de mes contacts">
          <header className="fl-contacts-subhead">
            <div className="fl-contacts-subhead-left">
              <Users className="w-4 h-4 fl-contacts-subhead-glyph" aria-hidden="true" />
              <h3>Mes contacts ({activeContacts.length})</h3>
            </div>
          </header>

          {activeContacts.length > 0 && (
            <div className="fl-contacts-search fl-contacts-search-in-card">
              <Search className="w-4 h-4" aria-hidden="true" />
              <input
                type="search"
                value={contactSearch}
                onChange={event => setContactSearch(event.target.value)}
                placeholder="Rechercher un contact…"
                aria-label="Rechercher un contact"
              />
            </div>
          )}

          {activeContacts.length === 0 ? (
            <div className="ws-tab-empty">
              <Users className="w-8 h-8" aria-hidden="true" />
              <strong>Aucun contact</strong>
              <p>Scannez un QR Code ou collez une carte ci-contre.</p>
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
                    <button
                      type="button"
                      onClick={() => handleSelectContact(contact.id)}
                      className={`fl-contact-row${isSelected ? ' is-selected' : ''}`}
                    >
                      <span className="fl-contact-avatar" aria-hidden="true">
                        <span>{getInitials(contact.name)}</span>
                      </span>
                      <span className="fl-contact-row-main">
                        <strong className="fl-contact-row-name">{contact.name}</strong>
                        <span className={`fl-contact-status-pill ${contact.verifiedOutOfBand ? 'is-ok' : 'is-pending'}`}>
                          {contact.verifiedOutOfBand ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>Vérifié</span>
                            </>
                          ) : (
                            <span>À confirmer</span>
                          )}
                        </span>
                      </span>
                      <span className="fl-contact-row-sas">{contact.sasCode}</span>
                      <span className="fl-contact-row-arrow" aria-hidden="true">
                        <ChevronRight className="w-4 h-4" />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Colonne droite : Détail fidèle en vert */}
        <aside
          ref={detailCardRef}
          className="ws-tab-card fl-contact-detail-card"
          aria-label={showAddForm ? 'Ajouter un contact' : 'Détails du contact'}
        >
          {activeContacts.length > 0 && (
            <button
              type="button"
              className="fl-contact-back-btn"
              onClick={handleBackToList}
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Retour aux contacts</span>
            </button>
          )}

          {showAddForm ? (
            <>
              <header className="ws-tab-card-head">
                <div className="ws-tab-card-title">
                  <h3>Nouveau contact</h3>
                  <p>Carte ou lien d’invitation</p>
                </div>
              </header>

              <div className="ws-tab-card-body">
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
                      <span>Carte ou lien d’invitation</span>
                    </label>
                    <div className="ws-model2-textarea-shell">
                      <span className="ws-model2-textarea-icon" aria-hidden="true">
                        <FileText className="w-4 h-4" />
                      </span>
                      <textarea
                        id="new-contact-card"
                        rows={4}
                        placeholder="Collez ici la carte ou le lien d’invitation reçu…"
                        value={contactKey}
                        onChange={event => setContactKey(event.target.value)}
                        className="ws-model2-textarea mono"
                      />
                    </div>
                  </div>

                  {contactError && <p role="alert" className="auth-error">{contactError}</p>}

                  <button type="submit" className="fl-contacts-submit-btn">
                    <Save className="w-4 h-4" aria-hidden="true" />
                    <span>Ajouter le contact</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              </div>
            </>
          ) : selectedContact ? (
            <>
              <div className="fl-detail-head-clean">
                <span className="fl-detail-avatar-clean" aria-hidden="true">
                  <span>{getInitials(selectedContact.name)}</span>
                </span>
                <div className="fl-detail-identity-clean">
                  <div className="fl-detail-title-line">
                    <h3>{selectedContact.name}</h3>
                    <span className={`fl-contact-status-pill ${selectedContact.verifiedOutOfBand ? 'is-ok' : 'is-pending'}`}>
                      {selectedContact.verifiedOutOfBand ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Contact vérifié</span>
                        </>
                      ) : (
                        <span>À confirmer</span>
                      )}
                    </span>
                  </div>
                  <p className="fl-detail-subline">
                    Correspondant sécurisé · {contactArchives.length} échange{contactArchives.length > 1 ? 's' : ''}
                  </p>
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
                  <User className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Profil</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'fichiers'}
                  className={`fl-detail-tab${detailTab === 'fichiers' ? ' is-active' : ''}`}
                  onClick={() => setDetailTab('fichiers')}
                >
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Fichiers ({contactFiles.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'activite'}
                  className={`fl-detail-tab${detailTab === 'activite' ? ' is-active' : ''}`}
                  onClick={() => setDetailTab('activite')}
                >
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Activité ({contactArchives.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={detailTab === 'securite'}
                  className={`fl-detail-tab${detailTab === 'securite' ? ' is-active' : ''}`}
                  onClick={() => setDetailTab('securite')}
                >
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sécurité</span>
                </button>
              </div>

              <div className="fl-detail-panel">
                {detailTab === 'profil' && (
                  <dl className="fl-detail-kv-clean">
                    <div className="fl-detail-kv-row">
                      <dt>
                        <ShieldCheck className="w-4 h-4 fl-kv-glyph" aria-hidden="true" />
                        <span>Code SAS</span>
                      </dt>
                      <dd>
                        <span className="fl-kv-pill is-mono">{selectedContact.sasCode}</span>
                      </dd>
                    </div>
                    <div className="fl-detail-kv-row">
                      <dt>
                        <KeyRound className="w-4 h-4 fl-kv-glyph" aria-hidden="true" />
                        <span>Empreinte cryptographique</span>
                      </dt>
                      <dd className="fl-kv-copy-wrap">
                        <span className="fl-kv-pill is-mono">
                          {`${selectedContact.empreinte.slice(0, 9)}…${selectedContact.empreinte.slice(-6)}`}
                        </span>
                        <button
                          type="button"
                          className="fl-kv-copy-btn"
                          onClick={() => void handleCopyIdentifier(selectedContact.empreinte)}
                          title="Copier l’empreinte"
                          aria-label="Copier l’empreinte cryptographique"
                        >
                          {copiedId ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                        </button>
                      </dd>
                    </div>
                    <div className="fl-detail-kv-row">
                      <dt>
                        <Archive className="w-4 h-4 fl-kv-glyph" aria-hidden="true" />
                        <span>Échanges archivés</span>
                      </dt>
                      <dd>
                        <span className="fl-kv-pill">{contactArchives.length} archive(s)</span>
                      </dd>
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
                            <strong>{entry.fileName || 'Message protégé'}</strong>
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

                {detailTab === 'securite' && (
                  <div className="fl-sec-verify-box">
                    <div className="fl-sec-verify-copy">
                      <strong>Vérification hors bande (Code SAS)</strong>
                      <p>
                        Comparez le code <code>{selectedContact.sasCode}</code> avec {selectedContact.name} avant tout envoi sensible.
                      </p>
                    </div>
                    {onToggleContactVerified && (
                      <button
                        type="button"
                        className={selectedContact.verifiedOutOfBand ? 'ws-inline-btn' : 'fl-contacts-add-btn'}
                        onClick={() =>
                          void onToggleContactVerified(
                            selectedContact.id,
                            !selectedContact.verifiedOutOfBand
                          )
                        }
                      >
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {selectedContact.verifiedOutOfBand ? 'Retirer la confirmation' : 'Confirmer le contact'}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="fl-detail-quick-actions">
                <span className="fl-detail-actions-label">
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Actions rapides</span>
                </span>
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
                    <Upload className="w-4 h-4" aria-hidden="true" />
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
