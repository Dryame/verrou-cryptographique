import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Copy,
  Eye,
  FileCode,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  MoreVertical,
  Search,
  Trash2,
  Unlock,
  User
} from 'lucide-react';
import type { VaultCategory, VaultEntry } from '../crypto/vaultStore';
import type { WorkspaceTabId } from '../data/workspaceNavigation';
import { formatFileSize } from '../utils/filePreview';

type VaultFilterType = 'all' | VaultCategory;

const CATEGORY_META: Record<VaultCategory, { label: string }> = {
  document: { label: 'Documents' },
  image: { label: 'Images' },
  message: { label: 'Messages' },
  text: { label: 'Autres' }
};

const CATEGORY_ORDER: readonly VaultCategory[] = ['document', 'image', 'message', 'text'];

function renderCategoryIcon(category: VaultCategory) {
  switch (category) {
    case 'document':
      return <FileText className="w-4 h-4" aria-hidden="true" />;
    case 'image':
      return <ImageIcon className="w-4 h-4" aria-hidden="true" />;
    case 'message':
      return <MessageSquare className="w-4 h-4" aria-hidden="true" />;
    case 'text':
      return <FileCode className="w-4 h-4" aria-hidden="true" />;
  }
}

function getThumbBadge(entry: VaultEntry & { resolvedCategory: VaultCategory }): {
  variant: 'pdf' | 'word' | 'sheet' | 'image' | 'message' | 'doc';
  badgeText: string;
} {
  const lower = (entry.fileName || '').toLowerCase();
  if (lower.endsWith('.pdf')) return { variant: 'pdf', badgeText: 'PDF' };
  if (lower.endsWith('.doc') || lower.endsWith('.docx')) return { variant: 'word', badgeText: 'W' };
  if (lower.endsWith('.csv') || lower.endsWith('.xls') || lower.endsWith('.xlsx')) {
    return { variant: 'sheet', badgeText: 'X' };
  }
  if (entry.resolvedCategory === 'image') return { variant: 'image', badgeText: 'IMG' };
  if (entry.resolvedCategory === 'message') return { variant: 'message', badgeText: 'MSG' };
  if (entry.resolvedCategory === 'text') return { variant: 'sheet', badgeText: 'TXT' };
  return { variant: 'doc', badgeText: 'DOC' };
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
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('.fl-vault-item-menu-wrap')) {
        setOpenMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuId(null);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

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
        resolvedContact: entry.contactName?.trim() || 'Contact local'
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

  return (
    <div className="ws-tab-grid ws-tab-grid--vault">
      {/* Left Card: Catégories matching bottom-right panel */}
      <aside className="ws-tab-card fl-vault-cat-card" aria-label="Catégories du coffre">
        <header className="fl-contacts-subhead">
          <div className="fl-contacts-subhead-left">
            <span className="fl-contacts-subhead-icon" aria-hidden="true">
              <FolderOpen className="w-4 h-4" />
            </span>
            <h3>Catégories</h3>
          </div>
        </header>

        <div className="fl-vault-cat-list" role="tablist" aria-label="Filtrer par catégorie">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`fl-vault-cat-row${selectedCategory === 'all' ? ' is-selected' : ''}`}
          >
            <span className="fl-vault-cat-label">
              <Archive className="w-4 h-4" aria-hidden="true" />
              <span>Toutes les catégories</span>
            </span>
            <span className="fl-vault-cat-count">{countsByCategory.all}</span>
          </button>

          {CATEGORY_ORDER.map(category => (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={selectedCategory === category}
              onClick={() => setSelectedCategory(prev => (prev === category ? 'all' : category))}
              className={`fl-vault-cat-row${selectedCategory === category ? ' is-selected' : ''}`}
            >
              <span className="fl-vault-cat-label">
                {renderCategoryIcon(category)}
                <span>{CATEGORY_META[category].label}</span>
              </span>
              <span className="fl-vault-cat-count">{countsByCategory[category]}</span>
            </button>
          ))}
        </div>

        {entries.length > 0 && (
          <div className="fl-vault-side-filters">
            <div className="ws-model2-search ws-search-full">
              <Search className="w-4 h-4" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="Rechercher…"
                aria-label="Rechercher dans le coffre"
              />
            </div>

            {distinctContacts.length > 0 && (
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
            )}
          </div>
        )}
      </aside>

      {/* Right Grid: Visual Thumbnail Cards (3 columns matching mockup) */}
      <section className="fl-vault-grid-stage" aria-label="Archives du coffre">
        {notice && <p className="vault-notice" role="status">{notice}</p>}

        {entries.length === 0 ? (
          <div className="ws-tab-card">
            <div className="ws-tab-empty">
              <Archive className="w-8 h-8" aria-hidden="true" />
              <strong>Aucune archive enregistrée</strong>
              <p>
                {autoArchiveOnDecrypt
                  ? 'Chaque message ou document déchiffré sera classé automatiquement ici.'
                  : 'Activez l’archivage automatique dans Paramètres ou archivez après lecture.'}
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
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="ws-tab-card">
            <div className="ws-empty-inline">
              <Search className="w-5 h-5" aria-hidden="true" />
              <p>Aucune archive ne correspond aux filtres sélectionnés.</p>
            </div>
          </div>
        ) : (
          <div className={`fl-vault-card-grid${compactLists ? ' is-compact' : ''}`}>
            {filteredEntries.map((entry, idx) => {
              const title =
                entry.fileName ||
                (entry.resolvedCategory === 'message'
                  ? `Message chiffré ${idx + 1}`
                  : `Archive chiffrée ${idx + 1}`);
              const thumb = getThumbBadge(entry);
              const metaLine = entry.sizeBytes
                ? `${formatFileSize(entry.sizeBytes)} · ${entry.resolvedContact}`
                : `${entry.resolvedContact} · ${formatEntryDate(entry.createdAt)}`;
              const menuOpen = openMenuId === entry.id;

              return (
                <article key={entry.id} className="fl-vault-item-card">
                  <button
                    type="button"
                    className={`fl-vault-thumb is-${thumb.variant}`}
                    onClick={() => onOpenEntry(entry)}
                    aria-label={`Ouvrir ${title} dans Déchiffrer`}
                  >
                    {thumb.variant === 'image' ? (
                      <div className="fl-thumb-photo-mock" aria-hidden="true">
                        <ImageIcon className="w-7 h-7" />
                      </div>
                    ) : thumb.variant === 'message' ? (
                      <div className="fl-thumb-message-badge" aria-hidden="true">
                        <Lock className="w-6 h-6" />
                      </div>
                    ) : (
                      <div className={`fl-thumb-doc-badge is-${thumb.variant}`} aria-hidden="true">
                        <span>{thumb.badgeText}</span>
                      </div>
                    )}
                  </button>

                  <div className="fl-vault-item-foot">
                    <button
                      type="button"
                      className="fl-vault-item-title-btn"
                      onClick={() => onOpenEntry(entry)}
                    >
                      <strong>{title}</strong>
                      <small>{metaLine}</small>
                    </button>

                    <div className="fl-vault-item-menu-wrap">
                      <button
                        type="button"
                        className="fl-vault-kebab-btn"
                        aria-expanded={menuOpen}
                        aria-label={`Actions pour ${title}`}
                        onClick={() => setOpenMenuId(prev => (prev === entry.id ? null : entry.id))}
                      >
                        <MoreVertical className="w-4 h-4" aria-hidden="true" />
                      </button>

                      {menuOpen && (
                        <div className="fl-vault-popover" role="menu">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              onOpenEntry(entry);
                            }}
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Ouvrir</span>
                          </button>
                          {Boolean(entry.ciphertext) && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                onCopyCiphertext(entry.ciphertext);
                              }}
                            >
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Copier le bloc</span>
                            </button>
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            className="is-danger"
                            onClick={() => {
                              setOpenMenuId(null);
                              void onDeleteEntry(entry.id);
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Supprimer</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
