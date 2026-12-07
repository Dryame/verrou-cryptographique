import React, { useEffect, useRef, useState } from 'react';
import {
  Lock, Unlock, Users, Archive, Copy,
  UploadCloud, Share2, UserPlus, ChevronRight, ChevronDown, Download,
  ShieldCheck, Zap, LogOut, User,
  Eye, EyeOff, Trash2, X,
  CheckCircle2, Mail, MailOpen,
  MessageSquare, Settings, HelpCircle, KeyRound,
  Camera, CheckCheck, FileText, Image as ImageIcon, Search, ExternalLink, Menu
} from 'lucide-react';
import { AppFooter, FasoLockLogo, ShareOptions } from './components/BrandChrome';
import { HomePage } from './components/HomePage';
import { WORKSPACE_TAB_CONFIG, WorkspaceTabShell, type WorkspaceTabId } from './components/WorkspaceLayout';
import { publicAsset } from './data/landingContent';
import {
  chiffrerMessage,
  chiffrerDonnees,
  creerCarteContact,
  creerCodeRecuperation,
  dechiffrerDonnees,
  lireCarteContact,
  type ProfilLocal
} from './crypto/cryptoService';
import {
  chargerOuCreerIdentite,
  confirmerSauvegardeCodeRecuperation,
  supprimerIdentiteLocaleParEmpreinte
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
  type VaultEntry
} from './crypto/vaultStore';

interface Contact {
  id: string;
  name: string;
  clePubChiffrement: Uint8Array;
  clePubSignature: Uint8Array;
  empreinte: string;
  sasCode: string;
}

interface FichierDechiffre {
  name: string;
  mimeType: string;
  message: string;
  donnees: Uint8Array;
}

const FILE_MAGIC = new TextEncoder().encode('VERROU-FILE-1\0');

interface FichierPrevisualisable {
  name: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  dataUrl: string;
  textContent?: string;
}

type PreviewKind = 'pdf' | 'image' | 'text' | 'document';

function inferMimeType(fileName: string, providedMime?: string): string {
  const cleaned = providedMime?.trim().toLowerCase() ?? '';
  if (cleaned && cleaned !== 'application/octet-stream') return cleaned;
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.txt') || lower.endsWith('.log') || lower.endsWith('.md')) return 'text/plain';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return cleaned || 'application/octet-stream';
}

function getPreviewKind(file: Pick<FichierPrevisualisable, 'name' | 'mimeType'>): PreviewKind {
  const mime = inferMimeType(file.name, file.mimeType);
  if (mime === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.name)) return 'image';
  if (mime.startsWith('text/') || mime === 'application/json' || /\.(txt|md|csv|json|log)$/i.test(file.name)) return 'text';
  return 'document';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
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

const PROFILE_PHOTO_KEY_PREFIX = 'fasolock_profile_photo_';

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



/* =========================================================
   COMPOSANT PRINCIPAL
   ========================================================= */

export default function App() {
  const [isUnlocked,      setIsUnlocked]      = useState(false);
  const [showHome, setShowHome] = useState(true);
  const [showRecovery, setShowRecovery] = useState(false);
  const [activeTab,       setActiveTab]        = useState<WorkspaceTabId>('chiffrer');
  const [isSidebarOpen,   setIsSidebarOpen]    = useState(false);
  const [sessionUsername, setSessionUsername]  = useState('');
  const [profil, setProfil] = useState<ProfilLocal | null>(null);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [profilePhotoNotice, setProfilePhotoNotice] = useState('');
  const profilePhotoInput = useRef<HTMLInputElement>(null);
  const [publicCard, setPublicCard] = useState('');
  const [loginUser,       setLoginUser]        = useState('');
  const [loginPass,       setLoginPass]        = useState('');
  const [loginError,      setLoginError]       = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [hasConfirmedRecoveryCode, setHasConfirmedRecoveryCode] = useState(false);
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState('');
  const [isRevokingIdentity, setIsRevokingIdentity] = useState(false);

  const [contacts,       setContacts]       = useState<Contact[]>([]);
  const [contactSearch,  setContactSearch]  = useState('');
  const [showAddContact, setShowAddContact]  = useState(false);
  const [contactName,    setContactName]    = useState('');
  const [contactKey,     setContactKey]     = useState('');

  const [message,           setMessage]           = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState('');
  const [selectedSender, setSelectedSender] = useState('');
  const [attachedFile,      setAttachedFile]      = useState<File|null>(null);
  const [attachedPreviewUrl, setAttachedPreviewUrl] = useState<string>('');
  const [cipherOutput,      setCipherOutput]      = useState('');
  const [lastEncryptedRecipient, setLastEncryptedRecipient] = useState('');
  const [encryptedAttachment, setEncryptedAttachment] = useState<{ name: string; url: string } | null>(null);
  const [showCipherShare, setShowCipherShare] = useState(false);
  const [showCiphertext, setShowCiphertext] = useState(false);
  const encryptedFileInput = useRef<HTMLInputElement>(null);
  const [encryptCount,      setEncryptCount]      = useState(0);
  const [copied,            setCopied]            = useState(false);

  const [clipboardNote,  setClipboardNote]  = useState('');
  const [decryptInput, setDecryptInput] = useState('');
  const [decryptedText,  setDecryptedText]  = useState<string|null>(null);
  const [decryptedCiphertext, setDecryptedCiphertext] = useState('');
  const [decryptedFile, setDecryptedFile] = useState<FichierPrevisualisable | null>(null);
  const decryptedBlobUrlRef = useRef<string | null>(null);
  const [isSavingVaultEntry, setIsSavingVaultEntry] = useState(false);
  const [vaultEntries, setVaultEntries] = useState<VaultEntry[]>([]);
  const [vaultNotice, setVaultNotice] = useState('');
  const [isEncryptedFileDragging, setIsEncryptedFileDragging] = useState(false);
  const [showDecryptedPreview, setShowDecryptedPreview] = useState(false);
  const [showCardShare, setShowCardShare] = useState(false);
  const [showPublicKey, setShowPublicKey] = useState(false);
  const [contactError, setContactError] = useState('');
  const previewKind = decryptedFile ? getPreviewKind(decryptedFile) : null;

  useEffect(() => {
    const identityFingerprint = profil?.empreinte;
    if (!isUnlocked || !identityFingerprint) {
      setProfilePhoto(null);
      return;
    }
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
    return () => { cancelled = true; };
  }, [isUnlocked, profil?.empreinte]);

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
      return;
    }
    const kind = getPreviewKind({ name: attachedFile.name, mimeType: inferMimeType(attachedFile.name, attachedFile.type) });
    if (kind !== 'image') {
      setAttachedPreviewUrl('');
      return;
    }
    let cancelled = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (!cancelled && typeof reader.result === 'string') {
        setAttachedPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(attachedFile);
    return () => { cancelled = true; };
  }, [attachedFile]);

  useEffect(() => {
    if (!showDecryptedPreview) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowDecryptedPreview(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [showDecryptedPreview]);

  useEffect(() => {
    return () => {
      if (encryptedAttachment) URL.revokeObjectURL(encryptedAttachment.url);
    };
  }, [encryptedAttachment]);

  const copyToClipboard = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert('Impossible de copier dans le presse-papiers.');
    }
  };

  const replaceDecryptedFile = (next: FichierPrevisualisable | null) => {
    if (decryptedBlobUrlRef.current && decryptedBlobUrlRef.current !== next?.url) {
      URL.revokeObjectURL(decryptedBlobUrlRef.current);
    }
    decryptedBlobUrlRef.current = next?.url ?? null;
    setDecryptedFile(next);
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
    setLastEncryptedRecipient('');
    setEncryptedAttachment(null);
    setShowCipherShare(false);
    setShowCiphertext(false);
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
    if (!loginUser.trim() || !loginPass.trim()) {
      setLoginError('Veuillez renseigner votre nom d\'utilisateur et votre phrase secrète.');
      return;
    }
    try {
      const username = loginUser.trim();
      const loaded = await chargerOuCreerIdentite(username, loginPass);
      const identity = loaded.profil;
      await enregistrerIdentite(identity);
      setProfil(identity);
      setPublicCard(await creerCarteContact(identity));
      setSessionUsername(username);
      setLoginPass('');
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
      setLoginError(error instanceof Error ? error.message : 'Impossible de déverrouiller votre identité.');
    }
  };

  const handleLogout = () => {
    setIsUnlocked(false);
    setLoginUser('');
    setLoginPass('');
    setMessage('');
    setAttachedFile(null);
    setAttachedPreviewUrl('');
    setCipherOutput('');
    setLastEncryptedRecipient('');
    setEncryptedAttachment(null);
    setShowCipherShare(false);
    setShowCiphertext(false);
    setDecryptedText(null);
    setDecryptedCiphertext('');
    setDecryptInput('');
    replaceDecryptedFile(null);
    setShowDecryptedPreview(false);
    setVaultEntries([]);
    setVaultNotice('');
    setProfilePhoto(null);
    setProfilePhotoNotice('');
    setRecoveryCode('');
    setRecoveryCodeInput('');
    setHasConfirmedRecoveryCode(false);
    setProfil(null);
    setIsSidebarOpen(false);
    setShowHome(true);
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

  const handleEncrypt = async () => {
    if (!message.trim() && !attachedFile) return;
    const recipient = contacts.find(contact => contact.id === selectedRecipient);
    if (!recipient || !profil) {
      alert('Sélectionnez un contact disposant d’une carte VERROU valide.');
      return;
    }
    try {
      await verifierIdentiteActive(recipient);
      const cipher = attachedFile
        ? await chiffrerDonnees(
          await emballerFichier(attachedFile, message),
          recipient.clePubChiffrement,
          profil.clePriveeSignature
        )
        : await chiffrerMessage(message, recipient.clePubChiffrement, profil.clePriveeSignature);
      setCipherOutput(cipher);
      setLastEncryptedRecipient(recipient.name);
      setMessage('');
      setAttachedFile(null);
      setAttachedPreviewUrl('');
      if (encryptedFileInput.current) encryptedFileInput.current.value = '';
      setEncryptedAttachment(attachedFile ? {
        name: attachedFile.name,
        url: URL.createObjectURL(new Blob([cipher], { type: 'text/plain' }))
      } : {
        name: `enveloppe-fasolock-${encryptCount + 1}`,
        url: URL.createObjectURL(new Blob([cipher], { type: 'text/plain' }))
      });
      setEncryptCount(c => c + 1);
      setShowCipherShare(false);
      setShowCiphertext(false);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Erreur cryptographique.');
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) { setClipboardNote('Presse-papiers vide.'); return; }
      setDecryptionSource(text, 'Message collé. Cliquez sur « Déchiffrer votre message ».');
    } catch {
      setClipboardNote('Impossible de lire le presse-papiers. Collez le message dans le champ ci-dessous.');
    }
  };

  const setDecryptionSource = (text: string, note: string) => {
    setDecryptInput(text);
    setDecryptedText(null);
    setDecryptedCiphertext('');
    replaceDecryptedFile(null);
    setClipboardNote(note);
  };

  const handleEncryptedFile = async (file?: File) => {
    if (!file) return;
    setDecryptionSource('', '');
    try {
      const text = (await file.text()).trim();
      if (!text.startsWith('VLK2:')) {
        setClipboardNote('Ce fichier ne contient pas le chiffrement VERROU attendu. Sélectionnez le fichier .vlk reçu, pas le message d’annonce.');
        return;
      }
      setDecryptionSource(text, 'Fichier .vlk chargé. Choisissez l’expéditeur puis cliquez sur « Déchiffrer votre message ».');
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
    const message = decryptInput.trim();
    if (!message) {
      setClipboardNote('Importez le fichier .vlk reçu ou collez le contenu chiffré.');
      return;
    }
    if (!message.startsWith('VLK2:')) {
      setClipboardNote('Le contenu collé est probablement le message d’annonce, pas le chiffrement. Importez le fichier .vlk reçu ou collez son contenu complet commençant par « VLK2: ».');
      return;
    }
    const sender = contacts.find(contact => contact.id === selectedSender);
    if (!sender || !profil) {
      setClipboardNote('Sélectionnez le contact qui vous a envoyé ce message.');
      return;
    }
    setShowDecryptedPreview(false);
    try {
      await verifierIdentiteActive(sender);
      const plain = await dechiffrerDonnees(
        message,
        profil.clePubChiffrement,
        profil.clePriveeChiffrement,
        sender.clePubSignature
      );
      const fichier = extraireFichier(plain);
      setDecryptedCiphertext(message);
      setDecryptInput('');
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
      } else {
        replaceDecryptedFile(null);
        setDecryptedText(new TextDecoder().decode(plain));
      }
      setClipboardNote('Message authentifié et déchiffré avec succès.');
    } catch (error) {
      replaceDecryptedFile(null);
      setDecryptedText(null);
      setDecryptedCiphertext('');
      setClipboardNote(error instanceof Error ? error.message : 'Échec du déchiffrement.');
    }
  };

  const handleSaveToVault = async () => {
    if (!decryptedCiphertext || !profil) return;
    setIsSavingVaultEntry(true);
    try {
      const entry = await saveVaultEntry(profil.empreinte, decryptedCiphertext);
      setVaultEntries(current => [...current, entry]);
      setVaultNotice('Archive chiffrée enregistrée dans votre coffre.');
      setClipboardNote('Archive chiffrée enregistrée dans votre coffre.');
    } catch (error) {
      setVaultNotice(error instanceof Error ? error.message : 'Impossible d’enregistrer cette archive chiffrée.');
    } finally {
      setIsSavingVaultEntry(false);
    }
  };

  const handleOpenVaultEntry = (entry: VaultEntry) => {
    setDecryptionSource(entry.ciphertext, 'Archive chargée. Sélectionnez le contact expéditeur puis déchiffrez-la.');
    setActiveTab('dechiffrer');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const handleAddContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactKey.trim()) return;
    try {
      const carte = await lireCarteContact(contactKey.trim());
      const contact = {
        id: `${Date.now()}-${carte.empreinte.slice(0, 8)}`,
        name: contactName.trim() || carte.prenom,
        clePubChiffrement: carte.clePubChiffrement,
        clePubSignature: carte.clePubSignature,
        empreinte: carte.empreinte,
        sasCode: carte.sasCode
      };
      setContacts(current => [...current.filter(existing => existing.empreinte !== contact.empreinte), contact]);
      setSelectedRecipient(contact.id);
      clearCipherResult();
      setSelectedSender(contact.id);
      setContactName('');
      setContactKey('');
      setShowAddContact(false);
      setContactError('');
    } catch (error) {
      setContactError(error instanceof Error ? error.message : 'Carte contact invalide.');
    }
  };

  /* ---- ÉCRAN DE CONNEXION ---- */
  if (showHome) {
    return <HomePage onOpenLogin={openSecureSpace} onOpenRecovery={openRecoverySpace} />;
  }

  if (!isUnlocked) return (
    <div className="verrou-app login-page">
      <header className="fl-header">
        <div className="fl-header-inner">
          <FasoLockLogo />
          <div className="fl-header-actions">
            <button
              type="button"
              onClick={() => {
                setShowRecovery(false);
                setRecoveryCodeInput('');
                setRecoveryError('');
                setShowHome(true);
              }}
              className="fl-btn-ghost"
            >
              Retour à l’accueil
            </button>
          </div>
        </div>
      </header>

      <main
        className="auth-viewport"
        style={{
          backgroundImage: `linear-gradient(135deg, rgba(3, 24, 13, 0.72) 0%, rgba(5, 44, 24, 0.54) 50%, rgba(3, 24, 13, 0.78) 100%), url('${publicAsset('images/profil.png')}'), url('${publicAsset('images/accueil.png')}')`
        }}
      >
        {showRecovery ? (
          <section className="auth-card" aria-labelledby="recovery-page-title">
            <div className="auth-icon-badge">
              <ShieldCheck className="w-7 h-7" aria-hidden="true" />
            </div>
            <div>
              <h1 id="recovery-page-title">
                Révoquer une <span>identité</span>
              </h1>
              <p className="auth-subtitle">
                Saisissez votre code de récupération hors ligne. Aucun nom d’utilisateur ni phrase secrète n’est requis.
              </p>
            </div>
            <label htmlFor="recovery-code" className="auth-field-label">Code de récupération</label>
            <textarea
              id="recovery-code"
              rows={4}
              value={recoveryCodeInput}
              onChange={event => setRecoveryCodeInput(event.target.value)}
              className="cyber-textarea mono"
              autoComplete="off"
              spellCheck={false}
              placeholder="VLK-RECOVERY-V1:…"
            />
            {recoveryError && <p className="recovery-error" role="alert">{recoveryError}</p>}
            <p className="recovery-warning">
              La révocation bloque cette clé pour les utilisateurs qui vérifient le registre. Elle ne restaure pas les anciens messages.
            </p>
            <button
              type="button"
              className="fl-btn-primary ws-submit-full"
              onClick={handleRevokeIdentity}
              disabled={isRevokingIdentity || !recoveryCodeInput.trim()}
            >
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              <span>{isRevokingIdentity ? 'Révocation en cours…' : 'Révoquer cette clé'}</span>
            </button>
            <button
              type="button"
              className="secondary-action-button"
              onClick={() => {
                setShowRecovery(false);
                setRecoveryCodeInput('');
                setRecoveryError('');
              }}
            >
              Retour à la connexion
            </button>
          </section>
        ) : (
          <section className="auth-card auth-card-center" aria-labelledby="login-page-title">
            <div className="auth-icon-badge">
              <Lock className="w-7 h-7" aria-hidden="true" />
            </div>
            <div>
              <h1 id="login-page-title">
                Accès <span>Sécurisé</span>
              </h1>
              <p className="auth-subtitle">
                Identifiez-vous ou créez votre identité locale pour déverrouiller votre espace cryptographique.
              </p>
            </div>
            <form onSubmit={handleLogin} className="auth-form">
              <label htmlFor="login-username" className="auth-field-label">Nom d’utilisateur</label>
              <input
                id="login-username"
                type="text"
                placeholder="Ex. : Idrissa"
                value={loginUser}
                onChange={e => setLoginUser(e.target.value)}
                className="cyber-input"
                autoFocus
              />
              <label htmlFor="login-passphrase" className="auth-field-label">Phrase secrète</label>
              <input
                id="login-passphrase"
                type="password"
                placeholder="Votre phrase secrète"
                value={loginPass}
                onChange={e => setLoginPass(e.target.value)}
                className="cyber-input"
              />
              {loginError && <p className="auth-error" role="alert">{loginError}</p>}
              <button type="submit" className="fl-btn-primary ws-submit-full">
                <Unlock className="w-5 h-5" aria-hidden="true" />
                <span>Déverrouiller votre espace</span>
              </button>
              <button type="button" className="secondary-action-button" onClick={openRecoverySpace}>
                J’ai perdu mon nom ou ma phrase secrète
              </button>
            </form>
            {recoveryNotice && <p className="recovery-notice" role="status">{recoveryNotice}</p>}
            <div className="auth-trust-row">
              <span><ShieldCheck className="w-4 h-4" aria-hidden="true" /> Clés locales Argon2id</span>
              <span><Zap className="w-4 h-4" aria-hidden="true" /> Zéro connaissance</span>
            </div>
          </section>
        )}
      </main>

      <AppFooter />
    </div>
  );

  /* ---- ÉCRAN PRINCIPAL (CONNECTÉ) ---- */
  return (
    <div className="verrou-app">
      <header className="ws-navbar">
        <div className="ws-navbar-inner">
          <div className="ws-navbar-left">
            <button
              type="button"
              className="ws-menu-toggle"
              onClick={() => setIsSidebarOpen(open => !open)}
              aria-expanded={isSidebarOpen}
              aria-controls="ws-sidebar-drawer"
              aria-label={isSidebarOpen ? 'Fermer le menu latéral' : 'Ouvrir le menu latéral'}
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
              <span>Menu</span>
            </button>
            <div className="ws-navbar-context">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span className="ws-navbar-prefix">Espace sécurisé</span>
              <span className="ws-navbar-sep" aria-hidden="true">·</span>
              <strong>{WORKSPACE_TAB_CONFIG[activeTab].navLabel}</strong>
            </div>
          </div>

          <div className="ws-user-actions">
            <button
              type="button"
              className="ws-user-pill"
              onClick={() => setActiveTab('parametres')}
              title="Gérer mon profil dans Paramètres"
            >
              {profilePhoto ? (
                <img src={profilePhoto} alt={sessionUsername} className="ws-user-avatar-img" />
              ) : (
                <User className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{sessionUsername}</span>
            </button>
            <button type="button" onClick={handleLogout} className="ws-logout-btn">
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Se déconnecter</span>
            </button>
          </div>
        </div>
      </header>

      <main className="ws-main">
        {recoveryCode && (
          <div className="recovery-overlay">
            <section className="recovery-dialog" role="dialog" aria-modal="true" aria-labelledby="recovery-dialog-title">
              <div className="auth-icon-badge"><ShieldCheck className="w-7 h-7" aria-hidden="true" /></div>
              <h2 id="recovery-dialog-title">Conservez votre code de récupération</h2>
              <p>
                Ce code permet de révoquer cette identité si vous perdez votre nom ou votre phrase secrète.
                Il ne permet pas de retrouver vos anciens messages.
              </p>
              <code className="recovery-code-value">{recoveryCode}</code>
              <p className="recovery-offline-note">
                Notez ce code hors ligne ou conservez-le dans un gestionnaire chiffré. Il n’est ni envoyé au serveur ni exporté en fichier non chiffré.
              </p>
              <label className="recovery-confirm-label">
                <input
                  type="checkbox"
                  checked={hasConfirmedRecoveryCode}
                  onChange={event => setHasConfirmedRecoveryCode(event.target.checked)}
                />
                <span>J’ai enregistré ce code hors ligne et je comprends qu’il ne restaure pas mes messages.</span>
              </label>
              {recoveryError && <p className="recovery-error" role="alert">{recoveryError}</p>}
              <button
                type="button"
                className="fl-btn-primary ws-submit-full"
                disabled={!hasConfirmedRecoveryCode}
                onClick={handleConfirmRecoveryCode}
              >
                Continuer vers mon espace
              </button>
            </section>
          </div>
        )}

        <WorkspaceTabShell
          tab={activeTab}
          headerMeta={
            activeTab === 'chiffrer'
              ? (encryptCount > 0 ? `${encryptCount} message(s) chiffré(s)` : 'Prêt au chiffrement')
              : activeTab === 'dechiffrer'
                ? (decryptedText ? 'Contenu vérifié' : 'Signature Ed25519')
                : activeTab === 'contacts'
                  ? `${contacts.length} contact(s)`
                  : activeTab === 'coffre'
                    ? `${vaultEntries.length} archive(s)`
                    : activeTab === 'parametres'
                      ? sessionUsername
                      : 'Guide FASOLOCK'
          }
          isSidebarOpen={isSidebarOpen}
          onCloseSidebar={() => setIsSidebarOpen(false)}
          onNavigateTab={setActiveTab}
        >
        {/* ONGLET CHIFFRER */}
        {activeTab === 'chiffrer' && (
          <>
            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">01</span>
                <label htmlFor="encrypt-message-input">Message confidentiel</label>
              </div>
              <div className="ws-message-box">
                <span className="ws-message-box-icon" aria-hidden="true">
                  <MessageSquare className="w-4 h-4" />
                </span>
                <textarea
                  id="encrypt-message-input"
                  rows={4}
                  maxLength={1000}
                  value={message}
                  onChange={e => { setMessage(e.target.value); clearCipherResult(); }}
                  placeholder="Rédigez votre message confidentiel ici…"
                  className="ws-message-textarea"
                />
                <span className="ws-char-counter-inside">{message.length}/1000</span>
              </div>
            </div>

            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">02</span>
                <span className="ws-section-heading-label">Pièce jointe</span>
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

              <label className={`ws-dropzone-centered${attachedFile ? ' has-file' : ''}`}>
                <span className="ws-dropzone-centered-icon" aria-hidden="true">
                  <UploadCloud className="w-7 h-7" />
                </span>
                <strong>
                  {attachedFile
                    ? `${attachedFile.name} (${(attachedFile.size / 1024).toFixed(0)} Ko)`
                    : 'Joindre un document'}
                </strong>
                <span>PDF, DOC, DOCX, JPG, PNG - Max 10 Mo</span>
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
                      alert('Le fichier dépasse la limite de 10 Mo.');
                      return;
                    }
                    setAttachedFile(file);
                    clearCipherResult();
                  }}
                />
              </label>

              {attachedFile && (
                <div className="ws-attached-preview">
                  {attachedPreviewUrl ? (
                    <img src={attachedPreviewUrl} alt={attachedFile.name} className="ws-attached-thumb" />
                  ) : (
                    <span className="ws-attached-doc-badge" aria-hidden="true">
                      <FileText className="w-5 h-5" />
                    </span>
                  )}
                  <div className="ws-attached-meta">
                    <strong>{attachedFile.name}</strong>
                    <span>{formatFileSize(attachedFile.size)} · Prêt à être scellé dans l’enveloppe</span>
                  </div>
                </div>
              )}
            </div>

            <div className="ws-flow-section is-last">
              <div className="ws-section-header">
                <span className="ws-step-badge">03</span>
                <label htmlFor="encrypt-recipient-select">Destinataire</label>
                {contacts.length === 0 && (
                  <button
                    type="button"
                    className="ws-inline-btn"
                    onClick={() => setActiveTab('contacts')}
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ajouter un contact</span>
                  </button>
                )}
              </div>

              <div className="ws-select-wrap">
                <User className="w-4 h-4 ws-select-icon" aria-hidden="true" />
                <select
                  id="encrypt-recipient-select"
                  value={selectedRecipient}
                  onChange={e => { setSelectedRecipient(e.target.value); clearCipherResult(); }}
                  className="cyber-select"
                >
                  <option value="">Sélectionnez un contact</option>
                  {contacts.map(c => <option key={c.id} value={c.id}>{c.name} (SAS: {c.sasCode})</option>)}
                </select>
                <ChevronDown className="w-4 h-4 ws-select-chevron" aria-hidden="true" />
              </div>

              <button type="button" onClick={handleEncrypt} className="ws-cta-capsule">
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Crypter votre message</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {cipherOutput && (
              <div className={`ws-real-envelope${showCiphertext ? ' is-open' : ''}`}>
                <div className="ws-envelope-flap" aria-hidden="true">
                  <svg viewBox="0 0 400 72" preserveAspectRatio="none">
                    <path d="M0 0 H400 L200 66 Z" fill="#e5f2ea" />
                    <path d="M0 0 L200 66 L400 0" fill="none" stroke="#9fcab1" strokeWidth="2" />
                  </svg>
                  <span className="ws-wax-seal">
                    {showCiphertext ? <MailOpen className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                  </span>
                </div>

                <div className="ws-envelope-inner">
                  <div className="ws-envelope-header-bar">
                    <div className="ws-envelope-route">
                      <span className="ws-envelope-chip">
                        De : <strong>{sessionUsername}</strong>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 ws-chev-muted" aria-hidden="true" />
                      <span className="ws-envelope-chip">
                        À : <strong>{lastEncryptedRecipient || 'Destinataire'}</strong>
                      </span>
                    </div>
                    <span className="ws-envelope-stamp">
                      {showCiphertext ? 'ENVELOPPE OUVERTE' : `SCELLÉ #${encryptCount}`}
                    </span>
                  </div>

                  {encryptedAttachment && (
                    <div className="ws-envelope-file-pocket">
                      <div className="ws-envelope-file-info">
                        <span className="ws-envelope-file-icon" aria-hidden="true">
                          <ShieldCheck className="w-5 h-5" />
                        </span>
                        <div>
                          <strong>{encryptedAttachment.name}.vlk</strong>
                          <span>Fichier protégé dans l’enveloppe sécurisée (AES-256 · Ed25519)</span>
                        </div>
                      </div>
                      <a
                        href={encryptedAttachment.url}
                        download={`${encryptedAttachment.name}.vlk`}
                        className="ws-envelope-dl-btn"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>Télécharger (.vlk)</span>
                      </a>
                    </div>
                  )}

                  <div className={`ws-cryptogram-card${showCiphertext ? ' is-revealed' : ''}`}>
                    <div className="ws-cryptogram-toolbar">
                      <div className="ws-cryptogram-title">
                        <Lock className="w-4 h-4" aria-hidden="true" />
                        <span>Cryptogramme VLK2</span>
                        <span className="ws-cryptogram-len">{cipherOutput.length} car.</span>
                      </div>
                      <div className="ws-cryptogram-actions">
                        <button
                          type="button"
                          onClick={() => copyToClipboard(cipherOutput)}
                          className="ws-crypto-btn"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{copied ? 'Copié !' : 'Copier'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowCipherShare(value => !value)}
                          className={`ws-crypto-btn${showCipherShare ? ' is-active' : ''}`}
                        >
                          <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Partager</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowCiphertext(visible => !visible)}
                          className="ws-crypto-btn is-seal-toggle"
                        >
                          {showCiphertext ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                          <span>{showCiphertext ? 'Refermer' : 'Ouvrir l’enveloppe'}</span>
                        </button>
                      </div>
                    </div>

                    {showCiphertext ? (
                      <pre className="ws-cryptogram-viewport" aria-label="Contenu chiffré">
                        {cipherOutput}
                      </pre>
                    ) : (
                      <div className="ws-cryptogram-sealed-bar" aria-label="Contenu chiffré masqué">
                        <div className="ws-sealed-lines" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </div>
                        <p>Le cryptogramme est scellé dans cette enveloppe. Cliquez sur « Ouvrir l’enveloppe » pour l’afficher.</p>
                      </div>
                    )}
                  </div>

                  {showCipherShare && (
                    <div className="ws-envelope-share-wrap">
                      {encryptedAttachment && (
                        <p className="share-file-note">Téléchargez le fichier chiffré (.vlk) ci-dessus et joignez-le dans WhatsApp ou Gmail.</p>
                      )}
                      <ShareOptions
                        onWhatsApp={() => partagerWhatsApp(encryptedAttachment ? `Enveloppe FASOLOCK (.vlk) : ${encryptedAttachment.name}.vlk. Importez ce fichier dans l’onglet Déchiffrer.` : cipherOutput)}
                        onGmail={() => partagerGmail(encryptedAttachment ? `Enveloppe FASOLOCK (.vlk) : ${encryptedAttachment.name}.vlk. Importez ce fichier dans l’onglet Déchiffrer.` : cipherOutput, 'Enveloppe chiffrée FASOLOCK')}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* ONGLET DÉCHIFFRER */}
        {activeTab === 'dechiffrer' && (
          <>
            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">01</span>
                <label htmlFor="encrypted-message">Fichier chiffré (.vlk)</label>
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  className="ws-inline-btn"
                  title="Coller depuis le presse-papiers"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Coller</span>
                </button>
              </div>

              <label
                className={`ws-dropzone-centered${isEncryptedFileDragging ? ' is-dragging' : ''}`}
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
                <span className="ws-dropzone-centered-icon" aria-hidden="true">
                  <UploadCloud className="w-7 h-7" />
                </span>
                <strong>Importer un fichier chiffré (.vlk)</strong>
                <span>Glissez-déposez ou parcourez depuis votre appareil</span>
                <input type="file" accept=".vlk,.txt,text/plain" style={{ display: 'none' }} onChange={handleEncryptedFileChange} />
              </label>
            </div>

            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">02</span>
                <label htmlFor="encrypted-message">Message chiffré</label>
              </div>

              <div className="ws-message-box">
                <span className="ws-message-box-icon" aria-hidden="true">
                  <KeyRound className="w-4 h-4" />
                </span>
                <textarea
                  id="encrypted-message"
                  rows={3}
                  value={decryptInput}
                  onChange={e => setDecryptionSource(e.target.value, '')}
                  placeholder="Collez ici le message chiffré (VLK2:…)…"
                  className="ws-message-textarea mono"
                  aria-label="Message chiffré à déchiffrer"
                />
              </div>
            </div>

            <div className="ws-flow-section is-last">
              <div className="ws-section-header">
                <span className="ws-step-badge">03</span>
                <label htmlFor="message-sender">Expéditeur</label>
              </div>

              <div className="ws-select-wrap">
                <User className="w-4 h-4 ws-select-icon" aria-hidden="true" />
                <select
                  id="message-sender"
                  value={selectedSender}
                  onChange={e => setSelectedSender(e.target.value)}
                  className="cyber-select"
                >
                  <option value="">Sélectionnez le contact expéditeur</option>
                  {contacts.map(c => <option key={c.id} value={c.id}>{c.name} (SAS: {c.sasCode})</option>)}
                </select>
                <ChevronDown className="w-4 h-4 ws-select-chevron" aria-hidden="true" />
              </div>

              <button type="button" onClick={handleDecrypt} className="ws-cta-capsule">
                <Unlock className="w-4 h-4" aria-hidden="true" />
                <span>Déchiffrer votre message</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>

              {clipboardNote && (
                <p className="ws-status-note" role="status">{clipboardNote}</p>
              )}
            </div>

            {decryptedText && (
              <div className="decrypted-result-surface">
                <div className="ws-auth-header">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Contenu authentifié · Signature vérifiée</span>
                </div>
                <p className="authenticated-result-text">{decryptedText}</p>

                {decryptedFile && (
                  <div className="ws-decrypted-media-box">
                    {previewKind === 'image' && (
                      <button
                        type="button"
                        className="ws-decrypted-image-trigger"
                        onClick={() => setShowDecryptedPreview(true)}
                        title="Agrandir l’image"
                      >
                        <img
                          src={decryptedFile.dataUrl || decryptedFile.url}
                          alt={decryptedFile.name}
                          className="ws-decrypted-inline-img"
                        />
                        <span className="ws-decrypted-img-caption">
                          <ImageIcon className="w-4 h-4" aria-hidden="true" />
                          <span>{decryptedFile.name} ({formatFileSize(decryptedFile.sizeBytes)}) · Cliquer pour agrandir</span>
                        </span>
                      </button>
                    )}

                    {previewKind === 'text' && decryptedFile.textContent !== undefined && (
                      <div className="ws-decrypted-text-doc">
                        <div className="ws-decrypted-doc-bar">
                          <span><FileText className="w-4 h-4" aria-hidden="true" /> {decryptedFile.name} ({formatFileSize(decryptedFile.sizeBytes)})</span>
                        </div>
                        <pre className="ws-decrypted-doc-pre">{decryptedFile.textContent.slice(0, 6000)}</pre>
                      </div>
                    )}

                    {(previewKind === 'pdf' || previewKind === 'document') && (
                      <div className="ws-decrypted-doc-card">
                        <span className="ws-decrypted-doc-icon" aria-hidden="true">
                          <FileText className="w-6 h-6" />
                        </span>
                        <div className="ws-decrypted-doc-meta">
                          <strong>{decryptedFile.name}</strong>
                          <span>
                            {previewKind === 'pdf' ? 'Document PDF' : 'Document bureautique'} · {formatFileSize(decryptedFile.sizeBytes)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {(decryptedFile || decryptedCiphertext) && (
                  <div className="decrypted-file-actions">
                    {decryptedFile && (
                      <button type="button" className="secondary-action-button" onClick={() => setShowDecryptedPreview(true)}>
                        <Eye className="w-4 h-4" aria-hidden="true" />
                        <span>Aperçu du document</span>
                      </button>
                    )}
                    {decryptedFile && (
                      <a className="secondary-action-button" href={decryptedFile.url} download={decryptedFile.name}>
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>Télécharger le fichier</span>
                      </a>
                    )}
                    {decryptedCiphertext && (
                      <button
                        type="button"
                        className="secondary-action-button"
                        onClick={handleSaveToVault}
                        disabled={isSavingVaultEntry}
                      >
                        <Archive className="w-4 h-4" aria-hidden="true" />
                        <span>{isSavingVaultEntry ? 'Enregistrement…' : 'Enregistrer dans le coffre'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ONGLET CONTACTS */}
        {activeTab === 'contacts' && (
          <>
            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">01</span>
                <div className="ws-section-title-inline">
                  <span className="ws-section-heading-label">Ma clé publique VERROU</span>
                  {profil?.sasCode && <span className="ws-inline-meta">SAS {profil.sasCode}</span>}
                </div>
                <div className="share-actions">
                  <button type="button" onClick={() => copyToClipboard(publicCard)} className="share-action-button">
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>{copied ? 'Copié !' : 'Copier'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCardShare(value => !value)}
                    className={`share-action-button${showCardShare ? ' is-active' : ''}`}
                  >
                    <Share2 className="w-4 h-4" aria-hidden="true" />
                    <span>Partager</span>
                  </button>
                </div>
              </div>

              <div className={`ws-key-envelope-row${showPublicKey ? ' is-open' : ''}`}>
                <div className="ws-key-envelope-card">
                  <span className="ws-envelope-seal" aria-hidden="true">
                    {showPublicKey ? <MailOpen className="w-5 h-5" /> : <Mail className="w-5 h-5" />}
                  </span>
                  <div className="ws-envelope-body">
                    <div className="ws-envelope-title-row">
                      <strong>Enveloppe clé publique VERROU</strong>
                      <span className="ws-envelope-state">
                        {showPublicKey ? 'Ouverte' : 'Scellée'}
                      </span>
                    </div>
                    <small>
                      {showPublicKey
                        ? 'Votre carte publique VERROU est affichée ci-dessous.'
                        : 'Protégée à l’écran · Prête à copier ou partager.'}
                    </small>
                  </div>
                </div>

                <button
                  type="button"
                  className={`ws-btn-reveal-key${showPublicKey ? ' is-active' : ''}`}
                  onClick={() => setShowPublicKey(open => !open)}
                  aria-expanded={showPublicKey}
                >
                  {showPublicKey
                    ? <EyeOff className="w-4 h-4" aria-hidden="true" />
                    : <Eye className="w-4 h-4" aria-hidden="true" />}
                  <span>{showPublicKey ? 'Masquer la clé' : 'Voir la clé publique'}</span>
                </button>
              </div>

              {showPublicKey && (
                <div className="ws-envelope-drawer">
                  <textarea
                    readOnly
                    value={publicCard}
                    aria-label="Ma carte contact VERROU"
                    className="cyber-textarea mono"
                    rows={3}
                  />
                </div>
              )}

              <div className="ws-key-meta-row">
                {profil && <p className="fingerprint-line">Empreinte : {profil.empreinte}</p>}
                <button type="button" className="recovery-show-button" onClick={handleShowRecoveryCode}>
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Mon code de récupération</span>
                </button>
              </div>

              {showCardShare && (
                <ShareOptions
                  onWhatsApp={() => partagerWhatsApp(publicCard)}
                  onGmail={() => partagerGmail(publicCard, 'Ma carte contact VERROU')}
                />
              )}
            </div>

            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">02</span>
                <span className="ws-section-heading-label">Ajouter un correspondant</span>
              </div>

              <button
                type="button"
                className={`ws-add-contact-trigger${showAddContact ? ' is-open' : ''}`}
                aria-expanded={showAddContact}
                onClick={() => setShowAddContact(open => !open)}
              >
                <div className="ws-section-title">
                  <div className="ws-section-icon"><UserPlus className="w-5 h-5" aria-hidden="true" /></div>
                  <div>
                    <h3>Importer une carte contact</h3>
                    <p>Collez la carte VERROU-CARTE reçue pour valider votre correspondant</p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 ws-chev-muted" aria-hidden="true" />
              </button>

              {showAddContact && (
                <form onSubmit={handleAddContactSubmit} className="ws-contact-form">
                  <div className="ws-field-panel">
                    <label htmlFor="new-contact-name" className="ws-sub-label">Nom du contact (facultatif)</label>
                    <input
                      id="new-contact-name"
                      type="text"
                      placeholder="Ex. Aminata Ouédraogo"
                      value={contactName}
                      onChange={e => setContactName(e.target.value)}
                      className="cyber-input"
                    />
                  </div>
                  <div className="ws-field-panel">
                    <label htmlFor="new-contact-card" className="ws-sub-label">Carte VERROU-CARTE reçue</label>
                    <textarea
                      id="new-contact-card"
                      rows={3}
                      placeholder="Collez ici la carte VERROU-CARTE complète"
                      value={contactKey}
                      onChange={e => setContactKey(e.target.value)}
                      className="cyber-textarea mono"
                    />
                  </div>
                  {contactError && <p role="alert" className="auth-error">{contactError}</p>}
                  <button type="submit" className="ws-cta-capsule">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Enregistrer le contact</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              )}
            </div>

            <div className="ws-flow-section is-last">
              <div className="ws-section-header">
                <span className="ws-step-badge">03</span>
                <span className="ws-section-heading-label">Répertoire de confiance</span>
                <span className="ws-char-counter">{contacts.length} contact(s)</span>
              </div>

              {contacts.length === 0 ? (
                <div className="ws-empty-inline">
                  <Users className="w-5 h-5" aria-hidden="true" />
                  <p>Aucun correspondant validé pour le moment. Importez une carte VERROU-CARTE ci-dessus.</p>
                </div>
              ) : (
                <div className="ws-wa-directory">
                  <div className="ws-wa-search">
                    <Search className="w-4 h-4" aria-hidden="true" />
                    <input
                      type="search"
                      value={contactSearch}
                      onChange={e => setContactSearch(e.target.value)}
                      placeholder="Rechercher un contact ou un code SAS…"
                      aria-label="Rechercher un contact"
                    />
                  </div>

                  <div className="ws-wa-list">
                    {contacts
                      .filter(c => {
                        const q = contactSearch.trim().toLowerCase();
                        if (!q) return true;
                        return c.name.toLowerCase().includes(q) || c.sasCode.toLowerCase().includes(q);
                      })
                      .map(c => (
                        <div key={c.id} className="ws-wa-row">
                          <div className="ws-wa-avatar-wrap" aria-hidden="true">
                            <span className="ws-wa-avatar">
                              {c.name.trim().charAt(0).toUpperCase() || 'C'}
                            </span>
                            <span className="ws-wa-online-dot" />
                          </div>

                          <div className="ws-wa-body">
                            <div className="ws-wa-top-line">
                              <strong>{c.name}</strong>
                              <span className="ws-wa-sas-pill">SAS {c.sasCode}</span>
                            </div>
                            <div className="ws-wa-bottom-line">
                              <CheckCheck className="w-4 h-4 ws-wa-check" aria-hidden="true" />
                              <span className="ws-wa-fp">Empreinte vérifiée · {c.empreinte}</span>
                            </div>
                          </div>

                          <div className="ws-wa-actions">
                            <button
                              type="button"
                              className="ws-wa-chat-btn"
                              onClick={() => {
                                setSelectedRecipient(c.id);
                                clearCipherResult();
                                setActiveTab('chiffrer');
                              }}
                              title={`Chiffrer un message pour ${c.name}`}
                            >
                              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Chiffrer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setContacts(current => current.filter(i => i.id !== c.id))}
                              className="ws-icon-danger-btn"
                              aria-label={`Supprimer ${c.name}`}
                              title={`Supprimer ${c.name}`}
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* ONGLET COFFRE */}
        {activeTab === 'coffre' && (
          <>
            {vaultNotice && <p className="vault-notice" role="status">{vaultNotice}</p>}

            <div className="ws-flow-section is-last">
              <div className="ws-section-header">
                <span className="ws-step-badge">01</span>
                <span className="ws-section-heading-label">Archives chiffrées locales</span>
                <span className="ws-char-counter">{vaultEntries.length} élément(s)</span>
              </div>

              {vaultEntries.length === 0 ? (
                <div className="vault-empty-state">
                  <Archive className="w-10 h-10" aria-hidden="true" />
                  <p>Aucune archive chiffrée pour le moment.</p>
                  <span>Après un déchiffrement, enregistrez le cryptogramme pour le retrouver ici.</span>
                  <button
                    type="button"
                    className="ws-cta-capsule"
                    onClick={() => setActiveTab('dechiffrer')}
                  >
                    <Unlock className="w-4 h-4" aria-hidden="true" />
                    <span>Aller à Déchiffrer</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="vault-ledger-head" aria-hidden="true">
                    <span>Archive chiffrée</span>
                    <span>Actions</span>
                  </div>
                  <ul className="vault-entry-list">
                    {vaultEntries.map((entry, index) => (
                      <li key={entry.id} className="vault-entry">
                        <span className="vault-entry-index">{String(index + 1).padStart(2, '0')}</span>
                        <div className="vault-entry-body">
                          <strong>Archive chiffrée {index + 1}</strong>
                          <small>
                            VLK2 · {entry.ciphertext.length} caractères · {entry.ciphertext.slice(0, 10)}••••{entry.ciphertext.slice(-6)}
                          </small>
                        </div>
                        <div className="vault-entry-actions">
                          <button
                            type="button"
                            className="ws-inline-btn"
                            onClick={() => handleOpenVaultEntry(entry)}
                            aria-label={`Ouvrir l’archive chiffrée ${index + 1} dans Déchiffrer`}
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Ouvrir</span>
                          </button>
                          <button
                            type="button"
                            className="ws-inline-btn"
                            onClick={() => copyToClipboard(entry.ciphertext)}
                            aria-label={`Copier le cryptogramme de l’archive ${index + 1}`}
                          >
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copier</span>
                          </button>
                          <button
                            type="button"
                            className="ws-icon-danger-btn"
                            onClick={() => void handleDeleteVaultEntry(entry.id)}
                            aria-label={`Supprimer l’archive chiffrée ${index + 1}`}
                            title="Supprimer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </>
        )}

        {/* ONGLET PARAMÈTRES (PROFIL PHOTO + CONFIG) */}
        {activeTab === 'parametres' && (
          <>
            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">01</span>
                <span className="ws-section-heading-label">Photo & profil utilisateur</span>
              </div>

              <div className="ws-profile-photo-panel">
                <div className="ws-profile-avatar-frame">
                  {profilePhoto ? (
                    <img src={profilePhoto} alt={`Photo de ${sessionUsername}`} className="ws-profile-avatar-img" />
                  ) : (
                    <span className="ws-profile-avatar-fallback" aria-hidden="true">
                      {sessionUsername.trim().charAt(0).toUpperCase() || 'U'}
                    </span>
                  )}
                </div>

                <div className="ws-profile-photo-info">
                  <strong>{sessionUsername}</strong>
                  <span>{profil?.sasCode ? `Code de vérification SAS ${profil.sasCode}` : 'Identité locale active'}</span>
                  <div className="ws-profile-photo-actions">
                    <button
                      type="button"
                      className="ws-inline-btn"
                      onClick={() => profilePhotoInput.current?.click()}
                    >
                      <Camera className="w-4 h-4" aria-hidden="true" />
                      <span>{profilePhoto ? 'Modifier la photo' : 'Ajouter une photo'}</span>
                    </button>
                    {profilePhoto && (
                      <button
                        type="button"
                        className="ws-inline-btn is-danger"
                        onClick={handleRemoveProfilePhoto}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>Supprimer</span>
                      </button>
                    )}
                    <input
                      ref={profilePhotoInput}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      style={{ display: 'none' }}
                      onChange={handleProfilePhotoChange}
                    />
                  </div>
                  {profilePhotoNotice && (
                    <small className="ws-profile-photo-note" role="status">{profilePhotoNotice}</small>
                  )}
                </div>
              </div>

              <div className="ws-config-grid">
                <div className="ws-config-card">
                  <div className="ws-config-card-head">
                    <span className="ws-section-icon"><User className="w-5 h-5" aria-hidden="true" /></span>
                    <div>
                      <h3>Session locale</h3>
                      <p>Identifiant : <strong>{sessionUsername}</strong></p>
                    </div>
                  </div>
                  {profil?.sasCode && (
                    <span className="ws-contact-sas-badge">
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      SAS {profil.sasCode}
                    </span>
                  )}
                </div>

                <div className="ws-config-card">
                  <div className="ws-config-card-head">
                    <span className="ws-section-icon"><KeyRound className="w-5 h-5" aria-hidden="true" /></span>
                    <div>
                      <h3>Révocation & sauvegarde</h3>
                      <p>Conservez votre code hors ligne pour révoquer cette clé en cas de besoin.</p>
                    </div>
                  </div>
                  <button type="button" className="recovery-show-button" onClick={handleShowRecoveryCode}>
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Voir mon code de récupération</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="ws-flow-section is-last">
              <div className="ws-section-header">
                <span className="ws-step-badge">02</span>
                <span className="ws-section-heading-label">Modules à configurer</span>
              </div>

              <div className="ws-placeholder-note">
                <Settings className="w-5 h-5" aria-hidden="true" />
                <div>
                  <strong>Espace Paramètres prêt pour votre configuration</strong>
                  <p>
                    Vous pourrez y raccorder vos options de rotation de clé, délais de verrouillage et règles de registre.
                  </p>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ONGLET AIDE & SUPPORT (PRÊT À CONFIGURER) */}
        {activeTab === 'aide' && (
          <>
            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">01</span>
                <span className="ws-section-heading-label">Prise en main rapide</span>
              </div>

              <div className="ws-help-list">
                <div className="ws-help-item">
                  <span className="ws-step-badge">1</span>
                  <div>
                    <strong>Échangez et vérifiez les cartes VERROU</strong>
                    <p>Importez la carte de votre correspondant dans Contacts et comparez le code SAS.</p>
                  </div>
                </div>
                <div className="ws-help-item">
                  <span className="ws-step-badge">2</span>
                  <div>
                    <strong>Chiffrez et partagez en confiance</strong>
                    <p>Rédigez votre message ou joignez un document, puis exportez le fichier .vlk.</p>
                  </div>
                </div>
                <div className="ws-help-item">
                  <span className="ws-step-badge">3</span>
                  <div>
                    <strong>Archivez dans votre Coffre local</strong>
                    <p>Enregistrez vos cryptogrammes authentifiés pour les rouvrir ultérieurement.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="ws-flow-section is-last">
              <div className="ws-section-header">
                <span className="ws-step-badge">02</span>
                <span className="ws-section-heading-label">Canal d’assistance</span>
              </div>

              <div className="ws-placeholder-note">
                <HelpCircle className="w-5 h-5" aria-hidden="true" />
                <div>
                  <strong>Module Aide & Support prêt pour vos liens et FAQ</strong>
                  <p>
                    Ajoutez ici vos canaux d’assistance officiels, documentation interne et procédures de support.
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
        </WorkspaceTabShell>
      </main>

      <AppFooter />

      {showDecryptedPreview && decryptedFile && previewKind && (
        <div className="file-preview-backdrop" onClick={() => setShowDecryptedPreview(false)}>
          <section
            className="file-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="file-preview-title"
            onClick={event => event.stopPropagation()}
          >
            <header className="file-preview-header">
              <div>
                <h2 id="file-preview-title">Aperçu du fichier</h2>
                <p>{decryptedFile.name} · {formatFileSize(decryptedFile.sizeBytes)}</p>
              </div>
              <button
                type="button"
                className="file-preview-close"
                aria-label="Fermer l’aperçu"
                onClick={() => setShowDecryptedPreview(false)}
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
              <button type="button" className="secondary-action-button" onClick={() => setShowDecryptedPreview(false)}>
                Fermer
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
