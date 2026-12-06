import React, { useEffect, useRef, useState } from 'react';
import {
  Lock, Unlock, Users, Archive, Copy,
  UploadCloud, Share2, UserPlus, ChevronRight, ChevronDown, Download,
  ShieldCheck, Zap, LogOut, User,
  Eye, EyeOff, Trash2, X, Menu,
  CheckCircle2, Mail, MailOpen
} from 'lucide-react';
import { AppFooter, FasoLockLogo, ShareOptions } from './components/BrandChrome';
import { HomePage } from './components/HomePage';
import { WorkspaceTabShell } from './components/WorkspaceLayout';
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
  url: string;
}

function getPreviewKind(file: Pick<FichierPrevisualisable, 'name' | 'mimeType'>): 'pdf' | 'image' | null {
  if (file.mimeType === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (file.mimeType.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(file.name)) return 'image';
  return null;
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



/* =========================================================
   COMPOSANT PRINCIPAL
   ========================================================= */

export default function App() {
  const [isUnlocked,      setIsUnlocked]      = useState(false);
  const [showHome, setShowHome] = useState(true);
  const [showRecovery, setShowRecovery] = useState(false);
  const [activeTab,       setActiveTab]        = useState<'chiffrer'|'dechiffrer'|'contacts'|'coffre'>('chiffrer');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [sessionUsername, setSessionUsername]  = useState('');
  const [profil, setProfil] = useState<ProfilLocal | null>(null);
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
  const [showAddContact, setShowAddContact]  = useState(false);
  const [contactName,    setContactName]    = useState('');
  const [contactKey,     setContactKey]     = useState('');

  const [message,           setMessage]           = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState('');
  const [selectedSender, setSelectedSender] = useState('');
  const [attachedFile,      setAttachedFile]      = useState<File|null>(null);
  const [cipherOutput,      setCipherOutput]      = useState('');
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
    if (!isUnlocked || !identityFingerprint) return;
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
      if (decryptedFile) URL.revokeObjectURL(decryptedFile.url);
    };
  }, [decryptedFile]);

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

  const clearCipherResult = () => {
    setCipherOutput('');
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
    setCipherOutput('');
    setEncryptedAttachment(null);
    setShowCipherShare(false);
    setShowCiphertext(false);
    setDecryptedText(null);
    setDecryptedCiphertext('');
    setDecryptInput('');
    setDecryptedFile(null);
    setShowDecryptedPreview(false);
    setVaultEntries([]);
    setVaultNotice('');
    setRecoveryCode('');
    setRecoveryCodeInput('');
    setHasConfirmedRecoveryCode(false);
    setProfil(null);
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
      setMessage('');
      setAttachedFile(null);
      if (encryptedFileInput.current) encryptedFileInput.current.value = '';
      setEncryptedAttachment(attachedFile ? {
        name: attachedFile.name,
        url: URL.createObjectURL(new Blob([cipher], { type: 'text/plain' }))
      } : null);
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
      setDecryptionSource(text, 'Message collé. Cliquez sur « Déchiffrer le message ».');
    } catch {
      setClipboardNote('Impossible de lire le presse-papiers. Collez le message dans le champ ci-dessous.');
    }
  };

  const setDecryptionSource = (text: string, note: string) => {
    setDecryptInput(text);
    setDecryptedText(null);
    setDecryptedCiphertext('');
    setDecryptedFile(null);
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
      setDecryptionSource(text, 'Fichier .vlk chargé. Choisissez l’expéditeur puis cliquez sur « Déchiffrer ».');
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
        const fileBuffer = new ArrayBuffer(fichier.donnees.byteLength);
        new Uint8Array(fileBuffer).set(fichier.donnees);
        const url = URL.createObjectURL(new Blob([fileBuffer], { type: fichier.mimeType }));
        setDecryptedFile({ name: fichier.name, mimeType: fichier.mimeType, url });
        setDecryptedText(fichier.message || `Fichier déchiffré : ${fichier.name}`);
      } else {
        setDecryptedFile(null);
        setDecryptedText(new TextDecoder().decode(plain));
      }
      setClipboardNote('Message authentifié et déchiffré avec succès.');
    } catch (error) {
      setDecryptedFile(null);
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

      <main className="auth-viewport">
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
                value={loginUser}
                onChange={e => setLoginUser(e.target.value)}
                className="cyber-input"
                autoFocus
              />
              <label htmlFor="login-passphrase" className="auth-field-label">Mot de passe</label>
              <input
                id="login-passphrase"
                type="password"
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
                J’ai perdu mon nom ou mon mot de passe
              </button>
            </form>
            {recoveryNotice && <p className="recovery-notice" role="status">{recoveryNotice}</p>}
            <div className="auth-trust-row">
              <span><ShieldCheck className="w-4 h-4" aria-hidden="true" /> Clés locales</span>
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
      <header className={`ws-navbar${isMobileMenuOpen ? ' mobile-menu-open' : ''}`}>
        <div className="ws-navbar-inner">
          <FasoLockLogo inverted />

          <button
            type="button"
            className="mobile-nav-toggle"
            aria-label={isMobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={isMobileMenuOpen}
            aria-controls="workspace-tab-navigation"
            onClick={() => setIsMobileMenuOpen(open => !open)}
          >
            {isMobileMenuOpen ? <X className="w-4 h-4" aria-hidden="true" /> : <Menu className="w-4 h-4" aria-hidden="true" />}
            <span>{isMobileMenuOpen ? 'Fermer' : 'Menu'}</span>
          </button>

          <nav id="workspace-tab-navigation" className="ws-tabs" aria-label="Navigation de l’espace">
            {(['chiffrer', 'dechiffrer', 'contacts', 'coffre'] as const).map(tab => {
              const labels = {
                chiffrer: 'Chiffrer',
                dechiffrer: 'Déchiffrer',
                contacts: 'Contacts',
                coffre: 'Coffre'
              };
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab);
                    setIsMobileMenuOpen(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`ws-tab-btn${activeTab === tab ? ' active' : ''}`}
                  aria-current={activeTab === tab ? 'page' : undefined}
                >
                  <span>{labels[tab]}</span>
                </button>
              );
            })}
          </nav>

          <div className="ws-user-actions">
            <div className="ws-user-pill">
              <User className="w-4 h-4" aria-hidden="true" />
              <span>{sessionUsername}</span>
            </div>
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
                Ce code permet de révoquer cette identité si vous perdez votre nom ou votre mot de passe.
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

        {/* ONGLET CHIFFRER */}
        {activeTab === 'chiffrer' && (
          <WorkspaceTabShell
            tab="chiffrer"
            headerMeta={encryptCount > 0 ? `${encryptCount} message(s) chiffré(s)` : 'Prêt au chiffrement'}
            onNavigateTab={setActiveTab}
          >
            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">01</span>
                <label htmlFor="encrypt-message-input">Message confidentiel</label>
                <span className="ws-char-counter">{message.length}/1000</span>
              </div>
              <textarea
                id="encrypt-message-input"
                rows={4}
                value={message}
                onChange={e => { setMessage(e.target.value); clearCipherResult(); }}
                placeholder="Rédigez votre message confidentiel ici…"
                className="cyber-textarea"
              />
              <span className="ws-field-hint"></span>
            </div>

            <div className="ws-flow-section is-last">
              <div className="ws-section-header">
                <span className="ws-step-badge">02</span>
                <span className="ws-section-heading-label">Pièce jointe</span>
              </div>

              <div className="ws-fields-grid-2">
                <div className="ws-field-panel">
                  <div className="ws-field-panel-head">
                    <span className="ws-sub-label">Document joint</span>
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
                  <label className={`file-drop-zone${attachedFile ? ' has-file' : ''}`}>
                    <span className="ws-dropzone-badge" aria-hidden="true">
                      <UploadCloud className="w-4 h-4" />
                    </span>
                    <div className="file-drop-zone-copy">
                      <strong>
                        {attachedFile
                          ? `${attachedFile.name} (${(attachedFile.size / 1024).toFixed(0)} Ko)`
                          : 'Joindre un document'}
                      </strong>
                      <span>PDF, DOC, DOCX, JPG, PNG · Max 10 Mo</span>
                    </div>
                    <input
                      ref={encryptedFileInput}
                      type="file"
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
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
                </div>

                <div className="ws-field-panel">
                  <div className="ws-field-panel-head">
                    <label htmlFor="encrypt-recipient-select" className="ws-sub-label">
                      Destinataire associé à une clé publique
                    </label>
                    {contacts.length === 0 && (
                      <button
                        type="button"
                        className="ws-inline-btn"
                        onClick={() => setActiveTab('contacts')}
                      >
                        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Ajouter</span>
                      </button>
                    )}
                  </div>
                  <div className="ws-select-wrap">
                    <Users className="w-4 h-4 ws-select-icon" aria-hidden="true" />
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
                  <span className="ws-field-hint"></span>
                </div>
              </div>

              <div className="ws-action-row">
                <button type="button" onClick={handleEncrypt} className="fl-btn-primary ws-btn-compact">
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>Crypter votre message</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {cipherOutput && (
              <div className="cipher-result-surface">
                <div className="ws-result-top">
                  <span> Votre fichier crypté</span>
                  <div className="share-actions">
                    <button type="button" onClick={() => copyToClipboard(cipherOutput)} className="share-action-button">
                      <Copy className="w-4 h-4" aria-hidden="true" />
                      <span>{copied ? 'Copié !' : 'Copier'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCipherShare(value => !value)}
                      className={`share-action-button${showCipherShare ? ' is-active' : ''}`}
                    >
                      <Share2 className="w-4 h-4" aria-hidden="true" />
                      <span>Partager</span>
                    </button>
                  </div>
                </div>

                <div className={`sealed-cipher-panel${showCiphertext ? ' is-revealed' : ''}`}>
                  <div className="sealed-cipher-heading">
                    <span><Lock className="w-4 h-4" aria-hidden="true" /> Cryptogramme scellé</span>
                    <button type="button" className="reveal-cipher-button" onClick={() => setShowCiphertext(visible => !visible)}>
                      {showCiphertext ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                      <span>{showCiphertext ? 'Masquer' : 'Révéler'}</span>
                    </button>
                  </div>
                  <pre aria-label={showCiphertext ? 'Contenu chiffré' : 'Contenu chiffré masqué'}>
                    {showCiphertext ? cipherOutput : '••••••••••••••••••••••••••••••••'}
                  </pre>
                  {!showCiphertext && <p></p>}
                </div>

                {showCipherShare && (
                  <>
                    {encryptedAttachment && (
                      <p className="share-file-note">Téléchargez.</p>
                    )}
                    <ShareOptions
                      onWhatsApp={() => partagerWhatsApp(encryptedAttachment ? `Pièce jointe requise : ${encryptedAttachment.name}.vlk. Dans VERROU, importez ce fichier dans l’onglet Déchiffrer.` : cipherOutput)}
                      onGmail={() => partagerGmail(encryptedAttachment ? `Pièce jointe requise : ${encryptedAttachment.name}.vlk. Dans VERROU, importez ce fichier dans l’onglet Déchiffrer.` : cipherOutput, 'Message chiffré VERROU')}
                    />
                  </>
                )}

                {encryptedAttachment && (
                  <div className="ws-action-row">
                    <a href={encryptedAttachment.url} download={`${encryptedAttachment.name}.vlk`} className="secondary-action-button">
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>Télécharger le fichier chiffré (.vlk)</span>
                    </a>
                  </div>
                )}
              </div>
            )}
          </WorkspaceTabShell>
        )}

        {/* ONGLET DÉCHIFFRER */}
        {activeTab === 'dechiffrer' && (
          <WorkspaceTabShell
            tab="dechiffrer"
            headerMeta={decryptedText ? 'Contenu vérifié' : 'Signature Ed25519'}
            onNavigateTab={setActiveTab}
          >
            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">01</span>
                <label htmlFor="encrypted-message">Source cryptée</label>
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
                className={`file-drop-zone${isEncryptedFileDragging ? ' is-dragging' : ''}`}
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
                <span className="ws-dropzone-badge" aria-hidden="true">
                  <UploadCloud className="w-4 h-4" />
                </span>
                <div className="file-drop-zone-copy">
                  <strong>Importer un fichier chiffré (.vlk)</strong>
                  <span>Glissez-déposez ou parcourez depuis votre appareil</span>
                </div>
                <input type="file" accept=".vlk,.txt,text/plain" style={{ display: 'none' }} onChange={handleEncryptedFileChange} />
              </label>

              <div className="ws-or-divider" aria-hidden="true">
                <span>ou collez le cryptogramme</span>
              </div>

              <textarea
                id="encrypted-message"
                rows={4}
                value={decryptInput}
                onChange={e => setDecryptionSource(e.target.value, '')}
                placeholder="Collez ici le message cryptée"
                className="cyber-textarea mono"
                aria-label="Message chiffré à déchiffrer"
              />
            </div>

            <div className="ws-flow-section is-last">
              <div className="ws-section-header">
                <span className="ws-step-badge">02</span>
                <label htmlFor="message-sender">Expéditeur</label>
              </div>

              <div className="ws-inline-submit-row">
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

                <button type="button" onClick={handleDecrypt} className="fl-btn-primary ws-btn-compact">
                  <Unlock className="w-4 h-4" aria-hidden="true" />
                  <span>Décrypter votre message</span>
                </button>
              </div>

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
                {(decryptedFile || decryptedCiphertext) && (
                  <div className="decrypted-file-actions">
                    {decryptedFile && previewKind && (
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
                        <span>{isSavingVaultEntry ? 'Enregistrement…' : 'Sauvegarder dans le coffre'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </WorkspaceTabShell>
        )}

        {/* ONGLET CONTACTS */}
        {activeTab === 'contacts' && (
          <WorkspaceTabShell
            tab="contacts"
            headerMeta={`${contacts.length} contact(s)`}
            onNavigateTab={setActiveTab}
          >
            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">01</span>
                <div className="ws-section-title-inline">
                  <span className="ws-section-heading-label">Ma clé publique</span>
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
                      <strong>Enveloppe clé publique</strong>
                      <span className="ws-envelope-state">
                        {showPublicKey ? 'Ouverte' : 'Scellée'}
                      </span>
                    </div>
                    <small>
                      {showPublicKey
                        ? ''
                        : ''}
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
                  <span>{showPublicKey ? 'clé masquée' : 'Voir la clé publique'}</span>
                </button>
              </div>

              {showPublicKey && (
                <div className="ws-envelope-drawer">
                  <textarea
                    readOnly
                    value={publicCard}
                    aria-label="Ma carte contact"
                    className="cyber-textarea mono"
                    rows={3}
                  />
                </div>
              )}

              <div className="ws-key-meta-row">
                {profil && <p className="fingerprint-line">Mon Empreinte : {profil.empreinte}</p>}
                <button type="button" className="recovery-show-button" onClick={handleShowRecoveryCode}>
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Mon code de récupération</span>
                </button>
              </div>

              {showCardShare && (
                <ShareOptions
                  onWhatsApp={() => partagerWhatsApp(publicCard)}
                  onGmail={() => partagerGmail(publicCard, 'Ma carte contact')}
                />
              )}
            </div>

            <div className="ws-flow-section">
              <div className="ws-section-header">
                <span className="ws-step-badge">02</span>
                <span className="ws-section-heading-label">Sauvegarder un correspondant</span>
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
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 ws-chev-muted" aria-hidden="true" />
              </button>

              {showAddContact && (
                <form onSubmit={handleAddContactSubmit} className="ws-contact-form">
                  <div className="ws-field-panel">
                    <label htmlFor="new-contact-name" className="ws-sub-label">Nom & Prenom</label>
                    <input
                      id="new-contact-name"
                      type="text"
                      placeholder="ex : YAMEOGO Idrissa"
                      value={contactName}
                      onChange={e => setContactName(e.target.value)}
                      className="cyber-input"
                    />
                  </div>
                  <div className="ws-field-panel">
                    <label htmlFor="new-contact-card" className="ws-sub-label">Clé public reçue</label>
                    <textarea
                      id="new-contact-card"
                      rows={3}
                      placeholder="Collez ici la clé public"
                      value={contactKey}
                      onChange={e => setContactKey(e.target.value)}
                      className="cyber-textarea mono"
                    />
                  </div>
                  {contactError && <p role="alert" className="auth-error">{contactError}</p>}
                  <div className="ws-action-row">
                    <button type="submit" className="fl-btn-primary ws-btn-compact">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Enregistrer le contact</span>
                    </button>
                  </div>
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
                  <p>Aucun correspondant validé pour le moment. Importez une carte contact ci-dessus.</p>
                </div>
              ) : (
                <div className="ws-contact-list">
                  {contacts.map(c => (
                    <div key={c.id} className="ws-contact-item">
                      <span className="ws-contact-avatar" aria-hidden="true">
                        {c.name.trim().charAt(0).toUpperCase() || 'C'}
                      </span>
                      <div className="ws-contact-info">
                        <div className="ws-contact-meta">
                          <strong>{c.name}</strong>
                          <span aria-hidden="true">·</span>
                          <span className="ws-contact-sas">SAS {c.sasCode}</span>
                        </div>
                        <small className="ws-contact-fp">Empreinte du contact : {c.empreinte}</small>
                      </div>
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
                  ))}
                </div>
              )}
            </div>
          </WorkspaceTabShell>
        )}

        {/* ONGLET COFFRE */}
        {activeTab === 'coffre' && (
          <WorkspaceTabShell
            tab="coffre"
            headerMeta={`${vaultEntries.length} archive(s)`}
            onNavigateTab={setActiveTab}
          >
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
                    className="fl-btn-primary ws-btn-compact"
                    onClick={() => setActiveTab('dechiffrer')}
                  >
                    <Unlock className="w-4 h-4" aria-hidden="true" />
                    <span>Aller à Déchiffrer</span>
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
          </WorkspaceTabShell>
        )}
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
                <p>{decryptedFile.name}</p>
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
            <div className={`file-preview-content ${previewKind === 'image' ? 'image-preview' : 'pdf-preview'}`}>
              {previewKind === 'image'
                ? <img src={decryptedFile.url} alt={decryptedFile.name} />
                : <iframe src={decryptedFile.url} title={`Aperçu de ${decryptedFile.name}`} />}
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
