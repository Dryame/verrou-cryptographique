import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  FileText,
  Fingerprint,
  KeyRound,
  Lock,
  MessageSquare,
  Plus,
  QrCode,
  Save,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Upload,
  User,
  Users
} from 'lucide-react';
import type { VaultEntry } from '../crypto/vaultStore';
import type { Contact } from '../types/workspace';
import { extractCardFromScannedPayload } from '../utils/magicLinks';
import { sanitizeUiErrorMessage } from '../utils/uiMessages';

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

function bytesToHex(bytes?: Uint8Array): string {
  if (!bytes || bytes.length === 0) return '';
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function formatShortHex(hex: string, head = 12, tail = 8): string {
  if (!hex) return '—';
  if (hex.length <= head + tail + 3) return hex;
  return `${hex.slice(0, head)}…${hex.slice(-tail)}`;
}

function formatVerifiedDate(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function ContactsPanel({
  contacts,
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
  onQuickCompose
}: ContactsPanelProps) {
  const [contactSearch, setContactSearch] = useState('');
  const [selectedContactId, setSelectedContactId] = useState<string>('');
  const [isAddingContact, setIsAddingContact] = useState(false);

  const [contactName, setContactName] = useState('');
  const [contactKey, setContactKey] = useState('');
  const [contactError, setContactError] = useState('');
  const [contactSuccess, setContactSuccess] = useState('');
  const [copiedField, setCopiedField] = useState<string>('');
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

  const handleCopyField = async (field: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(prev => (prev === field ? '' : prev)), 2000);
    } catch {
      // ignore clipboard restrictions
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
      contact.empreinte.toLowerCase().includes(query)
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

  const selectedEncKeyHex = useMemo(
    () => bytesToHex(selectedContact?.clePubChiffrement),
    [selectedContact]
  );
  const selectedSigKeyHex = useMemo(
    () => bytesToHex(selectedContact?.clePubSignature),
    [selectedContact]
  );

  const handleSubmitAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    const rawInput = contactKey.trim();
    if (!rawInput) {
      setContactError('Collez un lien ou un code d’invitation.');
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
      setContactSuccess('Contact ajouté à votre répertoire.');
      setIsAddingContact(false);
      window.setTimeout(() => setContactSuccess(''), 3000);
    } catch (error) {
      setContactSuccess('');
      setContactError(sanitizeUiErrorMessage(error, 'Carte de contact invalide.'));
    }
  };

  const showAddForm = isAddingContact || activeContacts.length === 0;
  const isMobileDetailActive = mobileDetailOpen || showAddForm;
  const verifiedDateLabel = formatVerifiedDate(selectedContact?.verifiedAt);

  return (
    <div className={`fl-contacts-layout${isMobileDetailActive ? ' is-mobile-detail' : ''}`}>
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
          <span>{showAddForm && activeContacts.length > 0 ? 'Voir le contact' : 'Ajouter un contact'}</span>
        </button>
      </div>

      {contactsError && <p role="alert" className="auth-error">{contactsError}</p>}
      {contactSuccess && <p role="status" className="vault-notice">{contactSuccess}</p>}

      <div className="ws-tab-grid ws-tab-grid--contacts">
        <section ref={listCardRef} className="ws-tab-card fl-contacts-list-card fl-chat-translucent-card" aria-label="Liste de mes contacts">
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
              <p>Scannez un QR Code ou collez un lien d’invitation.</p>
            </div>
          ) : filteredContacts.length === 0 ? (
            <div className="ws-empty-inline">
              <Search className="w-5 h-5" aria-hidden="true" />
              <p>Aucun contact ne correspond à « {contactSearch} ».</p>
            </div>
          ) : (
            <ul className={`fl-contact-rows fl-wa-contact-list${compactLists ? ' is-compact' : ''}`} aria-label="Correspondants">
              {filteredContacts.map(contact => {
                const isSelected = !showAddForm && selectedContact?.id === contact.id;
                return (
                  <li key={contact.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectContact(contact.id)}
                      className={`fl-wa-contact-row${isSelected ? ' is-selected' : ''}`}
                    >
                      <span className="fl-wa-avatar" aria-hidden="true">
                        <span>{getInitials(contact.name)}</span>
                      </span>
                      <span className="fl-wa-body">
                        <span className="fl-wa-top-line">
                          <span className="fl-contact-list-name-wrap">
                            <strong className="fl-wa-name">{contact.name}</strong>
                            {contact.verifiedOutOfBand ? (
                              <ShieldCheck className="w-3.5 h-3.5 fl-inline-verified-icon" aria-label="Contact confirmé" />
                            ) : (
                              <ShieldAlert className="w-3.5 h-3.5 fl-inline-pending-icon" aria-label="À confirmer" />
                            )}
                          </span>
                        </span>
                        <span className={`fl-wa-preview${!contact.verifiedOutOfBand ? ' is-pending' : ''}`}>
                          {contact.verifiedOutOfBand ? 'Contact confirmé' : 'À confirmer'}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside
          ref={detailCardRef}
          className="ws-tab-card fl-contact-detail-card fl-chat-translucent-card"
          aria-label={showAddForm ? 'Ajouter un contact' : 'Fiche de sécurité du contact'}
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
                  <p>Lien ou code d’invitation</p>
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
                      <span>Lien ou code d’invitation</span>
                    </label>
                    <div className="ws-model2-textarea-shell">
                      <span className="ws-model2-textarea-icon" aria-hidden="true">
                        <FileText className="w-4 h-4" />
                      </span>
                      <textarea
                        id="new-contact-card"
                        rows={4}
                        placeholder="Collez ici le lien ou le code reçu…"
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
                <span className="fl-wa-avatar is-lg" aria-hidden="true">
                  <span>{getInitials(selectedContact.name)}</span>
                </span>
                <div className="fl-detail-identity-clean">
                  <div className="fl-detail-title-line">
                    <h3>{selectedContact.name}</h3>
                    {selectedContact.verifiedOutOfBand ? (
                      <span className="fl-contact-status-chip is-verified">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Confirmé</span>
                      </span>
                    ) : (
                      <span className="fl-contact-status-chip is-pending">
                        <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>À confirmer</span>
                      </span>
                    )}
                  </div>
                  <p className="fl-detail-subline">
                    {selectedContact.verifiedOutOfBand
                      ? verifiedDateLabel
                        ? `Confirmé le ${verifiedDateLabel}`
                        : 'Identité confirmée'
                      : 'En attente de confirmation'}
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
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{selectedContact.verifiedOutOfBand ? 'Retirer' : 'Confirmer'}</span>
                  </button>
                )}
              </div>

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

              <div className="fl-contact-sec-section">
                <div className="fl-contact-sec-section-head">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clés &amp; empreinte</span>
                </div>

                <dl className="fl-contact-kv-compact">
                  <div className="fl-contact-kv-row">
                    <dt>
                      <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Empreinte</span>
                    </dt>
                    <dd>
                      <code>{formatShortHex(selectedContact.empreinte, 10, 8)}</code>
                      <button
                        type="button"
                        className="fl-kv-copy-btn"
                        onClick={() => void handleCopyField('fp', selectedContact.empreinte)}
                        title="Copier l’empreinte complète"
                        aria-label="Copier l’empreinte"
                      >
                        {copiedField === 'fp' ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                      </button>
                    </dd>
                  </div>

                  <div className="fl-contact-kv-row">
                    <dt>
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Chiffrement</span>
                    </dt>
                    <dd>
                      <code>{formatShortHex(selectedEncKeyHex, 10, 8)}</code>
                      <button
                        type="button"
                        className="fl-kv-copy-btn"
                        onClick={() => void handleCopyField('enc', selectedEncKeyHex)}
                        title="Copier la clé de chiffrement"
                        aria-label="Copier la clé de chiffrement"
                        disabled={!selectedEncKeyHex}
                      >
                        {copiedField === 'enc' ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                      </button>
                    </dd>
                  </div>

                  <div className="fl-contact-kv-row">
                    <dt>
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Signature</span>
                    </dt>
                    <dd>
                      <code>{formatShortHex(selectedSigKeyHex, 10, 8)}</code>
                      <button
                        type="button"
                        className="fl-kv-copy-btn"
                        onClick={() => void handleCopyField('sig', selectedSigKeyHex)}
                        title="Copier la clé de signature"
                        aria-label="Copier la clé de signature"
                        disabled={!selectedSigKeyHex}
                      >
                        {copiedField === 'sig' ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                      </button>
                    </dd>
                  </div>
                </dl>
              </div>
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
