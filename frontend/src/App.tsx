import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Lock, Unlock, Archive, Copy, Check, Eye,
  UploadCloud, ChevronRight, ChevronDown, Download,
  ShieldCheck, User,
  Maximize2, X,
  MessageSquare, KeyRound,
  FileText, ExternalLink
} from 'lucide-react';
import { AuthSplitScreen, type AuthScreenMode } from './components/AuthSplitScreen';
import {
  InviteConfirmModal,
  MyContactQrModal,
  ScanContactQrModal
} from './components/ContactQrModal';
import { ContactsPanel } from './components/ContactsPanel';
import { EncryptionPreviewStudio } from './components/EncryptionPreviewStudio';
import { HelpSupportPanel } from './components/HelpSupportPanel';
import { HomePage } from './components/HomePage';
import { OfflineIndicator } from './components/OfflineIndicator';
import { DecryptPadlockArtwork } from './components/SecurityArtworks';
import { SettingsPanel } from './components/SettingsPanel';
import { VaultPanel } from './components/VaultPanel';
import { WorkspaceTabShell, type WorkspaceTabId } from './components/WorkspaceLayout';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  loadWorkspaceSettings,
  saveWorkspaceSettings,
  type SettingsSectionId,
  type WorkspaceUserSettings
} from './data/settingsStore';
import {
  chiffrerMessage,
  chiffrerDonnees,
  creerCarteContact,
  creerCodeRecuperation,
  identifierEtDechiffrerDonnees,
  lireCarteContact,
  type ProfilLocal
} from './crypto/cryptoService';
import {
  deleteStoredContact,
  listStoredContacts,
  saveStoredContact
} from './crypto/contactsStore';
import {
  chargerOuCreerIdentite,
  confirmerSauvegardeCodeRecuperation,
  supprimerIdentiteLocaleParEmpreinte,
  verifierIdentiteLocaleExiste
} from './crypto/identityStore';
import {
  enregistrerIdentite,
  revoquerIdentite,
  verifierIdentiteActive
} from './crypto/recoveryRegistry';
import {
  deleteVaultEntry,
  listVaultEntries,
  saveVaultEntry,
  type VaultCategory,
  type VaultEntry
} from './crypto/vaultStore';
import type { Contact, FichierPrevisualisable } from './types/workspace';
import {
  formatFileSize,
  getPreviewKind,
  getVaultCategoryFromFile,
  inferMimeType
} from './utils/filePreview';
import {
  clearMagicFragmentFromUrl,
  createInviteUrl,
  createOpenMessageUrl,
  parseMagicFragment
} from './utils/magicLinks';

interface LaunchFileHandle {
  getFile: () => Promise<File>;
}

interface LaunchParamsPayload {
  files?: readonly LaunchFileHandle[];
}

interface LaunchQueueConsumerTarget {
  setConsumer: (consumer: (params: LaunchParamsPayload) => void | Promise<void>) => void;
}

interface FichierDechiffre {
  name: string;
  mimeType: string;
  message: string;
  donnees: Uint8Array;
}

interface LastDecryptedMeta {
  contactName: string;
  contactFingerprint: string;
  contactSas?: string;
  recipientName?: string;
  recipientFingerprint?: string;
  recipientSas?: string;
  routeBoundInSignature?: boolean;
  category: VaultCategory;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
}

function shortFingerprint(fingerprint?: string): string {
  if (!fingerprint) return '';
  return `${fingerprint.slice(0, 8)}…${fingerprint.slice(-6)}`;
}

const FILE_MAGIC = new TextEncoder().encode('VERROU-FILE-1\0');
const PROFILE_PHOTO_KEY_PREFIX = 'fasolock_profile_photo_';
const REMEMBERED_USER_KEY = 'fasolock_remembered_user';

function loadRememberedUsername(): string {
  try {
    return localStorage.getItem(REMEMBERED_USER_KEY) || '';
  } catch {
    return '';
  }
}

function bytesToDataUrl(bytes: Uint8Array, mimeType: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const buffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buffer).set(bytes);
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Impossible de lire les données du fichier.'));
    reader.readAsDataURL(new Blob([buffer], { type: mimeType }));
  });
}

function resizeProfilePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire l’image sélectionnée.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Format d’image non reconnu.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Ce fichier image ne peut pas être affiché.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

async function emballerFichier(file: File, message: string): Promise<Uint8Array> {
  const metadata = new TextEncoder().encode(JSON.stringify({
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    message
  }));
  const fileBytes = new Uint8Array(await file.arrayBuffer());
  const payload = new Uint8Array(FILE_MAGIC.length + 4 + metadata.length + fileBytes.length);
  payload.set(FILE_MAGIC);
  new DataView(payload.buffer).setUint32(FILE_MAGIC.length, metadata.length, false);
  payload.set(metadata, FILE_MAGIC.length + 4);
  payload.set(fileBytes, FILE_MAGIC.length + 4 + metadata.length);
  return payload;
}

function extraireFichier(bytes: Uint8Array): FichierDechiffre | null {
  if (bytes.length < FILE_MAGIC.length || !FILE_MAGIC.every((byte, index) => bytes[index] === byte)) {
    return null;
  }
  if (bytes.length < FILE_MAGIC.length + 4) {
    throw new Error('Le contenu du fichier chiffré est incomplet.');
  }

  const metadataLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    .getUint32(FILE_MAGIC.length, false);
  const fileOffset = FILE_MAGIC.length + 4 + metadataLength;
  if (fileOffset > bytes.length) {
    throw new Error('Les métadonnées du fichier chiffré sont invalides.');
  }

  let metadata: unknown;
  try {
    metadata = JSON.parse(new TextDecoder().decode(bytes.subarray(FILE_MAGIC.length + 4, fileOffset)));
  } catch {
    throw new Error('Les métadonnées du fichier déchiffré sont invalides.');
  }
  if (
    !metadata ||
    typeof metadata !== 'object' ||
    !('name' in metadata) ||
    !('mimeType' in metadata) ||
    !('message' in metadata) ||
    typeof metadata.name !== 'string' ||
    typeof metadata.mimeType !== 'string' ||
    typeof metadata.message !== 'string'
  ) {
    throw new Error('Les métadonnées du fichier déchiffré sont incomplètes.');
  }

  return {
    name: metadata.name,
    mimeType: metadata.mimeType,
    message: metadata.message,
    donnees: bytes.slice(fileOffset)
  };
}

export default function App() {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [showHome, setShowHome] = useState(true);
  const [showRecovery, setShowRecovery] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('chiffrer');
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('profil');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [sessionUsername, setSessionUsername] = useState('');
  const [profil, setProfil] = useState<ProfilLocal | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [profilePhotoNotice, setProfilePhotoNotice] = useState('');
  const profilePhotoInput = useRef<HTMLInputElement>(null);
  const [publicCard, setPublicCard] = useState('');
  const [settings, setSettings] = useState<WorkspaceUserSettings>(DEFAULT_WORKSPACE_SETTINGS);

  const [authMode, setAuthMode] = useState<AuthScreenMode>('login');
  const [loginUser, setLoginUser] = useState(() => loadRememberedUsername());
  const [loginPass, setLoginPass] = useState('');
  const [loginPassConfirm, setLoginPassConfirm] = useState('');
  const [rememberUser, setRememberUser] = useState(() => Boolean(loadRememberedUsername()));
  const [loginError, setLoginError] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [hasConfirmedRecoveryCode, setHasConfirmedRecoveryCode] = useState(false);
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState('');
  const [isRevokingIdentity, setIsRevokingIdentity] = useState(false);

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactsLoadedForFingerprint, setContactsLoadedForFingerprint] = useState<string | null>(null);

  const [message, setMessage] = useState('');
  const [encryptMode, setEncryptMode] = useState<'message' | 'file'>('message');
  const [selectedRecipient, setSelectedRecipient] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedPreviewUrl, setAttachedPreviewUrl] = useState<string>('');
  const [attachedTextContent, setAttachedTextContent] = useState<string>('');
  const [cipherOutput, setCipherOutput] = useState('');
  const [lastEncryptedMeta, setLastEncryptedMeta] = useState<LastDecryptedMeta | null>(null);
  const [encryptedAttachment, setEncryptedAttachment] = useState<{ name: string; url: string } | null>(null);
  const [isEncryptedFileEnvelope, setIsEncryptedFileEnvelope] = useState(false);
  const [showCiphertext, setShowCiphertext] = useState(false);
  const [cipherArchived, setCipherArchived] = useState(false);
  const encryptedFileInput = useRef<HTMLInputElement>(null);
  const [encryptCount, setEncryptCount] = useState(0);
  const [copied, setCopied] = useState(false);

  const [clipboardNote, setClipboardNote] = useState('');
  const [decryptInput, setDecryptInput] = useState('');
  const [decryptedText, setDecryptedText] = useState<string | null>(null);
  const [decryptedCiphertext, setDecryptedCiphertext] = useState('');
  const [lastDecryptedMeta, setLastDecryptedMeta] = useState<LastDecryptedMeta | null>(null);
  const [decryptedArchived, setDecryptedArchived] = useState(false);
  const [decryptedFile, setDecryptedFile] = useState<FichierPrevisualisable | null>(null);
  const decryptedBlobUrlRef = useRef<string | null>(null);
  const [isSavingVaultEntry, setIsSavingVaultEntry] = useState(false);
  const [vaultEntries, setVaultEntries] = useState<VaultEntry[]>([]);
  const [vaultNotice, setVaultNotice] = useState('');
  const [isEncryptedFileDragging, setIsEncryptedFileDragging] = useState(false);
  const [showManualDecryptInput, setShowManualDecryptInput] = useState(false);
  const [showDecryptedPreviewModal, setShowDecryptedPreviewModal] = useState(false);

  const [pendingInviteCard, setPendingInviteCard] = useState<string | null>(null);
  const [pendingOpenCipher, setPendingOpenCipher] = useState<string | null>(null);
  const [showMyQrModal, setShowMyQrModal] = useState(false);
  const [showScanQrModal, setShowScanQrModal] = useState(false);

  const previewKind = decryptedFile ? getPreviewKind(decryptedFile) : null;
  const attachedPreviewKind = attachedFile
    ? getPreviewKind({ name: attachedFile.name, mimeType: inferMimeType(attachedFile.name, attachedFile.type) })
    : null;
  const blockedFingerprintsSet = useMemo(
    () => new Set(settings.blockedContactFingerprints),
    [settings.blockedContactFingerprints]
  );
  const unblockedContacts = contacts.filter(contact => !blockedFingerprintsSet.has(contact.empreinte));
  const activeDisplayName = settings.displayName.trim() || sessionUsername;
  const inviteUrl = useMemo(() => {
    if (!publicCard) return '';
    try {
      return createInviteUrl(publicCard);
    } catch {
      return '';
    }
  }, [publicCard]);

  const canNativeShareFile = useMemo(() => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
      return false;
    }
    try {
      const sample = new File(['VLK2:'], 'message.vlk', { type: 'text/plain' });
      return navigator.canShare({ files: [sample] });
    } catch {
      return false;
    }
  }, []);

  const replaceDecryptedFile = useCallback((next: FichierPrevisualisable | null) => {
    if (decryptedBlobUrlRef.current && decryptedBlobUrlRef.current !== next?.url) {
      URL.revokeObjectURL(decryptedBlobUrlRef.current);
    }
    decryptedBlobUrlRef.current = next?.url ?? null;
    setDecryptedFile(next);
  }, []);

  const handleLogout = useCallback(() => {
    setIsUnlocked(false);
    setLoginUser(rememberUser ? loadRememberedUsername() : '');
    setLoginPass('');
    setLoginPassConfirm('');
    setAuthMode('login');
    setContacts([]);
    setContactsLoadedForFingerprint(null);
    setSelectedRecipient('');
    setMessage('');
    setAttachedFile(null);
    setAttachedPreviewUrl('');
    setAttachedTextContent('');
    setCipherOutput('');
    setLastEncryptedMeta(null);
    setEncryptedAttachment(null);
    setIsEncryptedFileEnvelope(false);
    setShowCiphertext(false);
    setCipherArchived(false);
    setDecryptedText(null);
    setDecryptedCiphertext('');
    setLastDecryptedMeta(null);
    setDecryptedArchived(false);
    setDecryptInput('');
    replaceDecryptedFile(null);
    setShowDecryptedPreviewModal(false);
    setShowMyQrModal(false);
    setShowScanQrModal(false);
    setPendingInviteCard(null);
    setPendingOpenCipher(null);
    setVaultEntries([]);
    setVaultNotice('');
    setProfilePhoto(null);
    setProfilePhotoNotice('');
    setRecoveryCode('');
    setRecoveryCodeInput('');
    setHasConfirmedRecoveryCode(false);
    setProfil(null);
    setSettings(DEFAULT_WORKSPACE_SETTINGS);
    setIsSidebarOpen(false);
    setShowHome(true);
  }, [rememberUser, replaceDecryptedFile]);

  useEffect(() => {
    const consumeHashFragment = () => {
      const parsed = parseMagicFragment(window.location.hash);
      if (!parsed) return;
      clearMagicFragmentFromUrl();
      if (parsed.kind === 'invite') {
        setPendingInviteCard(parsed.cardText);
        setShowRecovery(false);
        setShowHome(false);
      } else {
        setPendingOpenCipher(parsed.cipherText);
        setShowRecovery(false);
        setShowHome(false);
      }
    };

    consumeHashFragment();
    window.addEventListener('hashchange', consumeHashFragment);
    return () => window.removeEventListener('hashchange', consumeHashFragment);
  }, []);

  useEffect(() => {
    const queue = (window as Window & { launchQueue?: LaunchQueueConsumerTarget }).launchQueue;
    if (!queue || typeof queue.setConsumer !== 'function') return;

    queue.setConsumer(async launchParams => {
      const handle = launchParams.files?.[0];
      if (!handle) return;
      try {
        const file = await handle.getFile();
        if (file.size > 15 * 1024 * 1024) {
          setClipboardNote('Le fichier .vlk dépasse la taille maximale autorisée (15 Mo).');
          return;
        }
        if (!file.name.toLowerCase().endsWith('.vlk')) {
          setClipboardNote('Seuls les fichiers chiffrés .vlk peuvent être ouverts dans FASOLOCK.');
          return;
        }
        const text = (await file.text()).trim();
        if (!text.startsWith('VLK2:')) {
          setClipboardNote('Ce fichier .vlk ne contient pas une enveloppe FASOLOCK valide.');
          return;
        }
        setPendingOpenCipher(text);
        setShowRecovery(false);
        setShowHome(false);
      } catch {
        setClipboardNote('Impossible de lire le fichier .vlk ouvert par le système.');
      }
    });
  }, []);

  useEffect(() => {
    const identityFingerprint = profil?.empreinte;
    if (!isUnlocked || !identityFingerprint) {
      setProfilePhoto(null);
      setContactsLoadedForFingerprint(null);
      return;
    }
    setSettings(loadWorkspaceSettings(identityFingerprint));
    try {
      const savedPhoto = localStorage.getItem(`${PROFILE_PHOTO_KEY_PREFIX}${identityFingerprint}`);
      setProfilePhoto(savedPhoto || null);
    } catch {
      setProfilePhoto(null);
    }
    let cancelled = false;
    listVaultEntries(identityFingerprint).then(entries => {
      if (!cancelled) setVaultEntries(entries);
    }).catch(error => {
      if (!cancelled) {
        setVaultNotice(error instanceof Error
          ? `Impossible de charger le coffre : ${error.message}`
          : 'Impossible de charger les archives chiffrées de ce coffre.');
      }
    });
    listStoredContacts(identityFingerprint)
      .then(storedContacts => {
        if (!cancelled) {
          setContacts(storedContacts);
          setContactsLoadedForFingerprint(identityFingerprint);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setContactsLoadedForFingerprint(identityFingerprint);
        }
      });
    return () => { cancelled = true; };
  }, [isUnlocked, profil?.empreinte]);

  useEffect(() => {
    if (!isUnlocked || !settings.autoLockMinutes) return;
    let timerId: number | undefined;
    const resetTimer = () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        handleLogout();
      }, settings.autoLockMinutes * 60 * 1000);
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    events.forEach(evt => window.addEventListener(evt, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      events.forEach(evt => window.removeEventListener(evt, resetTimer));
    };
  }, [isUnlocked, settings.autoLockMinutes, handleLogout]);

  useEffect(() => {
    return () => {
      if (decryptedBlobUrlRef.current) {
        URL.revokeObjectURL(decryptedBlobUrlRef.current);
        decryptedBlobUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!attachedFile) {
      setAttachedPreviewUrl('');
      setAttachedTextContent('');
      return;
    }
    const kind = getPreviewKind({ name: attachedFile.name, mimeType: inferMimeType(attachedFile.name, attachedFile.type) });
    let cancelled = false;
    let objectUrlToRevoke: string | null = null;

    if (kind === 'image') {
      setAttachedTextContent('');
      const reader = new FileReader();
      reader.onload = () => {
        if (!cancelled && typeof reader.result === 'string') {
          setAttachedPreviewUrl(reader.result);
        }
      };
      reader.readAsDataURL(attachedFile);
    } else if (kind === 'pdf') {
      setAttachedTextContent('');
      objectUrlToRevoke = URL.createObjectURL(attachedFile);
      setAttachedPreviewUrl(objectUrlToRevoke);
    } else if (kind === 'text') {
      setAttachedPreviewUrl('');
      attachedFile.text().then(txt => {
        if (!cancelled) setAttachedTextContent(txt);
      }).catch(() => {
        if (!cancelled) setAttachedTextContent('');
      });
    } else {
      setAttachedPreviewUrl('');
      setAttachedTextContent('');
    }

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [attachedFile]);

  useEffect(() => {
    if (!showDecryptedPreviewModal) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowDecryptedPreviewModal(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [showDecryptedPreviewModal]);

  useEffect(() => {
    return () => {
      if (encryptedAttachment) URL.revokeObjectURL(encryptedAttachment.url);
    };
  }, [encryptedAttachment]);

  const handleUpdateSettings = (patch: Partial<WorkspaceUserSettings>) => {
    setSettings(previous => {
      const next = { ...previous, ...patch };
      if (profil?.empreinte) {
        saveWorkspaceSettings(profil.empreinte, next);
      }
      return next;
    });
  };

  const copyToClipboard = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setClipboardNote('Impossible de copier dans le presse-papiers.');
    }
  };

  const handleProfilePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file || !profil) return;
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name)) {
      setProfilePhotoNotice('Veuillez choisir un fichier image (PNG, JPG, WEBP).');
      return;
    }
    try {
      const dataUrl = await resizeProfilePhoto(file);
      localStorage.setItem(`${PROFILE_PHOTO_KEY_PREFIX}${profil.empreinte}`, dataUrl);
      setProfilePhoto(dataUrl);
      setProfilePhotoNotice('Photo de profil mise à jour.');
    } catch (error) {
      setProfilePhotoNotice(error instanceof Error ? error.message : 'Impossible de mettre à jour la photo.');
    }
  };

  const handleRemoveProfilePhoto = () => {
    if (!profil) return;
    try {
      localStorage.removeItem(`${PROFILE_PHOTO_KEY_PREFIX}${profil.empreinte}`);
    } catch {
      // ignore storage errors
    }
    setProfilePhoto(null);
    setProfilePhotoNotice('Photo de profil supprimée.');
  };

  const clearCipherResult = () => {
    setCipherOutput('');
    setLastEncryptedMeta(null);
    setEncryptedAttachment(null);
    setIsEncryptedFileEnvelope(false);
    setShowCiphertext(false);
    setCipherArchived(false);
  };

  const partagerWhatsApp = (texte: string) => {
    window.open(`https://wa.me/?text=${encodeURIComponent(texte)}`, '_blank', 'noopener,noreferrer');
  };

  const partagerGmail = (texte: string, sujet: string) => {
    const url = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(sujet)}&body=${encodeURIComponent(texte)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const username = loginUser.trim();
    if (!username || !loginPass.trim()) {
      setLoginError('Veuillez renseigner votre nom d’utilisateur et votre phrase secrète.');
      return;
    }
    if (authMode === 'register') {
      if (loginPass !== loginPassConfirm) {
        setLoginError('Les deux phrases secrètes ne correspondent pas.');
        return;
      }
      const exists = await verifierIdentiteLocaleExiste(username);
      if (exists) {
        setLoginError('Ce nom d’utilisateur existe déjà sur cet appareil. Passez en mode connexion.');
        return;
      }
    }
    let createdEmpreinteOnRegister: string | null = null;
    try {
      const loaded = await chargerOuCreerIdentite(username, loginPass);
      const identity = loaded.profil;
      if (authMode === 'register') {
        createdEmpreinteOnRegister = identity.empreinte;
      }
      await enregistrerIdentite(identity);
      createdEmpreinteOnRegister = null;
      try {
        if (rememberUser) {
          localStorage.setItem(REMEMBERED_USER_KEY, username);
        } else {
          localStorage.removeItem(REMEMBERED_USER_KEY);
        }
      } catch {
        // ignore storage errors
      }
      setProfil(identity);
      setPublicCard(await creerCarteContact(identity));
      setSessionUsername(username);
      setLoginPass('');
      setLoginPassConfirm('');
      setAuthMode('login');
      setRecoveryCode(loaded.codeRecuperation ?? '');
      setHasConfirmedRecoveryCode(!loaded.codeRecuperation);
      setRecoveryError('');
      setVaultNotice('');
      setRecoveryNotice('');
      setProfilePhotoNotice('');
      setIsUnlocked(true);
      setShowHome(false);
      setLoginError('');
    } catch (error) {
      if (createdEmpreinteOnRegister) {
        await supprimerIdentiteLocaleParEmpreinte(createdEmpreinteOnRegister).catch(() => undefined);
      }
      setLoginError(error instanceof Error ? error.message : 'Impossible de déverrouiller votre identité.');
    }
  };

  const handleConfirmRecoveryCode = async () => {
    if (!sessionUsername || !hasConfirmedRecoveryCode) return;
    try {
      await confirmerSauvegardeCodeRecuperation(sessionUsername);
      setRecoveryCode('');
    } catch (error) {
      setRecoveryError(error instanceof Error ? error.message : 'Impossible de confirmer la sauvegarde du code.');
    }
  };

  const handleShowRecoveryCode = async () => {
    if (!profil) return;
    try {
      setRecoveryCode(await creerCodeRecuperation(profil));
      setHasConfirmedRecoveryCode(false);
      setRecoveryError('');
    } catch (error) {
      setRecoveryError(error instanceof Error ? error.message : 'Impossible d’afficher le code de récupération.');
    }
  };

  const handleRevokeIdentity = async () => {
    setIsRevokingIdentity(true);
    setRecoveryError('');
    try {
      const empreinte = await revoquerIdentite(recoveryCodeInput);
      await supprimerIdentiteLocaleParEmpreinte(empreinte);
      setRecoveryCodeInput('');
      setRecoveryNotice('Clé révoquée et copie locale supprimée. Créez une nouvelle identité pour reprendre les échanges. Les anciens messages chiffrés pour cette clé ne pourront pas être récupérés.');
      setShowRecovery(false);
      setLoginUser('');
      setLoginPass('');
      setLoginError('');
    } catch (error) {
      setRecoveryError(error instanceof Error ? error.message : 'Impossible de révoquer cette identité.');
    } finally {
      setIsRevokingIdentity(false);
    }
  };

  const openSecureSpace = () => {
    setShowRecovery(false);
    setShowHome(false);
  };

  const openRecoverySpace = () => {
    setRecoveryError('');
    setRecoveryCodeInput('');
    setShowRecovery(true);
    setShowHome(false);
  };

  const persistToVault = useCallback(async (
    ciphertextValue: string,
    meta: LastDecryptedMeta,
    direction: 'received' | 'sent'
  ): Promise<boolean> => {
    if (!profil) return false;
    const { entry, created } = await saveVaultEntry(profil.empreinte, ciphertextValue, {
      direction,
      contactName: meta.contactName,
      contactFingerprint: meta.contactFingerprint,
      category: meta.category,
      fileName: meta.fileName,
      mimeType: meta.mimeType,
      sizeBytes: meta.sizeBytes
    });
    if (created) {
      setVaultEntries(current => [entry, ...current]);
    }
    return created;
  }, [profil]);

  const performEncrypt = async (): Promise<{
    cipher: string;
    attachmentName: string;
    isFile: boolean;
  } | null> => {
    if (!message.trim() && !attachedFile) return null;
    const recipient = unblockedContacts.find(contact => contact.id === selectedRecipient);
    if (!recipient || !profil) {
      setClipboardNote('Sélectionnez un contact actif dans l’étape 01.');
      return null;
    }
    try {
      await verifierIdentiteActive(recipient);
      const currentFile = attachedFile;
      const routeIdentites = {
        emetteurEmpreinte: profil.empreinte,
        recepteurEmpreinte: recipient.empreinte,
        emetteurNom: activeDisplayName,
        recepteurNom: recipient.name
      };
      const cipher = currentFile
        ? await chiffrerDonnees(
          await emballerFichier(currentFile, message),
          recipient.clePubChiffrement,
          profil.clePriveeSignature,
          routeIdentites
        )
        : await chiffrerMessage(
          message,
          recipient.clePubChiffrement,
          profil.clePriveeSignature,
          routeIdentites
        );

      const meta: LastDecryptedMeta = currentFile
        ? {
            contactName: recipient.name,
            contactFingerprint: recipient.empreinte,
            category: getVaultCategoryFromFile(currentFile.name, currentFile.type),
            fileName: currentFile.name,
            mimeType: inferMimeType(currentFile.name, currentFile.type),
            sizeBytes: currentFile.size
          }
        : {
            contactName: recipient.name,
            contactFingerprint: recipient.empreinte,
            category: 'message'
          };

      const attachmentName = currentFile
        ? currentFile.name
        : `enveloppe-fasolock-${encryptCount + 1}`;

      setCipherOutput(cipher);
      setLastEncryptedMeta(meta);
      setIsEncryptedFileEnvelope(Boolean(currentFile));
      setMessage('');
      setAttachedFile(null);
      setAttachedPreviewUrl('');
      if (encryptedFileInput.current) encryptedFileInput.current.value = '';
      setEncryptedAttachment({
        name: attachmentName,
        url: URL.createObjectURL(new Blob([cipher], { type: 'text/plain' }))
      });
      setEncryptCount(c => c + 1);
      setShowCiphertext(settings.revealCipherByDefault);
      setClipboardNote('');

      if (settings.autoArchiveOnEncrypt) {
        const created = await persistToVault(cipher, meta, 'sent');
        setCipherArchived(true);
        if (created && settings.securityNotifications) {
          setVaultNotice(`Enveloppe pour ${recipient.name} archivée automatiquement dans votre coffre.`);
        }
      } else {
        setCipherArchived(false);
      }

      return { cipher, attachmentName, isFile: Boolean(currentFile) };
    } catch (error) {
      setClipboardNote(error instanceof Error ? error.message : 'Erreur cryptographique.');
      return null;
    }
  };

  const shareEncryptedResult = async (
    cipher: string,
    attachmentName: string,
    isFile: boolean
  ) => {
    const oneClickUrl = !isFile ? createOpenMessageUrl(cipher) : null;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        if (oneClickUrl && !isFile) {
          await navigator.share({
            title: 'Message chiffré FASOLOCK',
            text: 'Ouvrez ce lien sécurisé sur votre appareil pour déchiffrer le message :',
            url: oneClickUrl
          });
          return;
        }
        const vlkFile = new File([cipher], `${attachmentName}.vlk`, { type: 'text/plain' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [vlkFile] })) {
          await navigator.share({
            title: 'Enveloppe chiffrée FASOLOCK',
            files: [vlkFile]
          });
          return;
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
      }
    }
  };

  const handleNativeShareEncryptedFile = async () => {
    if (!cipherOutput || !encryptedAttachment) return;
    await shareEncryptedResult(cipherOutput, encryptedAttachment.name, isEncryptedFileEnvelope);
  };

  const handleSaveEncryptedToVault = async () => {
    if (!cipherOutput || !lastEncryptedMeta || cipherArchived) return;
    setIsSavingVaultEntry(true);
    try {
      await persistToVault(cipherOutput, lastEncryptedMeta, 'sent');
      setCipherArchived(true);
      setVaultNotice('Enveloppe envoyée enregistrée dans votre coffre.');
    } catch (error) {
      setVaultNotice(error instanceof Error ? error.message : 'Impossible d’enregistrer cette enveloppe.');
    } finally {
      setIsSavingVaultEntry(false);
    }
  };

  const setDecryptionSource = useCallback((text: string, note: string) => {
    setDecryptInput(text);
    setDecryptedText(null);
    setDecryptedCiphertext('');
    setLastDecryptedMeta(null);
    setDecryptedArchived(false);
    replaceDecryptedFile(null);
    setShowDecryptedPreviewModal(false);
    setClipboardNote(note);
  }, [replaceDecryptedFile]);

  const executeDecryptPayload = useCallback(async (rawPayload: string) => {
    const encryptedPayload = rawPayload.trim();
    if (!encryptedPayload) {
      setClipboardNote('Déposez un fichier .vlk ou collez le message sécurisé reçu.');
      return;
    }
    if (!encryptedPayload.startsWith('VLK2:')) {
      setClipboardNote('Ce contenu ne correspond pas à une enveloppe FASOLOCK valide. Importez le fichier .vlk reçu.');
      return;
    }
    if (!profil) {
      setClipboardNote('Déverrouillez votre identité pour ouvrir ce contenu.');
      return;
    }

    setShowDecryptedPreviewModal(false);
    try {
      const { contact: sender, donnees: plain, identitesAuthentifiees } = await identifierEtDechiffrerDonnees(
        encryptedPayload,
        profil.clePubChiffrement,
        profil.clePriveeChiffrement,
        contacts,
        blockedFingerprintsSet,
        verifierIdentiteActive,
        profil.empreinte
      );

      const fichier = extraireFichier(plain);
      setDecryptedCiphertext(encryptedPayload);
      setDecryptInput('');

      let meta: LastDecryptedMeta;
      if (fichier) {
        const resolvedMime = inferMimeType(fichier.name, fichier.mimeType);
        const fileBuffer = new ArrayBuffer(fichier.donnees.byteLength);
        new Uint8Array(fileBuffer).set(fichier.donnees);
        const blobUrl = URL.createObjectURL(new Blob([fileBuffer], { type: resolvedMime }));
        const dataUrl = await bytesToDataUrl(fichier.donnees, resolvedMime);
        const kind = getPreviewKind({ name: fichier.name, mimeType: resolvedMime });
        const textContent = kind === 'text' ? new TextDecoder().decode(fichier.donnees) : undefined;
        replaceDecryptedFile({
          name: fichier.name,
          mimeType: resolvedMime,
          sizeBytes: fichier.donnees.byteLength,
          url: blobUrl,
          dataUrl,
          textContent
        });
        setDecryptedText(fichier.message || `Fichier déchiffré : ${fichier.name}`);

        meta = {
          contactName: sender.name,
          contactFingerprint: sender.empreinte,
          contactSas: sender.sasCode,
          recipientName: activeDisplayName,
          recipientFingerprint: profil.empreinte,
          recipientSas: profil.sasCode,
          routeBoundInSignature: identitesAuthentifiees.lieeDansSignature,
          category: getVaultCategoryFromFile(fichier.name, resolvedMime),
          fileName: fichier.name,
          mimeType: resolvedMime,
          sizeBytes: fichier.donnees.byteLength
        };
      } else {
        replaceDecryptedFile(null);
        setDecryptedText(new TextDecoder().decode(plain));
        meta = {
          contactName: sender.name,
          contactFingerprint: sender.empreinte,
          contactSas: sender.sasCode,
          recipientName: activeDisplayName,
          recipientFingerprint: profil.empreinte,
          recipientSas: profil.sasCode,
          routeBoundInSignature: identitesAuthentifiees.lieeDansSignature,
          category: 'message'
        };
      }

      setLastDecryptedMeta(meta);

      if (settings.autoArchiveOnDecrypt) {
        const created = await persistToVault(encryptedPayload, meta, 'received');
        setDecryptedArchived(true);
        setClipboardNote(
          created && settings.securityNotifications
            ? `Émetteur (${sender.name}) et récepteur authentifiés. Contenu archivé dans le coffre.`
            : ''
        );
      } else {
        setDecryptedArchived(false);
        setClipboardNote('');
      }
    } catch (error) {
      replaceDecryptedFile(null);
      setDecryptedText(null);
      setDecryptedCiphertext('');
      setLastDecryptedMeta(null);
      setDecryptedArchived(false);
      setClipboardNote(error instanceof Error ? error.message : 'Échec du déchiffrement.');
    }
  }, [
    activeDisplayName,
    blockedFingerprintsSet,
    contacts,
    persistToVault,
    profil,
    replaceDecryptedFile,
    settings.autoArchiveOnDecrypt,
    settings.securityNotifications
  ]);

  useEffect(() => {
    if (
      !isUnlocked ||
      !profil ||
      recoveryCode ||
      !pendingOpenCipher ||
      contactsLoadedForFingerprint !== profil.empreinte
    ) {
      return;
    }
    const cipherToOpen = pendingOpenCipher;
    setPendingOpenCipher(null);
    setActiveTab('dechiffrer');
    setDecryptionSource(cipherToOpen, 'Vérification de la signature et déchiffrement automatique…');
    void executeDecryptPayload(cipherToOpen);
  }, [
    contactsLoadedForFingerprint,
    executeDecryptPayload,
    isUnlocked,
    pendingOpenCipher,
    profil,
    recoveryCode,
    setDecryptionSource
  ]);

  const handlePasteClipboard = async () => {
    try {
      const raw = (await navigator.clipboard.readText()).trim();
      if (!raw) {
        setClipboardNote('Presse-papiers vide.');
        return;
      }
      let payload = raw;
      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        try {
          const parsedUrl = new URL(raw);
          const magic = parseMagicFragment(parsedUrl.hash);
          if (magic?.kind === 'open') {
            payload = magic.cipherText;
          }
        } catch {
          // keep raw payload
        }
      }
      setDecryptionSource(payload, 'Contenu collé. Identification de l’expéditeur…');
      if (payload.startsWith('VLK2:')) {
        await executeDecryptPayload(payload);
      }
    } catch {
      setClipboardNote('Impossible de lire le presse-papiers. Collez le message dans le champ ci-dessous.');
    }
  };

  const handleEncryptedFile = async (file?: File) => {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setClipboardNote('Ce fichier dépasse la taille maximale autorisée (15 Mo).');
      return;
    }
    setDecryptionSource('', '');
    try {
      const text = (await file.text()).trim();
      if (!text.startsWith('VLK2:')) {
        setClipboardNote('Ce fichier ne contient pas le chiffrement VERROU attendu. Sélectionnez le fichier .vlk reçu.');
        return;
      }
      setDecryptionSource(text, 'Fichier .vlk chargé. Déchiffrement automatique en cours…');
      await executeDecryptPayload(text);
    } catch {
      setClipboardNote('Impossible de lire le fichier chiffré.');
    }
  };

  const handleEncryptedFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    await handleEncryptedFile(input.files?.[0]);
    input.value = '';
  };

  const handleDecrypt = async () => {
    await executeDecryptPayload(decryptInput);
  };

  const handleSaveToVault = async () => {
    if (!decryptedCiphertext || !lastDecryptedMeta || !profil) return;
    setIsSavingVaultEntry(true);
    try {
      await persistToVault(decryptedCiphertext, lastDecryptedMeta, 'received');
      setDecryptedArchived(true);
      setVaultNotice('Archive enregistrée dans votre coffre.');
      setClipboardNote('Archive enregistrée dans votre coffre.');
    } catch (error) {
      setVaultNotice(error instanceof Error ? error.message : 'Impossible d’enregistrer cette archive chiffrée.');
    } finally {
      setIsSavingVaultEntry(false);
    }
  };

  const handleOpenVaultEntry = (entry: VaultEntry) => {
    setActiveTab('dechiffrer');
    setDecryptionSource(entry.ciphertext, 'Archive du coffre chargée. Ouverture et vérification…');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void executeDecryptPayload(entry.ciphertext);
  };

  const handleDeleteVaultEntry = async (id: string) => {
    if (!profil) return;
    try {
      await deleteVaultEntry(profil.empreinte, id);
      setVaultEntries(current => current.filter(entry => entry.id !== id));
      setVaultNotice('Archive supprimée du coffre.');
    } catch (error) {
      setVaultNotice(error instanceof Error ? error.message : 'Impossible de supprimer cette archive du coffre.');
    }
  };

  const handleExportVault = () => {
    if (vaultEntries.length === 0) {
      setVaultNotice('Aucune archive chiffrée à exporter pour le moment.');
      return;
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      owner: activeDisplayName,
      total: vaultEntries.length,
      entries: vaultEntries
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `coffre-fasolock-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setVaultNotice('Sauvegarde locale (.json) de vos enveloppes chiffrées téléchargée.');
  };

  const handleAddContact = async (name: string, cardText: string) => {
    if (!profil) {
      throw new Error('Déverrouillez votre session avant d’ajouter un contact.');
    }
    const carte = await lireCarteContact(cardText.trim());
    await verifierIdentiteActive(carte);
    const contact: Contact = {
      id: `${Date.now()}-${carte.empreinte.slice(0, 8)}`,
      name: name.trim() || carte.prenom,
      clePubChiffrement: carte.clePubChiffrement,
      clePubSignature: carte.clePubSignature,
      empreinte: carte.empreinte,
      sasCode: carte.sasCode
    };
    await saveStoredContact(profil.empreinte, contact);
    setContacts(current => [
      contact,
      ...current.filter(existing => existing.empreinte !== contact.empreinte)
    ]);
    setSelectedRecipient(contact.id);
    clearCipherResult();
  };

  const handleDeleteContact = (contactId: string) => {
    setContacts(current => current.filter(item => item.id !== contactId));
    if (selectedRecipient === contactId) {
      setSelectedRecipient('');
    }
    if (profil) {
      void deleteStoredContact(profil.empreinte, contactId).catch(() => undefined);
    }
  };

  /* ---- ÉCRAN ACCUEIL / CONNEXION ---- */
  if (showHome) {
    return (
      <>
        <HomePage onOpenLogin={openSecureSpace} onOpenRecovery={openRecoverySpace} />
        <OfflineIndicator />
      </>
    );
  }

  if (!isUnlocked) {
    const pendingNotice = pendingInviteCard
      ? 'Invitation contact reçue : déverrouillez votre espace pour vérifier le code SAS et confirmer l’ajout.'
      : pendingOpenCipher
        ? 'Enveloppe chiffrée reçue : déverrouillez votre espace pour authentifier l’expéditeur et lire son contenu.'
        : undefined;

    return (
      <>
        <AuthSplitScreen
          showRecovery={showRecovery}
          authMode={authMode}
          onAuthModeChange={mode => {
            setAuthMode(mode);
            setLoginError('');
            setLoginPassConfirm('');
          }}
          loginUser={loginUser}
          onLoginUserChange={setLoginUser}
          loginPass={loginPass}
          onLoginPassChange={setLoginPass}
          loginPassConfirm={loginPassConfirm}
          onLoginPassConfirmChange={setLoginPassConfirm}
          rememberUser={rememberUser}
          onRememberUserChange={checked => {
            setRememberUser(checked);
            if (!checked) {
              try {
                localStorage.removeItem(REMEMBERED_USER_KEY);
              } catch {
                // ignore storage errors
              }
            }
          }}
          loginError={loginError}
          pendingNotice={pendingNotice}
          recoveryNotice={recoveryNotice}
          recoveryCodeInput={recoveryCodeInput}
          onRecoveryCodeInputChange={setRecoveryCodeInput}
          recoveryError={recoveryError}
          isRevokingIdentity={isRevokingIdentity}
          onSubmitLogin={handleLogin}
          onOpenRecovery={openRecoverySpace}
          onCloseRecovery={() => {
            setShowRecovery(false);
            setRecoveryCodeInput('');
            setRecoveryError('');
          }}
          onRevokeIdentity={handleRevokeIdentity}
          onBackHome={() => {
            setShowRecovery(false);
            setRecoveryCodeInput('');
            setRecoveryError('');
            setShowHome(true);
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  const selectedRecipientContact = unblockedContacts.find(c => c.id === selectedRecipient);

  /* ---- ÉCRAN PRINCIPAL (CONNECTÉ) ---- */
  return (
    <div className="verrou-app">
      <main className="ws-main">
        {recoveryCode && (
          <div className="recovery-overlay">
            <section className="recovery-dialog" role="dialog" aria-modal="true" aria-labelledby="recovery-dialog-title">
              <header className="recovery-dialog-hero">
                <span className="recovery-hero-badge" aria-hidden="true">
                  <KeyRound className="w-6 h-6" />
                </span>
                <div className="recovery-hero-copy">
                  <span className="recovery-hero-kicker">Sécurité hors ligne</span>
                  <h2 id="recovery-dialog-title">Conservez votre clé de révocation</h2>
                  <p>
                    Cette clé vous permet de révoquer votre identité si vous perdez votre accès, sans restaurer vos anciens messages.
                  </p>
                </div>
              </header>

              <div className="recovery-dialog-body">
                <div className="recovery-code-box">
                  <div className="recovery-code-head">
                    <span className="recovery-code-label">
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      <span>Code personnel de révocation</span>
                    </span>
                    <button
                      type="button"
                      className={`recovery-copy-btn${copied ? ' is-copied' : ''}`}
                      onClick={() => void copyToClipboard(recoveryCode)}
                    >
                      {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{copied ? 'Copié !' : 'Copier'}</span>
                    </button>
                  </div>
                  <code className="recovery-code-value">{recoveryCode}</code>
                </div>

                <div className="recovery-offline-banner">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <p>
                    Notez ce code hors ligne ou conservez-le dans un gestionnaire sécurisé. Il n’est jamais transmis en clair ni exporté sur le réseau.
                  </p>
                </div>

                <label className={`recovery-confirm-label${hasConfirmedRecoveryCode ? ' is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={hasConfirmedRecoveryCode}
                    onChange={event => setHasConfirmedRecoveryCode(event.target.checked)}
                  />
                  <span>J’ai enregistré cette clé hors ligne et je comprends qu’elle sert uniquement à la révocation.</span>
                </label>

                {recoveryError && <p className="recovery-error" role="alert">{recoveryError}</p>}

                <button
                  type="button"
                  className="recovery-submit-btn"
                  disabled={!hasConfirmedRecoveryCode}
                  onClick={handleConfirmRecoveryCode}
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Continuer vers mon espace</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </section>
          </div>
        )}

        <WorkspaceTabShell
          tab={activeTab}
          displayName={activeDisplayName}
          profilePhoto={profilePhoto}
          headerMeta={
            activeTab === 'chiffrer'
              ? (encryptCount > 0 ? `${encryptCount} enveloppe(s) scellée(s)` : 'Signature numérique active')
              : activeTab === 'dechiffrer'
                ? (decryptedText ? 'Émetteur & récepteur vérifiés' : undefined)
                : activeTab === 'contacts'
                  ? `${unblockedContacts.length} correspondant(s)`
                  : activeTab === 'parametres'
                    ? activeDisplayName
                    : activeTab === 'aide'
                      ? 'FASOLOCK'
                      : undefined
          }
          headerAction={
            activeTab === 'coffre' ? (
              <button type="button" className="ws-export-btn" onClick={handleExportVault}>
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Exporter</span>
              </button>
            ) : undefined
          }
          isSidebarOpen={isSidebarOpen}
          onOpenSidebar={() => setIsSidebarOpen(open => !open)}
          onCloseSidebar={() => setIsSidebarOpen(false)}
          onNavigateTab={setActiveTab}
          onOpenProfile={() => {
            setSettingsSection('profil');
            setActiveTab('parametres');
          }}
          onLogout={handleLogout}
        >
          {/* ONGLET CHIFFRER */}
          {activeTab === 'chiffrer' && (
            <div className="ws-tab-grid ws-tab-grid--encrypt">
              <div className="fl-encrypt-left-col">
                <div className="ws-tab-card">
                  <div className="ws-form-flow">
                    <div className="ws-flow-section">
                      <div className="ws-section-header">
                        <span className="ws-step-badge">1</span>
                        <label htmlFor="encrypt-recipient-select">Choisir le destinataire &amp; le type</label>
                      </div>

                      {unblockedContacts.length > 0 && (
                        <div className="fl-quick-recipients" role="group" aria-label="Sélection rapide du destinataire">
                          {unblockedContacts.slice(0, 5).map(contact => {
                            const isActive = selectedRecipient === contact.id;
                            return (
                              <button
                                key={contact.id}
                                type="button"
                                onClick={() => {
                                  setSelectedRecipient(contact.id);
                                  clearCipherResult();
                                }}
                                className={`fl-quick-chip${isActive ? ' is-selected' : ''}`}
                              >
                                <span className="fl-quick-chip-avatar" aria-hidden="true">
                                  {contact.name.trim().charAt(0).toUpperCase() || 'C'}
                                </span>
                                <span>{contact.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="ws-select-wrap">
                        <User className="w-4 h-4 ws-select-icon" aria-hidden="true" />
                        <select
                          id="encrypt-recipient-select"
                          value={selectedRecipient}
                          onChange={e => { setSelectedRecipient(e.target.value); clearCipherResult(); }}
                          className="cyber-select"
                        >
                          <option value="">Sélectionnez un destinataire</option>
                          {unblockedContacts.map(c => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 ws-select-chevron" aria-hidden="true" />
                      </div>

                      {unblockedContacts.length === 0 && (
                        <p className="ws-setting-hint">
                          Aucun correspondant actif. Ajoutez un contact par lien ou QR Code dans Contacts.
                        </p>
                      )}

                      <div className="fl-type-selector-grid" role="group" aria-label="Type de contenu à chiffrer">
                        <button
                          type="button"
                          onClick={() => {
                            setEncryptMode('message');
                            setAttachedFile(null);
                            if (encryptedFileInput.current) encryptedFileInput.current.value = '';
                            clearCipherResult();
                          }}
                          className={`fl-type-card${encryptMode === 'message' ? ' is-active' : ''}`}
                        >
                          <span className="fl-type-card-icon" aria-hidden="true">
                            <MessageSquare className="w-5 h-5" />
                          </span>
                          <strong>Message</strong>
                          <span>Texte à chiffrer</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEncryptMode('file');
                            clearCipherResult();
                          }}
                          className={`fl-type-card${encryptMode === 'file' ? ' is-active' : ''}`}
                        >
                          <span className="fl-type-card-icon" aria-hidden="true">
                            <FileText className="w-5 h-5" />
                          </span>
                          <strong>Fichier</strong>
                          <span>Document à chiffrer</span>
                        </button>
                      </div>
                    </div>

                    <div className="ws-flow-section is-last">
                      <div className="ws-section-header">
                        <span className="ws-step-badge">2</span>
                        <label htmlFor="encrypt-message-input">Votre contenu</label>
                        {attachedFile && (
                          <button
                            type="button"
                            className="ws-inline-btn"
                            onClick={() => {
                              setAttachedFile(null);
                              clearCipherResult();
                              if (encryptedFileInput.current) encryptedFileInput.current.value = '';
                            }}
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Retirer</span>
                          </button>
                        )}
                      </div>

                      {encryptMode === 'file' && (
                        <label className={`ws-dropzone-centered is-compact${attachedFile ? ' has-file' : ''}`}>
                          <span className="ws-dropzone-centered-icon" aria-hidden="true">
                            <UploadCloud className="w-6 h-6" />
                          </span>
                          <strong>
                            {attachedFile
                              ? `${attachedFile.name} (${formatFileSize(attachedFile.size)})`
                              : 'Glissez-déposez votre fichier ici'}
                          </strong>
                          <span>ou cliquez pour parcourir · Max 10 Mo</span>
                          <div className="fl-format-list" aria-hidden="true">
                            <span>PDF</span>
                            <span>DOC</span>
                            <span>DOCX</span>
                            <span>TXT</span>
                            <span>JPG</span>
                            <span>PNG</span>
                          </div>
                          <input
                            ref={encryptedFileInput}
                            type="file"
                            accept=".pdf,.doc,.docx,.txt,.csv,.json,.jpg,.jpeg,.png,.webp,.gif"
                            style={{ display: 'none' }}
                            onChange={e => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              if (file.size > 10 * 1024 * 1024) {
                                setAttachedFile(null);
                                clearCipherResult();
                                e.currentTarget.value = '';
                                setClipboardNote('Le fichier dépasse la limite de 10 Mo.');
                                return;
                              }
                              setAttachedFile(file);
                              clearCipherResult();
                            }}
                          />
                        </label>
                      )}

                      <div className="ws-message-box">
                        <span className="ws-message-box-icon" aria-hidden="true">
                          <MessageSquare className="w-4 h-4" />
                        </span>
                        <textarea
                          id="encrypt-message-input"
                          rows={encryptMode === 'file' ? 3 : 5}
                          maxLength={1000}
                          value={message}
                          onChange={e => { setMessage(e.target.value); clearCipherResult(); }}
                          placeholder={
                            encryptMode === 'file'
                              ? 'Note accompagnant le fichier (facultatif)…'
                              : 'Tapez votre message ici…'
                          }
                          className="ws-message-textarea"
                        />
                        <span className="ws-char-counter-inside">{message.length}/1000</span>
                      </div>

                      {clipboardNote && (
                        <p className="ws-status-note" role="status">{clipboardNote}</p>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void performEncrypt()}
                  className="ws-cta-capsule is-hero fl-encrypt-main-cta"
                >
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>Chiffrer maintenant</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <EncryptionPreviewStudio
                senderName={activeDisplayName}
                recipientName={lastEncryptedMeta?.contactName || selectedRecipientContact?.name}
                draftMessage={message}
                attachedFile={attachedFile}
                attachedPreviewUrl={attachedPreviewUrl || null}
                attachedKind={attachedPreviewKind}
                attachedTextContent={attachedTextContent}
                cipherOutput={cipherOutput}
                encryptCount={encryptCount}
                encryptedAttachment={encryptedAttachment}
                isFileEnvelope={isEncryptedFileEnvelope}
                canNativeShareFile={canNativeShareFile}
                onNativeShareFile={() => void handleNativeShareEncryptedFile()}
                showCiphertext={showCiphertext}
                onToggleCiphertext={() => setShowCiphertext(visible => !visible)}
                copied={copied}
                onCopy={copyToClipboard}
                onShareWhatsApp={partagerWhatsApp}
                onShareGmail={partagerGmail}
                cipherArchived={cipherArchived}
                isSavingVaultEntry={isSavingVaultEntry}
                onSaveEncryptedToVault={handleSaveEncryptedToVault}
                autoArchiveOnEncrypt={settings.autoArchiveOnEncrypt}
              />
            </div>
          )}

          {/* ONGLET DÉCHIFFRER */}
          {activeTab === 'dechiffrer' && (
            <div className="ws-tab-grid ws-tab-grid--decrypt">
              <div className="ws-tab-card">
                <div className="ws-form-flow">
                  <div className="ws-flow-section is-last">
                    <div className="ws-section-header">
                      <span className="ws-step-badge">1</span>
                      <label htmlFor="encrypted-message">Fichier ou lien reçu</label>
                      <button
                        type="button"
                        onClick={handlePasteClipboard}
                        className="ws-inline-btn"
                        title="Coller et déchiffrer automatiquement"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Coller</span>
                      </button>
                    </div>

                    <label
                      className={`ws-dropzone-centered fl-decrypt-dropzone${isEncryptedFileDragging ? ' is-dragging' : ''}`}
                      onDragOver={event => {
                        event.preventDefault();
                        setIsEncryptedFileDragging(true);
                      }}
                      onDragLeave={event => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                          setIsEncryptedFileDragging(false);
                        }
                      }}
                      onDrop={event => {
                        event.preventDefault();
                        setIsEncryptedFileDragging(false);
                        void handleEncryptedFile(event.dataTransfer.files[0]);
                      }}
                    >
                      <span className="fl-dropzone-circle-icon" aria-hidden="true">
                        <UploadCloud className="w-7 h-7" />
                      </span>
                      <strong>Glissez-déposez votre fichier ici</strong>
                      <span>Lecture et vérification automatiques · ou cliquez pour parcourir</span>
                      <div className="fl-format-list" aria-hidden="true">
                        <span>VLK</span>
                        <span>PDF</span>
                        <span>DOC</span>
                        <span>DOCX</span>
                        <span>TXT</span>
                        <span>JPG</span>
                        <span>PNG</span>
                      </div>
                      <input type="file" accept=".vlk,.txt,text/plain" style={{ display: 'none' }} onChange={handleEncryptedFileChange} />
                    </label>

                    <button
                      type="button"
                      className="fl-decrypt-manual-toggle"
                      aria-expanded={showManualDecryptInput || Boolean(decryptInput.trim())}
                      onClick={() => setShowManualDecryptInput(prev => !prev)}
                    >
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {showManualDecryptInput || decryptInput.trim()
                          ? 'Masquer la saisie manuelle'
                          : 'Ou coller un texte manuellement'}
                      </span>
                    </button>

                    {(showManualDecryptInput || Boolean(decryptInput.trim())) && (
                      <>
                        <div className="ws-message-box is-compact">
                          <span className="ws-message-box-icon" aria-hidden="true">
                            <KeyRound className="w-4 h-4" />
                          </span>
                          <textarea
                            id="encrypted-message"
                            rows={2}
                            value={decryptInput}
                            onChange={e => setDecryptionSource(e.target.value, '')}
                            placeholder="Collez ici le message sécurisé ou le lien reçu"
                            className="ws-message-textarea mono is-compact"
                            aria-label="Message chiffré à déchiffrer"
                          />
                        </div>

                        <div className="ws-section-header fl-step2-header">
                          <span className="ws-step-badge">2</span>
                          <span className="ws-section-heading-label">Visionner le contenu</span>
                        </div>

                        <button
                          type="button"
                          onClick={handleDecrypt}
                          className={`fl-decrypt-mint-btn${decryptInput.trim() ? ' is-ready' : ''}`}
                        >
                          <Eye className="w-4 h-4" aria-hidden="true" />
                          <span>Décrypter et afficher</span>
                        </button>
                      </>
                    )}

                    {clipboardNote && (
                      <p className="ws-status-note" role="status">{clipboardNote}</p>
                    )}
                  </div>
                </div>
              </div>

              {!decryptedText ? (
                <aside className="fl-decrypt-showcase" aria-label="Accès sécurisé">
                  <div className="fl-decrypt-showcase-visual">
                    <DecryptPadlockArtwork className="fl-decrypt-showcase-svg" />
                  </div>
                  <div className="fl-decrypt-assurance-card">
                    <span className="fl-assurance-shield" aria-hidden="true">
                      <ShieldCheck className="w-5 h-5" />
                    </span>
                    <strong>Accès sécurisé</strong>
                    <p>Vos données restent protégées à chaque étape.</p>
                  </div>
                </aside>
              ) : (
                <aside className="ws-tab-card" aria-label="Contenu déchiffré et vérifié">
                  <header className="ws-tab-card-head">
                    <span className="ws-tab-card-icon" aria-hidden="true">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    <div className="ws-tab-card-title">
                      <h3>Contenu déchiffré</h3>
                      <p>
                        {lastDecryptedMeta?.routeBoundInSignature
                          ? 'Identités émetteur et récepteur authentifiées'
                          : 'Signature de l’émetteur vérifiée sur votre session'}
                      </p>
                    </div>
                    <span className="ws-tab-pill is-ok">Authentifié</span>
                  </header>

                  <div className="ws-tab-card-body">
                    <div className="fl-decrypted-reader">
                      {lastDecryptedMeta && (
                        <div className="fl-auth-route-card" aria-label="Identifiants authentifiés">
                          <div className="fl-auth-party">
                            <span className="fl-auth-role">Émetteur vérifié</span>
                            <strong>{lastDecryptedMeta.contactName}</strong>
                            <small className="fl-auth-meta-mono">
                              SAS {lastDecryptedMeta.contactSas || '—'} · {shortFingerprint(lastDecryptedMeta.contactFingerprint)}
                            </small>
                          </div>
                          <ChevronRight className="w-4 h-4 fl-auth-arrow" aria-hidden="true" />
                          <div className="fl-auth-party">
                            <span className="fl-auth-role">Récepteur vérifié</span>
                            <strong>{lastDecryptedMeta.recipientName || activeDisplayName}</strong>
                            <small className="fl-auth-meta-mono">
                              SAS {lastDecryptedMeta.recipientSas || profil?.sasCode || '—'} · {shortFingerprint(lastDecryptedMeta.recipientFingerprint || profil?.empreinte)}
                            </small>
                          </div>
                        </div>
                      )}

                      <p className="authenticated-result-text">{decryptedText}</p>

                      {decryptedFile && previewKind && settings.openPreviewAutomatically && (
                        <div className="fl-inline-doc-preview">
                          {previewKind === 'image' && (
                            <button
                              type="button"
                              className="ws-studio-image-btn is-compact"
                              onClick={() => setShowDecryptedPreviewModal(true)}
                              title="Agrandir en plein écran"
                            >
                              <img src={decryptedFile.dataUrl || decryptedFile.url} alt={decryptedFile.name} />
                            </button>
                          )}

                          {previewKind === 'pdf' && (
                            <object
                              data={decryptedFile.url}
                              type="application/pdf"
                              className="ws-preview-sheet-pdf"
                              aria-label={`Lecteur PDF de ${decryptedFile.name}`}
                            >
                              <embed src={decryptedFile.url} type="application/pdf" className="ws-preview-sheet-pdf" />
                              <p className="ws-preview-sheet-note">Document PDF prêt à télécharger.</p>
                            </object>
                          )}

                          {previewKind === 'text' && decryptedFile.textContent && (
                            <pre className="ws-preview-sheet-text">{decryptedFile.textContent.slice(0, 8000)}</pre>
                          )}

                          {previewKind === 'document' && (
                            <div className="ws-decrypted-doc-card is-compact-banner">
                              <span className="ws-decrypted-doc-icon" aria-hidden="true">
                                <FileText className="w-5 h-5" />
                              </span>
                              <div className="ws-decrypted-doc-meta">
                                <strong>{decryptedFile.name}</strong>
                                <span>{formatFileSize(decryptedFile.sizeBytes)} · Document prêt au téléchargement</span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="decrypted-file-actions">
                        {decryptedFile && (
                          <button
                            type="button"
                            className="secondary-action-button"
                            onClick={() => setShowDecryptedPreviewModal(true)}
                          >
                            <Maximize2 className="w-4 h-4" aria-hidden="true" />
                            <span>Plein écran</span>
                          </button>
                        )}
                        {decryptedFile && (
                          <a className="secondary-action-button" href={decryptedFile.url} download={decryptedFile.name}>
                            <Download className="w-4 h-4" aria-hidden="true" />
                            <span>Télécharger ({formatFileSize(decryptedFile.sizeBytes)})</span>
                          </a>
                        )}
                        {decryptedCiphertext && !decryptedArchived && (
                          <button
                            type="button"
                            className="secondary-action-button"
                            onClick={handleSaveToVault}
                            disabled={isSavingVaultEntry}
                          >
                            <Archive className="w-4 h-4" aria-hidden="true" />
                            <span>{isSavingVaultEntry ? 'Archivage…' : 'Archiver'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </aside>
              )}
            </div>
          )}

          {/* ONGLET CONTACTS */}
          {activeTab === 'contacts' && (
            <ContactsPanel
              contacts={contacts}
              vaultEntries={vaultEntries}
              blockedFingerprints={settings.blockedContactFingerprints}
              compactLists={settings.compactLists}
              onDeleteContact={handleDeleteContact}
              onAddContact={handleAddContact}
              onOpenMyQr={() => setShowMyQrModal(true)}
              onOpenScanQr={() => setShowScanQrModal(true)}
              onOpenVaultEntry={handleOpenVaultEntry}
              onQuickCompose={(contactId, mode) => {
                setSelectedRecipient(contactId);
                setEncryptMode(mode);
                clearCipherResult();
                setActiveTab('chiffrer');
              }}
            />
          )}

          {/* ONGLET COFFRE */}
          {activeTab === 'coffre' && (
            <VaultPanel
              entries={vaultEntries}
              notice={vaultNotice}
              autoArchiveOnDecrypt={settings.autoArchiveOnDecrypt}
              autoArchiveOnEncrypt={settings.autoArchiveOnEncrypt}
              compactLists={settings.compactLists}
              onOpenEntry={handleOpenVaultEntry}
              onCopyCiphertext={copyToClipboard}
              onDeleteEntry={handleDeleteVaultEntry}
              onNavigateTab={setActiveTab}
            />
          )}

          {/* ONGLET PARAMÈTRES */}
          {activeTab === 'parametres' && (
            <SettingsPanel
              activeSection={settingsSection}
              onSelectSection={setSettingsSection}
              sessionUsername={sessionUsername}
              profil={profil}
              profilePhoto={profilePhoto}
              profilePhotoNotice={profilePhotoNotice}
              profilePhotoInput={profilePhotoInput}
              onProfilePhotoChange={handleProfilePhotoChange}
              onRemoveProfilePhoto={handleRemoveProfilePhoto}
              publicCard={publicCard}
              inviteUrl={inviteUrl}
              copied={copied}
              onCopy={copyToClipboard}
              onShareWhatsApp={partagerWhatsApp}
              onShareGmail={partagerGmail}
              onShowRecoveryCode={handleShowRecoveryCode}
              onOpenMyQr={() => setShowMyQrModal(true)}
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              contacts={contacts}
              onLockNow={handleLogout}
            />
          )}

          {/* ONGLET AIDE & SUPPORT */}
          {activeTab === 'aide' && (
            <HelpSupportPanel onNavigateTab={setActiveTab} />
          )}
        </WorkspaceTabShell>
      </main>

      <OfflineIndicator />

      <MyContactQrModal
        isOpen={showMyQrModal}
        onClose={() => setShowMyQrModal(false)}
        displayName={activeDisplayName}
        sasCode={profil?.sasCode ?? ''}
        publicCard={publicCard}
        inviteUrl={inviteUrl}
        copied={copied}
        onCopy={copyToClipboard}
        onShareWhatsApp={partagerWhatsApp}
        onShareGmail={partagerGmail}
      />

      <ScanContactQrModal
        isOpen={showScanQrModal}
        onClose={() => setShowScanQrModal(false)}
        onCardDetected={cardText => {
          setShowScanQrModal(false);
          setPendingInviteCard(cardText);
        }}
      />

      {!recoveryCode && (
        <InviteConfirmModal
          pendingCardText={pendingInviteCard}
          myInviteUrl={inviteUrl}
          myDisplayName={activeDisplayName}
          mySasCode={profil?.sasCode ?? ''}
          copied={copied}
          onCopy={copyToClipboard}
          onShareWhatsApp={partagerWhatsApp}
          onShareGmail={partagerGmail}
          onCancel={() => setPendingInviteCard(null)}
          onConfirmAdd={async (customName, cardText) => {
            await handleAddContact(customName, cardText);
            setActiveTab('contacts');
          }}
          onDone={() => setPendingInviteCard(null)}
        />
      )}

      {showDecryptedPreviewModal && decryptedFile && previewKind && (
        <div className="file-preview-backdrop" onClick={() => setShowDecryptedPreviewModal(false)}>
          <section
            className="file-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="file-preview-title"
            onClick={event => event.stopPropagation()}
          >
            <header className="file-preview-header">
              <div>
                <h2 id="file-preview-title">Aperçu plein écran</h2>
                <p>{decryptedFile.name} · {formatFileSize(decryptedFile.sizeBytes)}</p>
              </div>
              <button
                type="button"
                className="file-preview-close"
                aria-label="Fermer l’aperçu"
                onClick={() => setShowDecryptedPreviewModal(false)}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </header>
            <div className={`file-preview-content ${previewKind}-preview`}>
              {previewKind === 'image' && (
                <img src={decryptedFile.dataUrl || decryptedFile.url} alt={decryptedFile.name} />
              )}
              {previewKind === 'pdf' && (
                <object
                  data={decryptedFile.url}
                  type="application/pdf"
                  className="ws-pdf-viewer"
                  aria-label={`Aperçu PDF de ${decryptedFile.name}`}
                >
                  <embed src={decryptedFile.url} type="application/pdf" className="ws-pdf-viewer" />
                  <div className="ws-preview-fallback">
                    <FileText className="w-10 h-10" aria-hidden="true" />
                    <strong>Aperçu PDF intégré indisponible dans ce navigateur</strong>
                    <p>Téléchargez ou ouvrez le document PDF déchiffré pour le consulter en plein écran.</p>
                    <a
                      className="secondary-action-button"
                      href={decryptedFile.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                      <span>Ouvrir dans un onglet</span>
                    </a>
                  </div>
                </object>
              )}
              {previewKind === 'text' && (
                <pre className="ws-decrypted-doc-pre is-modal">
                  {decryptedFile.textContent ?? ''}
                </pre>
              )}
              {previewKind === 'document' && (
                <div className="ws-preview-fallback">
                  <FileText className="w-12 h-12" aria-hidden="true" />
                  <strong>{decryptedFile.name}</strong>
                  <p>
                    Ce format ({decryptedFile.mimeType}) a été authentifié et déchiffré ({formatFileSize(decryptedFile.sizeBytes)}). Téléchargez-le pour l’ouvrir avec votre application bureautique.
                  </p>
                </div>
              )}
            </div>
            <div className="file-preview-actions">
              <a className="secondary-action-button" href={decryptedFile.url} download={decryptedFile.name}>
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Télécharger le fichier</span>
              </a>
              <button type="button" className="secondary-action-button" onClick={() => setShowDecryptedPreviewModal(false)}>
                Fermer
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
