import React, { useMemo, useState } from 'react';
import {
  Archive,
  ChevronRight,
  Copy,
  Eye,
  FileCode,
  FileText,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Unlock,
  User
} from 'lucide-react';
import type { VaultCategory, VaultEntry } from '../crypto/vaultStore';
import type { WorkspaceTabId } from '../data/workspaceNavigation';
import { formatFileSize } from '../utils/filePreview';

type VaultFilterType = 'all' | VaultCategory;

const CATEGORY_META: Record<VaultCategory, { label: string; plural: string }> = {
  document: { label: 'Document', plural: 'Documents PDF & Bureautique' },
  image: { label: 'Image', plural: 'Images & Captures' },
  text: { label: 'Texte & Données', plural: 'Textes, CSV & JSON' },
  message: { label: 'Message', plural: 'Messages texte chiffrés' }
};

const CATEGORY_ORDER: readonly VaultCategory[] = ['document', 'image', 'text', 'message'];

function renderCategoryIcon(category: VaultCategory) {
  switch (category) {
    case 'document':
      return <FileText className="w-4 h-4" aria-hidden="true" />;
    case 'image':
      return <ImageIcon className="w-4 h-4" aria-hidden="true" />;
    case 'text':
      return <FileCode className="w-4 h-4" aria-hidden="true" />;
    case 'message':
      return <MessageSquare className="w-4 h-4" aria-hidden="true" />;
  }
}

function formatEntryDate(iso?: string): string {
  if (!iso) return 'Archive locale';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Archive locale';
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function VaultEmptyIllustration() {
  return (
    <svg className="ws-model2-illustration" viewBox="0 0 180 150" fill="none" aria-hidden="true">
      <ellipse cx="88" cy="134" rx="54" ry="8" fill="#e5f2ea" />
      <path d="M36 96C26 84 22 68 32 54C42 66 44 82 36 96Z" fill="#d9efe2" />
      <path d="M138 98C150 86 156 70 144 56C134 68 132 84 138 98Z" fill="#e6f5ec" />
      <rect x="44" y="34" width="84" height="82" rx="14" fill="#0b6a35" />
      <rect x="52" y="42" width="68" height="66" rx="10" fill="#ffffff" />
      <path d="M76 68V61C76 55.5 80.5 51 86 51C91.5 51 96 55.5 96 61V68" stroke="#0b6a35" strokeWidth="4" strokeLinecap="round" />
      <rect x="70" y="67" width="32" height="24" rx="6" fill="#23b361" />
      <circle cx="86" cy="77" r="3" fill="#ffffff" />
      <path d="M86 79V84" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="122" cy="104" r="19" fill="#0a6a35" stroke="#ffffff" strokeWidth="3.5" />
      <path d="M115 104L120 109L130 99" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M128 34L136 24M136 43L147 36M138 54L148 52" stroke="#f2b705" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

interface VaultPanelProps {
  entries: VaultEntry[];
  notice: string;
  autoArchiveOnDecrypt: boolean;
  autoArchiveOnEncrypt: boolean;
  compactLists: boolean;
  initialContactFilter?: string;
  onClearInitialContactFilter?: () => void;
  onOpenEntry: (entry: VaultEntry) => void;
  onCopyCiphertext: (ciphertext: string) => void;
  onDeleteEntry: (id: string) => Promise<void>;
  onNavigateTab: (tab: WorkspaceTabId) => void;
}

export function VaultPanel({
  entries,
  notice,
  autoArchiveOnDecrypt,
  autoArchiveOnEncrypt,
  compactLists,
  initialContactFilter = '',
  onClearInitialContactFilter,
  onOpenEntry,
  onCopyCiphertext,
  onDeleteEntry,
  onNavigateTab
}: VaultPanelProps) {
  const [selectedCategory, setSelectedCategory] = useState<VaultFilterType>('all');
  const [selectedContact, setSelectedContact] = useState<string>(initialContactFilter);
  const [prevInitialContact, setPrevInitialContact] = useState<string>(initialContactFilter);
  const [searchQuery, setSearchQuery] = useState('');

  if (initialContactFilter !== prevInitialContact) {
    setPrevInitialContact(initialContactFilter);
    if (initialContactFilter) {
      setSelectedContact(initialContactFilter);
    }
  }

  const normalizedEntries = useMemo(
    () =>
      entries.map(entry => ({
        ...entry,
        resolvedCategory: (entry.category ?? (entry.fileName ? 'document' : 'message')) as VaultCategory,
        resolvedContact: entry.contactName?.trim() || 'Contact non précisé'
      })),
    [entries]
  );

  const distinctContacts = useMemo(() => {
    const names = new Set<string>();
    normalizedEntries.forEach(item => names.add(item.resolvedContact));
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [normalizedEntries]);

  const countsByCategory = useMemo(() => {
    const counts: Record<VaultFilterType, number> = {
      all: normalizedEntries.length,
      document: 0,
      image: 0,
      text: 0,
      message: 0
    };
    normalizedEntries.forEach(item => {
      counts[item.resolvedCategory] += 1;
    });
    return counts;
  }, [normalizedEntries]);

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return normalizedEntries.filter(item => {
      if (selectedCategory !== 'all' && item.resolvedCategory !== selectedCategory) {
        return false;
      }
      if (selectedContact && item.resolvedContact !== selectedContact) {
        return false;
      }
      if (!query) return true;
      const haystack = `${item.fileName ?? ''} ${item.resolvedContact} ${item.summary ?? ''}`.toLowerCase();
      return haystack.includes(query);
    });
  }, [normalizedEntries, selectedCategory, selectedContact, searchQuery]);

  const groupedSections = useMemo(() => {
    return CATEGORY_ORDER.map(category => ({
      category,
      label: CATEGORY_META[category].plural,
      items: filteredEntries.filter(item => item.resolvedCategory === category)
    })).filter(group => group.items.length > 0);
  }, [filteredEntries]);

  return (
    <div className="ws-model2-grid">
      <section className="ws-model2-card has-bottom-wave" aria-label="Archives du coffre">
        <div className="ws-model2-toolbar">
          <span className="ws-model2-count-pill">
            <Archive className="w-4 h-4" aria-hidden="true" />
            <span>Mes archives ({entries.length})</span>
          </span>

          <div className="ws-model2-search">
            <Search className="w-4 h-4" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={event => setSearchQuery(event.target.value)}
              placeholder="Rechercher"
              aria-label="Rechercher dans le coffre"
            />
          </div>
        </div>

        {notice && <p className="vault-notice" role="status">{notice}</p>}

        {entries.length === 0 ? (
          <div className="ws-model2-empty">
            <VaultEmptyIllustration />
            <h3>Aucune archive enregistrée</h3>
            <p>
              {autoArchiveOnDecrypt
                ? 'Chaque message ou document déchiffré sera automatiquement classé ici par type et par contact.'
                : 'Activez l’archivage automatique dans Paramètres ou archivez un contenu après déchiffrement.'}
            </p>
            <button
              type="button"
              className="ws-model2-empty-cta"
              onClick={() => onNavigateTab('dechiffrer')}
            >
              <Unlock className="w-4 h-4" aria-hidden="true" />
              <span>Déchiffrer un échange</span>
            </button>
          </div>
        ) : (
          <>
            {distinctContacts.length > 0 && (
              <div className="ws-vault-controls">
                <div className="ws-vault-filters-row">
                  <div className="ws-vault-contact-select-wrap">
                    <User className="w-4 h-4" aria-hidden="true" />
                    <select
                      value={selectedContact}
                      onChange={event => {
                        setSelectedContact(event.target.value);
                        if (!event.target.value && onClearInitialContactFilter) {
                          onClearInitialContactFilter();
                        }
                      }}
                      aria-label="Filtrer par contact associé"
                    >
                      <option value="">Tous les contacts</option>
                      {distinctContacts.map(name => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {groupedSections.length === 0 ? (
              <div className="ws-empty-inline">
                <Search className="w-5 h-5" aria-hidden="true" />
                <p>Aucune archive ne correspond aux filtres sélectionnés.</p>
              </div>
            ) : (
              <div className={`ws-vault-groups${compactLists ? ' is-compact' : ''}`}>
                {groupedSections.map(group => (
                  <section key={group.category} className="ws-vault-group">
                    <header className="ws-vault-group-head">
                      <span className="ws-vault-group-title">
                        {renderCategoryIcon(group.category)}
                        <strong>{group.label}</strong>
                      </span>
                      <span className="ws-vault-group-count">{group.items.length}</span>
                    </header>

                    <ul className="vault-entry-list">
                      {group.items.map((entry, idx) => {
                        const title =
                          entry.fileName ||
                          (entry.resolvedCategory === 'message'
                            ? `Message chiffré ${idx + 1}`
                            : `Archive chiffrée ${idx + 1}`);
                        const directionLabel = entry.direction === 'sent' ? 'Envoyé' : 'Reçu';

                        return (
                          <li key={entry.id} className="vault-entry">
                            <span className="vault-entry-index" aria-hidden="true">
                              {renderCategoryIcon(entry.resolvedCategory)}
                            </span>

                            <div className="vault-entry-body">
                              <strong>{title}</strong>
                              <small>
                                Avec : {entry.resolvedContact}
                                {' · '}
                                {CATEGORY_META[entry.resolvedCategory].label}
                                {entry.sizeBytes ? ` · ${formatFileSize(entry.sizeBytes)}` : ''}
                                {' · '}
                                {directionLabel} ({formatEntryDate(entry.createdAt)})
                              </small>
                            </div>

                            <div className="vault-entry-actions">
                              <button
                                type="button"
                                className="ws-inline-btn"
                                onClick={() => onOpenEntry(entry)}
                                aria-label={`Ouvrir ${title} dans Déchiffrer`}
                              >
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Ouvrir</span>
                              </button>
                              <button
                                type="button"
                                className="ws-inline-btn"
                                onClick={() => onCopyCiphertext(entry.ciphertext)}
                                aria-label={`Copier le cryptogramme de ${title}`}
                              >
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copier</span>
                              </button>
                              <button
                                type="button"
                                className="ws-icon-danger-btn"
                                onClick={() => void onDeleteEntry(entry.id)}
                                aria-label={`Supprimer ${title}`}
                                title="Supprimer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </>
        )}

        <svg className="ws-model2-card-wave" viewBox="0 0 420 56" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 56V26C98 14 218 44 332 22C368 15 398 12 420 16V56H0Z" fill="#edf7f1" />
          <path d="M0 56V36C116 24 234 52 420 28V56H0Z" fill="#dff1e7" />
        </svg>
      </section>

      <aside className="ws-model2-card is-form-card" aria-label="Gestion et synthèse du coffre">
        <div className="ws-model2-dots" aria-hidden="true" />

        <header className="ws-model2-form-head">
          <span className="ws-model2-form-badge" aria-hidden="true">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div>
            <h3>Coffre chiffré</h3>
            <p>Classement local par catégorie et archivage.</p>
          </div>
        </header>

        <div className="ws-model2-accent-rule" aria-hidden="true">
          <span className="is-green" />
          <span className="is-gold" />
        </div>

        <div className="ws-vault-side-list" role="tablist" aria-label="Filtrer par catégorie">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`ws-vault-side-row${selectedCategory === 'all' ? ' is-selected' : ''}`}
          >
            <span className="ws-setting-row-icon" aria-hidden="true">
              <Archive className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="ws-vault-side-copy">
              <strong>Toutes les catégories</strong>
              <small>Afficher toutes les archives</small>
            </span>
            <span className="ws-vault-side-num">{countsByCategory.all}</span>
          </button>

          {CATEGORY_ORDER.map(category => (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={selectedCategory === category}
              onClick={() => setSelectedCategory(prev => (prev === category ? 'all' : category))}
              className={`ws-vault-side-row${selectedCategory === category ? ' is-selected' : ''}`}
            >
              <span className="ws-setting-row-icon" aria-hidden="true">
                {renderCategoryIcon(category)}
              </span>
              <span className="ws-vault-side-copy">
                <strong>{CATEGORY_META[category].label}</strong>
                <small>{CATEGORY_META[category].plural}</small>
              </span>
              <span className="ws-vault-side-num">{countsByCategory[category]}</span>
            </button>
          ))}
        </div>

        <div className="ws-vault-side-status">
          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          <span>
            Déchiffrement auto : <strong>{autoArchiveOnDecrypt ? 'Activé' : 'Désactivé'}</strong>
            {' · '}
            Chiffrement auto : <strong>{autoArchiveOnEncrypt ? 'Activé' : 'Désactivé'}</strong>
          </span>
        </div>

        <div className="ws-vault-side-actions">
          <button
            type="button"
            className="ws-model2-submit-btn"
            onClick={() => onNavigateTab('parametres')}
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
            <span>Configurer l’archivage</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            className="ws-model2-secondary-btn"
            onClick={() => onNavigateTab('chiffrer')}
          >
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>Chiffrer un fichier</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
