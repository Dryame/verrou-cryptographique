import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  KeyRound,
  Lock,
  Maximize2,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  UploadCloud,
  User,
  Users,
  X
} from 'lucide-react';
import { AuthSplitScreen } from './components/AuthSplitScreen';
import {
  IdentityRotationModal,
  MnemonicPromptModal,
  RecoveryKitModal
} from './components/BackupRecoveryModal';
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
import { isVlk3Binary } from './crypto/vlkStream';
import type { SettingsSectionId } from './data/settingsStore';
import { useAuthSession } from './hooks/useAuthSession';
import { useContacts } from './hooks/useContacts';
import { useDecryptFlow } from './hooks/useDecryptFlow';
import { useEncryptFlow } from './hooks/useEncryptFlow';
import { useVault } from './hooks/useVault';
import { formatFileSize, sanitizeDownloadFilename } from './utils/filePreview';
import { clearMagicFragmentFromUrl, createInviteUrl, parseMagicFragment } from './utils/magicLinks';

interface LaunchFileHandle {
  getFile: () => Promise<File>;
}

interface LaunchParamsPayload {
  files?: readonly LaunchFileHandle[];
}

interface LaunchQueueConsumerTarget {
  setConsumer: (consumer: (params: LaunchParamsPayload) => void | Promise<void>) => void;
}

function shortFingerprint(fingerprint?: string): string {
  if (!fingerprint) return '';
  return `${fingerprint.slice(0, 8)}…${fingerprint.slice(-6)}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('chiffrer');
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('profil');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [clipboardNote, setClipboardNote] = useState('');
  const [copied, setCopied] = useState(false);

  const [pendingInviteCard, setPendingInviteCard] = useState<string | null>(null);
  const [pendingOpenCipher, setPendingOpenCipher] = useState<string | null>(null);
  const [pendingOpenFile, setPendingOpenFile] = useState<File | null>(null);
  const [showMyQrModal, setShowMyQrModal] = useState(false);
  const [showScanQrModal, setShowScanQrModal] = useState(false);
  const [mnemonicPromptMode, setMnemonicPromptMode] = useState<'export_file' | 'upload_remote' | null>(null);
  const [showRotationModal, setShowRotationModal] = useState(false);

  const [cryptoProgress, setCryptoProgress] = useState<{ percent: number; stage: string } | null>(null);
  const cryptoAbortRef = useRef<AbortController | null>(null);
  const recipientSelectRef = useRef<HTMLSelectElement | null>(null);
  const lockCleanupRef = useRef<() => void>(() => undefined);

  const cancelActiveCryptoOperation = useCallback(() => {
    if (cryptoAbortRef.current) {
      cryptoAbortRef.current.abort();
      cryptoAbortRef.current = null;
    }
    setCryptoProgress(null);
  }, []);

  const startCryptoOperation = useCallback((initialProgress: { percent: number; stage: string }) => {
    cancelActiveCryptoOperation();
    const controller = new AbortController();
    cryptoAbortRef.current = controller;
    setCryptoProgress(initialProgress);
    return controller;
  }, [cancelActiveCryptoOperation]);

  const clearCryptoController = useCallback((controller: AbortController) => {
    if (cryptoAbortRef.current === controller) {
      cryptoAbortRef.current = null;
    }
  }, []);

  const auth = useAuthSession({
    onBeforeLock: () => lockCleanupRef.current()
  });

  const activeDisplayName = auth.settings.displayName.trim() || auth.sessionUsername;

  const vault = useVault({
    isUnlocked: auth.isUnlocked,
    profil: auth.profil,
    activeDisplayName
  });

  const encryptRef = useRef<{
    setSelectedRecipient: (id: string) => void;
    clearCipherResult: () => void;
  } | null>(null);

  const contactsState = useContacts({
    isUnlocked: auth.isUnlocked,
    profil: auth.profil,
    onContactsMutated: fingerprint => {
      void vault.refreshStorageDiagnostics(fingerprint);
    },
    onContactAdded: savedContact => {
      encryptRef.current?.setSelectedRecipient(savedContact.id);
      encryptRef.current?.clearCipherResult();
    }
  });

  const blockedFingerprintsSet = useMemo(
    () => new Set(auth.settings.blockedContactFingerprints),
    [auth.settings.blockedContactFingerprints]
  );

  const unblockedContacts = useMemo(
    () => contactsState.contacts.filter(contact => !blockedFingerprintsSet.has(contact.empreinte)),
    [blockedFingerprintsSet, contactsState.contacts]
  );

  const encrypt = useEncryptFlow({
    profil: auth.profil,
    activeDisplayName,
    unblockedContacts,
    settings: auth.settings,
    persistToVault: vault.persistToVault,
    setVaultNotice: vault.setVaultNotice,
    setIsSavingVaultEntry: vault.setIsSavingVaultEntry,
    setClipboardNote,
    onStartCryptoOperation: startCryptoOperation,
    onUpdateCryptoProgress: setCryptoProgress,
    onClearCryptoController: clearCryptoController
  });

  useEffect(() => {
    encryptRef.current = {
      setSelectedRecipient: encrypt.setSelectedRecipient,
      clearCipherResult: encrypt.clearCipherResult
    };
  }, [encrypt.clearCipherResult, encrypt.setSelectedRecipient]);

  const clearPendingOpenCipher = useCallback(() => setPendingOpenCipher(null), []);
  const clearPendingOpenFile = useCallback(() => setPendingOpenFile(null), []);
  const activateDecryptTab = useCallback(() => setActiveTab('dechiffrer'), []);

  const decrypt = useDecryptFlow({
    isUnlocked: auth.isUnlocked,
    profil: auth.profil,
    activeDisplayName,
    contacts: contactsState.contacts,
    contactsLoadedForFingerprint: contactsState.contactsLoadedForFingerprint,
    blockedFingerprintsSet,
    recoveryCode: auth.recoveryCode,
    settings: auth.settings,
    pendingOpenCipher,
    pendingOpenFile,
    clearPendingOpenCipher,
    clearPendingOpenFile,
    onActivateDecryptTab: activateDecryptTab,
    persistToVault: vault.persistToVault,
    setVaultNotice: vault.setVaultNotice,
    setIsSavingVaultEntry: vault.setIsSavingVaultEntry,
    setClipboardNote,
    onStartCryptoOperation: startCryptoOperation,
    onUpdateCryptoProgress: setCryptoProgress,
    onClearCryptoController: clearCryptoController
  });

  const { setShowRecovery, setShowHome } = auth;
  const { resetContactsState } = contactsState;
  const { resetVaultState } = vault;
  const { resetEncryptState } = encrypt;
  const { resetDecryptState } = decrypt;

  useEffect(() => {
    lockCleanupRef.current = () => {
      cancelActiveCryptoOperation();
      resetContactsState();
      resetVaultState();
      resetEncryptState();
      resetDecryptState();
      setClipboardNote('');
      setShowMyQrModal(false);
      setShowScanQrModal(false);
      setMnemonicPromptMode(null);
      setShowRotationModal(false);
      setPendingInviteCard(null);
      setPendingOpenCipher(null);
      setPendingOpenFile(null);
      setIsSidebarOpen(false);
    };
  }, [
    cancelActiveCryptoOperation,
    resetContactsState,
    resetDecryptState,
    resetEncryptState,
    resetVaultState
  ]);

  // Magic-link URL fragment listener (#invite / #open)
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

    let active = true;
    queueMicrotask(() => {
      if (active) consumeHashFragment();
    });
    window.addEventListener('hashchange', consumeHashFragment);
    return () => {
      active = false;
      window.removeEventListener('hashchange', consumeHashFragment);
    };
  }, [setShowHome, setShowRecovery]);

  // PWA File Handling API (.vlk)
  useEffect(() => {
    const queue = (window as Window & { launchQueue?: LaunchQueueConsumerTarget }).launchQueue;
    if (!queue || typeof queue.setConsumer !== 'function') return;

    queue.setConsumer(async launchParams => {
      const handle = launchParams.files?.[0];
      if (!handle) return;
      try {
        const file = await handle.getFile();
        if (!file.name.toLowerCase().endsWith('.vlk')) {
          setClipboardNote('Seuls les fichiers chiffrés .vlk peuvent être ouverts dans FASOLOCK.');
          return;
        }
        const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
        if (isVlk3Binary(head)) {
          setPendingOpenFile(file);
          setShowRecovery(false);
          setShowHome(false);
          return;
        }
        const text = (await file.text()).trim();
        if (!text.startsWith('VLK3:') && !text.startsWith('VLK2:')) {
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
  }, [setShowHome, setShowRecovery]);

  const inviteUrl = useMemo(() => {
    if (!auth.publicCard) return '';
    try {
      return createInviteUrl(auth.publicCard);
    } catch {
      return '';
    }
  }, [auth.publicCard]);

  const copyToClipboard = useCallback(async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setClipboardNote('Impossible de copier dans le presse-papiers.');
    }
  }, []);

  const partagerWhatsApp = useCallback((texte: string) => {
    window.open(`https://wa.me/?text=${encodeURIComponent(texte)}`, '_blank', 'noopener,noreferrer');
  }, []);

  const partagerGmail = useCallback((texte: string, sujet: string) => {
    const url = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(sujet)}&body=${encodeURIComponent(texte)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }, []);

  /* ---- ÉCRAN ACCUEIL / CONNEXION ---- */
  if (auth.showHome) {
    return (
      <>
        <HomePage onOpenLogin={auth.openSecureSpace} onOpenRecovery={auth.openRecoverySpace} />
        <OfflineIndicator />
      </>
    );
  }

  if (!auth.isUnlocked) {
    const pendingNotice = pendingInviteCard
      ? 'Invitation contact reçue : déverrouillez votre espace pour vérifier le code SAS et confirmer l’ajout.'
      : pendingOpenCipher
        ? 'Enveloppe chiffrée reçue : déverrouillez votre espace pour authentifier l’expéditeur et lire son contenu.'
        : undefined;

    return (
      <>
        <AuthSplitScreen
          showRecovery={auth.showRecovery}
          authMode={auth.authMode}
          onAuthModeChange={mode => {
            auth.setAuthMode(mode);
            auth.setLoginError('');
            auth.setLoginPassConfirm('');
          }}
          loginUser={auth.loginUser}
          onLoginUserChange={auth.setLoginUser}
          loginPass={auth.loginPass}
          onLoginPassChange={auth.setLoginPass}
          loginPassConfirm={auth.loginPassConfirm}
          onLoginPassConfirmChange={auth.setLoginPassConfirm}
          rememberUser={auth.rememberUser}
          onRememberUserChange={auth.handleRememberUserChange}
          loginError={auth.loginError}
          pendingNotice={pendingNotice}
          recoveryNotice={auth.recoveryNotice}
          recoveryCodeInput={auth.recoveryCodeInput}
          onRecoveryCodeInputChange={auth.setRecoveryCodeInput}
          recoveryError={auth.recoveryError}
          isRevokingIdentity={auth.isRevokingIdentity}
          onSubmitLogin={auth.handleLogin}
          onOpenRecovery={auth.openRecoverySpace}
          onCloseRecovery={() => {
            auth.setShowRecovery(false);
            auth.setRecoveryCodeInput('');
            auth.setRecoveryError('');
          }}
          onRevokeIdentity={auth.handleRevokeIdentity}
          onBackHome={() => {
            auth.setShowRecovery(false);
            auth.setRecoveryCodeInput('');
            auth.setRecoveryError('');
            auth.setShowHome(true);
          }}
          isRestoringBackup={auth.isRestoringBackup}
          restoreProgress={auth.restoreProgress}
          onRestoreBackup={auth.handleRestoreFromBackup}
        />
        <OfflineIndicator />
      </>
    );
  }

  const selectedRecipientContact = encrypt.selectedRecipientContact;
  const needsOutOfBandVerify = Boolean(selectedRecipientContact && !encrypt.isRecipientVerified);

  /* ---- ÉCRAN PRINCIPAL (CONNECTÉ) ---- */
  return (
    <div className="verrou-app">
      <main className="ws-main">
        {auth.recoveryCode && (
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
                      onClick={() => void copyToClipboard(auth.recoveryCode)}
                    >
                      {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{copied ? 'Copié !' : 'Copier'}</span>
                    </button>
                  </div>
                  <code className="recovery-code-value">{auth.recoveryCode}</code>
                </div>

                <div className="recovery-offline-banner">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <p>
                    Notez ce code hors ligne ou conservez-le dans un gestionnaire sécurisé. Il n’est jamais transmis en clair ni exporté sur le réseau.
                  </p>
                </div>

                <label className={`recovery-confirm-label${auth.hasConfirmedRecoveryCode ? ' is-checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={auth.hasConfirmedRecoveryCode}
                    onChange={event => auth.setHasConfirmedRecoveryCode(event.target.checked)}
                  />
                  <span>J’ai enregistré cette clé hors ligne et je comprends qu’elle sert uniquement à la révocation.</span>
                </label>

                {auth.recoveryError && <p className="recovery-error" role="alert">{auth.recoveryError}</p>}

                <button
                  type="button"
                  className="recovery-submit-btn"
                  disabled={!auth.hasConfirmedRecoveryCode}
                  onClick={auth.handleConfirmRecoveryCode}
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
          profilePhoto={auth.profilePhoto}
          headerMeta={
            activeTab === 'chiffrer'
              ? (encrypt.encryptCount > 0 ? `${encrypt.encryptCount} enveloppe(s) scellée(s)` : 'Signature numérique active')
              : activeTab === 'dechiffrer'
                ? (decrypt.decryptedText ? 'Émetteur & récepteur vérifiés' : undefined)
                : activeTab === 'contacts'
                  ? `${unblockedContacts.length} ${unblockedContacts.length > 1 ? 'contacts' : 'contact'}`
                  : activeTab === 'parametres'
                    ? activeDisplayName
                    : activeTab === 'aide'
                      ? 'FASOLOCK'
                      : undefined
          }
          headerAction={
            activeTab === 'coffre' ? (
              <button type="button" className="ws-export-btn" onClick={vault.handleExportVault}>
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
          onLogout={auth.handleLogout}
        >
          {auth.selfRegistryAlert && (
            <div className="fl-self-registry-banner" role="alert">
              <div className="fl-self-registry-copy">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                <span>{auth.selfRegistryAlert}</span>
              </div>
              <button
                type="button"
                className="fl-stream-cancel-btn"
                onClick={auth.handleLogout}
              >
                Verrouiller immédiatement
              </button>
            </div>
          )}

          {auth.anchorAlert && (
            <div className="fl-self-registry-banner fl-anchor-alert-banner" role="alert">
              <div className="fl-self-registry-copy">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                <span>{auth.anchorAlert}</span>
              </div>
              <button
                type="button"
                className="fl-stream-cancel-btn"
                onClick={auth.handleLogout}
              >
                Verrouiller immédiatement
              </button>
            </div>
          )}

          {contactsState.contactsLoadError && activeTab !== 'contacts' && (
            <p className="auth-error" role="alert">
              {contactsState.contactsLoadError}
            </p>
          )}

          {/* ONGLET CHIFFRER */}
          {activeTab === 'chiffrer' && (
            <div className="ws-tab-grid ws-tab-grid--encrypt">
              <div className="fl-encrypt-left-col">
                <div className="ws-tab-card fl-encrypt-main-card">
                  <div className="ws-form-flow">
                    <div className="ws-flow-section">
                      <div className="ws-section-header">
                        <span className="ws-step-badge">1</span>
                        <label htmlFor="encrypt-recipient-select">Choisir le destinataire &amp; le type</label>
                      </div>

                      {unblockedContacts.length > 0 && (
                        <div className="fl-quick-recipients" role="group" aria-label="Sélection rapide du destinataire">
                          {unblockedContacts.slice(0, 4).map(contact => {
                            const isActive = encrypt.selectedRecipient === contact.id;
                            return (
                              <button
                                key={contact.id}
                                type="button"
                                onClick={() => {
                                  encrypt.setSelectedRecipient(contact.id);
                                  encrypt.clearCipherResult();
                                }}
                                className={`fl-quick-chip${isActive ? ' is-selected' : ''}`}
                              >
                                <Users className="w-3.5 h-3.5 fl-quick-chip-icon" aria-hidden="true" />
                                <span>{contact.name}</span>
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => recipientSelectRef.current?.focus()}
                            className="fl-quick-chip fl-quick-chip-other"
                          >
                            <User className="w-3.5 h-3.5 fl-quick-chip-icon" aria-hidden="true" />
                            <span>Autre contact</span>
                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}

                      <div className="ws-select-wrap">
                        <User className="w-4 h-4 ws-select-icon" aria-hidden="true" />
                        <select
                          ref={recipientSelectRef}
                          id="encrypt-recipient-select"
                          value={encrypt.selectedRecipient}
                          onChange={e => {
                            encrypt.setSelectedRecipient(e.target.value);
                            encrypt.clearCipherResult();
                          }}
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

                      {needsOutOfBandVerify && selectedRecipientContact && (
                        <div className="fl-oob-warning-box" role="alert">
                          <div className="fl-oob-warning-head">
                            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                            <span>Vérification hors-bande requise avant le premier envoi à {selectedRecipientContact.name}</span>
                          </div>
                          <p>
                            Comparez ce code SAS de sécurité par téléphone ou en personne avec votre correspondant avant de lui chiffrer des données :
                          </p>
                          <code className="fl-oob-sas-code">{selectedRecipientContact.sasCode}</code>
                          <div className="fl-oob-actions">
                            <button
                              type="button"
                              className="secondary-action-button"
                              onClick={() => void contactsState.handleToggleContactVerified(selectedRecipientContact.id, true)}
                            >
                              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                              <span>Confirmer le code SAS hors-bande</span>
                            </button>
                            <button
                              type="button"
                              className="secondary-action-button"
                              onClick={() => setActiveTab('contacts')}
                            >
                              <span>Voir dans Contacts</span>
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="fl-type-selector-grid" role="group" aria-label="Type de contenu à chiffrer">
                        <button
                          type="button"
                          onClick={() => {
                            encrypt.setEncryptMode('message');
                            encrypt.clearAttachedFile();
                            encrypt.clearCipherResult();
                          }}
                          className={`fl-type-card${encrypt.encryptMode === 'message' ? ' is-active' : ''}`}
                          aria-pressed={encrypt.encryptMode === 'message'}
                        >
                          <span className="fl-type-card-check" aria-hidden="true">
                            {encrypt.encryptMode === 'message' && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <span className="fl-type-card-icon" aria-hidden="true">
                            <MessageSquare className="w-5 h-5" />
                          </span>
                          <strong>Message</strong>
                          <span>Texte à chiffrer</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            encrypt.setEncryptMode('file');
                            encrypt.clearCipherResult();
                          }}
                          className={`fl-type-card${encrypt.encryptMode === 'file' ? ' is-active' : ''}`}
                          aria-pressed={encrypt.encryptMode === 'file'}
                        >
                          <span className="fl-type-card-check" aria-hidden="true">
                            {encrypt.encryptMode === 'file' && <Check className="w-3.5 h-3.5" />}
                          </span>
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
                      </div>

                      {encrypt.encryptMode === 'file' && (
                        <>
                          <label className={`ws-dropzone-centered is-compact${encrypt.attachedFile ? ' has-file' : ''}`}>
                            <span className="ws-dropzone-centered-icon" aria-hidden="true">
                              <UploadCloud className="w-6 h-6" />
                            </span>
                            <strong>Glissez-déposez votre fichier ici</strong>
                            <span>ou cliquez pour parcourir – fichiers acceptés :</span>
                            <div className="fl-format-list" aria-hidden="true">
                              <span>PDF</span>
                              <span>DOC</span>
                              <span>DOCX</span>
                              <span>TXT</span>
                              <span>JPG</span>
                              <span>PNG</span>
                            </div>
                            <input
                              ref={encrypt.encryptedFileInput}
                              type="file"
                              accept=".pdf,.doc,.docx,.txt,.csv,.json,.jpg,.jpeg,.png,.webp,.gif"
                              className="fl-hidden-input"
                              onClick={auth.markFileDialogInteraction}
                              onChange={encrypt.handleDraftFileInput}
                            />
                          </label>

                          {encrypt.attachedFile && (
                            <div className="fl-attached-file-pill">
                              <span className="fl-attached-file-badge" aria-hidden="true">
                                <FileText className="w-4 h-4" />
                              </span>
                              <div className="fl-attached-file-meta">
                                <strong>{encrypt.attachedFile.name}</strong>
                                <span>{formatFileSize(encrypt.attachedFile.size)}</span>
                              </div>
                              <button
                                type="button"
                                className="fl-attached-file-remove"
                                onClick={() => {
                                  encrypt.clearAttachedFile();
                                  encrypt.clearCipherResult();
                                }}
                                aria-label="Retirer le fichier joint"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </>
                      )}

                      <div className="ws-message-box">
                        <span className="ws-message-box-icon" aria-hidden="true">
                          <MessageSquare className="w-4 h-4" />
                        </span>
                        <textarea
                          id="encrypt-message-input"
                          rows={encrypt.encryptMode === 'file' ? 2 : 5}
                          maxLength={1000}
                          value={encrypt.message}
                          onChange={e => {
                            encrypt.setMessage(e.target.value);
                            encrypt.clearCipherResult();
                          }}
                          placeholder={
                            encrypt.encryptMode === 'file'
                              ? 'Note accompagnant le fichier (facultatif)…'
                              : 'Tapez votre message ici…'
                          }
                          className="ws-message-textarea"
                        />
                        <span className="ws-char-counter-inside">{encrypt.message.length}/1000</span>
                      </div>

                      {cryptoProgress && activeTab === 'chiffrer' && (
                        <div className="fl-stream-progress-card" role="status" aria-live="polite">
                          <div className="fl-stream-progress-head">
                            <span>{cryptoProgress.stage} ({cryptoProgress.percent} %)</span>
                            <button
                              type="button"
                              className="fl-stream-cancel-btn"
                              onClick={cancelActiveCryptoOperation}
                            >
                              Annuler
                            </button>
                          </div>
                          <progress
                            className="fl-stream-progress-bar"
                            value={cryptoProgress.percent}
                            max={100}
                          />
                        </div>
                      )}

                      {clipboardNote && (
                        <p className="ws-status-note" role="status">{clipboardNote}</p>
                      )}
                    </div>
                  </div>

                  <div className="fl-encrypt-card-footer">
                    <button
                      type="button"
                      disabled={Boolean(cryptoProgress) || needsOutOfBandVerify}
                      onClick={() => void encrypt.performEncrypt()}
                      className="ws-cta-capsule is-hero fl-encrypt-main-cta"
                    >
                      <Lock className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {cryptoProgress
                          ? 'Chiffrement en cours…'
                          : needsOutOfBandVerify
                            ? 'Confirmez le code SAS d’abord'
                            : 'Chiffrer maintenant'}
                      </span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              <EncryptionPreviewStudio
                senderName={activeDisplayName}
                recipientName={encrypt.lastEncryptedMeta?.contactName || selectedRecipientContact?.name}
                draftMessage={encrypt.message}
                attachedFile={encrypt.attachedFile}
                attachedPreviewUrl={encrypt.attachedPreviewUrl || null}
                attachedKind={encrypt.attachedPreviewKind}
                attachedTextContent={encrypt.attachedTextContent}
                cipherOutput={encrypt.cipherOutput}
                encryptCount={encrypt.encryptCount}
                encryptedAttachment={encrypt.encryptedAttachment}
                isFileEnvelope={encrypt.isEncryptedFileEnvelope}
                canNativeShareFile={encrypt.canNativeShareFile}
                onNativeShareFile={() => void encrypt.handleNativeShareEncryptedFile()}
                showCiphertext={encrypt.showCiphertext}
                onToggleCiphertext={() => encrypt.setShowCiphertext(visible => !visible)}
                copied={copied}
                onCopy={copyToClipboard}
                onShareWhatsApp={partagerWhatsApp}
                onShareGmail={partagerGmail}
                cipherArchived={encrypt.cipherArchived}
                isSavingVaultEntry={vault.isSavingVaultEntry}
                onSaveEncryptedToVault={encrypt.handleSaveEncryptedToVault}
                autoArchiveOnEncrypt={auth.settings.autoArchiveOnEncrypt}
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
                        onClick={decrypt.handlePasteClipboard}
                        className="ws-inline-btn"
                        title="Coller et déchiffrer automatiquement"
                      >
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Coller</span>
                      </button>
                    </div>

                    <label
                      className={`ws-dropzone-centered fl-decrypt-dropzone${decrypt.isEncryptedFileDragging ? ' is-dragging' : ''}`}
                      onDragOver={event => {
                        event.preventDefault();
                        decrypt.setIsEncryptedFileDragging(true);
                      }}
                      onDragLeave={event => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                          decrypt.setIsEncryptedFileDragging(false);
                        }
                      }}
                      onDrop={event => {
                        event.preventDefault();
                        decrypt.setIsEncryptedFileDragging(false);
                        void decrypt.handleEncryptedFile(event.dataTransfer.files[0]);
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
                      <input
                        type="file"
                        accept=".vlk,.txt,text/plain"
                        className="fl-hidden-input"
                        onClick={auth.markFileDialogInteraction}
                        onChange={decrypt.handleEncryptedFileChange}
                      />
                    </label>

                    <button
                      type="button"
                      className="fl-decrypt-manual-toggle"
                      aria-expanded={decrypt.showManualDecryptInput || Boolean(decrypt.decryptInput.trim())}
                      onClick={() => decrypt.setShowManualDecryptInput(prev => !prev)}
                    >
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {decrypt.showManualDecryptInput || decrypt.decryptInput.trim()
                          ? 'Masquer la saisie manuelle'
                          : 'Ou coller un texte manuellement'}
                      </span>
                    </button>

                    {(decrypt.showManualDecryptInput || Boolean(decrypt.decryptInput.trim())) && (
                      <>
                        <div className="ws-message-box is-compact">
                          <span className="ws-message-box-icon" aria-hidden="true">
                            <KeyRound className="w-4 h-4" />
                          </span>
                          <textarea
                            id="encrypted-message"
                            rows={2}
                            value={decrypt.decryptInput}
                            onChange={e => decrypt.setDecryptionSource(e.target.value, '')}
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
                          onClick={decrypt.handleDecrypt}
                          className={`fl-decrypt-mint-btn${decrypt.decryptInput.trim() ? ' is-ready' : ''}`}
                        >
                          <Eye className="w-4 h-4" aria-hidden="true" />
                          <span>Décrypter et afficher</span>
                        </button>
                      </>
                    )}

                    {cryptoProgress && activeTab === 'dechiffrer' && (
                      <div className="fl-stream-progress-card" role="status" aria-live="polite">
                        <div className="fl-stream-progress-head">
                          <span>{cryptoProgress.stage} ({cryptoProgress.percent} %)</span>
                          <button
                            type="button"
                            className="fl-stream-cancel-btn"
                            onClick={cancelActiveCryptoOperation}
                          >
                            Annuler
                          </button>
                        </div>
                        <progress
                          className="fl-stream-progress-bar"
                          value={cryptoProgress.percent}
                          max={100}
                        />
                      </div>
                    )}

                    {clipboardNote && (
                      <p className="ws-status-note" role="status">{clipboardNote}</p>
                    )}
                  </div>
                </div>
              </div>

              {!decrypt.decryptedText ? (
                <aside className="ws-tab-card fl-decrypt-showcase" aria-label="Accès sécurisé">
                  <header className="ws-tab-card-head">
                    <span className="ws-tab-card-icon" aria-hidden="true">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    <div className="ws-tab-card-title">
                      <h3>Lecture vérifiée</h3>
                      <p>Contrôle d’intégrité et déchiffrement local</p>
                    </div>
                  </header>
                  <div className="fl-decrypt-showcase-visual">
                    <DecryptPadlockArtwork className="fl-decrypt-showcase-svg" />
                  </div>
                  <div className="fl-decrypt-assurance-line">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Authenticité émetteur vérifiée avant ouverture</span>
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
                        {decrypt.lastDecryptedMeta?.routeBoundInSignature
                          ? 'Identités émetteur et récepteur authentifiées'
                          : 'Signature de l’émetteur vérifiée sur votre session'}
                      </p>
                    </div>
                    <span className="ws-tab-pill is-ok">Authentifié</span>
                  </header>

                  <div className="ws-tab-card-body">
                    <div className="fl-decrypted-reader">
                      {decrypt.lastDecryptedMeta && (
                        <div className="fl-auth-route-card" aria-label="Identifiants authentifiés">
                          <div className="fl-auth-party">
                            <span className="fl-auth-role">Émetteur vérifié</span>
                            <strong>{decrypt.lastDecryptedMeta.contactName}</strong>
                            <small className="fl-auth-meta-mono">
                              SAS {decrypt.lastDecryptedMeta.contactSas || '—'} · {shortFingerprint(decrypt.lastDecryptedMeta.contactFingerprint)}
                            </small>
                          </div>
                          <ChevronRight className="w-4 h-4 fl-auth-arrow" aria-hidden="true" />
                          <div className="fl-auth-party">
                            <span className="fl-auth-role">Récepteur vérifié</span>
                            <strong>{decrypt.lastDecryptedMeta.recipientName || activeDisplayName}</strong>
                            <small className="fl-auth-meta-mono">
                              SAS {decrypt.lastDecryptedMeta.recipientSas || auth.profil?.sasCode || '—'} · {shortFingerprint(decrypt.lastDecryptedMeta.recipientFingerprint || auth.profil?.empreinte)}
                            </small>
                          </div>
                        </div>
                      )}

                      <p className="authenticated-result-text">{decrypt.decryptedText}</p>

                      {decrypt.decryptedFile && decrypt.previewKind && auth.settings.openPreviewAutomatically && (
                        <div className="fl-inline-doc-preview">
                          {decrypt.previewKind === 'image' && (
                            <button
                              type="button"
                              className="ws-studio-image-btn is-compact"
                              onClick={() => decrypt.setShowDecryptedPreviewModal(true)}
                              title="Agrandir en plein écran"
                            >
                              <img src={decrypt.decryptedFile.url} alt={decrypt.decryptedFile.name} />
                            </button>
                          )}

                          {decrypt.previewKind === 'text' && decrypt.decryptedFile.textContent && (
                            <pre className="ws-preview-sheet-text">{decrypt.decryptedFile.textContent.slice(0, 8000)}</pre>
                          )}

                          {(decrypt.previewKind === 'document' || decrypt.previewKind === 'pdf') && (
                            <div className="ws-decrypted-doc-card is-compact-banner">
                              <span className="ws-decrypted-doc-icon" aria-hidden="true">
                                <FileText className="w-5 h-5" />
                              </span>
                              <div className="ws-decrypted-doc-meta">
                                <strong>{decrypt.decryptedFile.name}</strong>
                                <span>{formatFileSize(decrypt.decryptedFile.sizeBytes)} · Fichier vérifié prêt au téléchargement sécurisé</span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="decrypted-file-actions">
                        {decrypt.decryptedFile && (decrypt.previewKind === 'image' || decrypt.previewKind === 'text') && (
                          <button
                            type="button"
                            className="secondary-action-button"
                            onClick={() => decrypt.setShowDecryptedPreviewModal(true)}
                          >
                            <Maximize2 className="w-4 h-4" aria-hidden="true" />
                            <span>Plein écran</span>
                          </button>
                        )}
                        {decrypt.decryptedFile && (
                          <a
                            className="secondary-action-button"
                            href={decrypt.decryptedFile.url}
                            download={sanitizeDownloadFilename(decrypt.decryptedFile.name)}
                          >
                            <Download className="w-4 h-4" aria-hidden="true" />
                            <span>Télécharger ({formatFileSize(decrypt.decryptedFile.sizeBytes)})</span>
                          </a>
                        )}
                        {decrypt.canArchiveDecryptedEntry && !decrypt.decryptedArchived && (
                          <button
                            type="button"
                            className="secondary-action-button"
                            onClick={decrypt.handleSaveToVault}
                            disabled={vault.isSavingVaultEntry}
                          >
                            <Archive className="w-4 h-4" aria-hidden="true" />
                            <span>{vault.isSavingVaultEntry ? 'Archivage…' : 'Archiver'}</span>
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
              contacts={contactsState.contacts}
              vaultEntries={vault.vaultEntries}
              blockedFingerprints={auth.settings.blockedContactFingerprints}
              compactLists={auth.settings.compactLists}
              contactsError={contactsState.contactsLoadError}
              onAddContact={contactsState.handleAddContact}
              onToggleContactVerified={contactsState.handleToggleContactVerified}
              onOpenMyQr={() => setShowMyQrModal(true)}
              onOpenScanQr={() => setShowScanQrModal(true)}
              onOpenVaultEntry={decrypt.handleOpenVaultEntry}
              onQuickCompose={(contactId, mode) => {
                encrypt.setSelectedRecipient(contactId);
                encrypt.setEncryptMode(mode);
                encrypt.clearCipherResult();
                setActiveTab('chiffrer');
              }}
            />
          )}

          {/* ONGLET COFFRE */}
          {activeTab === 'coffre' && (
            <VaultPanel
              entries={vault.vaultEntries}
              notice={vault.vaultNotice}
              autoArchiveOnDecrypt={auth.settings.autoArchiveOnDecrypt}
              autoArchiveOnEncrypt={auth.settings.autoArchiveOnEncrypt}
              compactLists={auth.settings.compactLists}
              onOpenEntry={decrypt.handleOpenVaultEntry}
              onCopyCiphertext={copyToClipboard}
              onDeleteEntry={vault.handleDeleteVaultEntry}
              onNavigateTab={setActiveTab}
            />
          )}

          {/* ONGLET PARAMÈTRES */}
          {activeTab === 'parametres' && (
            <SettingsPanel
              activeSection={settingsSection}
              onSelectSection={setSettingsSection}
              sessionUsername={auth.sessionUsername}
              profil={auth.profil}
              profilePhoto={auth.profilePhoto}
              profilePhotoNotice={auth.profilePhotoNotice}
              profilePhotoInput={auth.profilePhotoInput}
              onProfilePhotoChange={auth.handleProfilePhotoChange}
              onRemoveProfilePhoto={auth.handleRemoveProfilePhoto}
              publicCard={auth.publicCard}
              inviteUrl={inviteUrl}
              copied={copied}
              onCopy={copyToClipboard}
              onShareWhatsApp={partagerWhatsApp}
              onShareGmail={partagerGmail}
              onShowRecoveryCode={auth.handleShowRecoveryCode}
              onOpenMyQr={() => setShowMyQrModal(true)}
              settings={auth.settings}
              onUpdateSettings={auth.handleUpdateSettings}
              contacts={contactsState.contacts}
              onLockNow={auth.handleLogout}
              storageDiagnostics={vault.storageDiagnostics}
              onRefreshStorageDiagnostics={() =>
                auth.profil ? vault.refreshStorageDiagnostics(auth.profil.empreinte) : Promise.resolve()
              }
              onRequestStoragePersist={vault.handleRequestStoragePersist}
              backupMeta={auth.backupMeta}
              isBackupBusy={auth.isBackupBusy}
              backupNotice={auth.backupNotice}
              backupError={auth.backupError}
              onGenerateKit={auth.handleGenerateNewRecoveryKit}
              onRequestExportVlkBackup={() => {
                auth.setBackupError('');
                setMnemonicPromptMode('export_file');
              }}
              onRequestUploadRemoteBackup={() => {
                auth.setBackupError('');
                setMnemonicPromptMode('upload_remote');
              }}
              onVerifyKitDryRun={auth.handleVerifyKitDryRun}
              onOpenRotationModal={() => {
                auth.setRotationError('');
                auth.setRotationResult(null);
                setShowRotationModal(true);
              }}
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
        sasCode={auth.profil?.sasCode ?? ''}
        publicCard={auth.publicCard}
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

      {!auth.recoveryCode && (
        <InviteConfirmModal
          pendingCardText={pendingInviteCard}
          myInviteUrl={inviteUrl}
          myDisplayName={activeDisplayName}
          mySasCode={auth.profil?.sasCode ?? ''}
          copied={copied}
          onCopy={copyToClipboard}
          onShareWhatsApp={partagerWhatsApp}
          onShareGmail={partagerGmail}
          onCancel={() => setPendingInviteCard(null)}
          onConfirmAdd={async (customName, cardText) => {
            await contactsState.handleAddContact(customName, cardText);
            setActiveTab('contacts');
          }}
          onDone={() => setPendingInviteCard(null)}
        />
      )}

      {decrypt.showDecryptedPreviewModal && decrypt.decryptedFile && decrypt.previewKind && (
        <div className="file-preview-backdrop" onClick={() => decrypt.setShowDecryptedPreviewModal(false)}>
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
                <p>{decrypt.decryptedFile.name} · {formatFileSize(decrypt.decryptedFile.sizeBytes)}</p>
              </div>
              <button
                type="button"
                className="file-preview-close"
                aria-label="Fermer l’aperçu"
                onClick={() => decrypt.setShowDecryptedPreviewModal(false)}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </header>
            <div className={`file-preview-content ${decrypt.previewKind}-preview`}>
              {decrypt.previewKind === 'image' && (
                <img src={decrypt.decryptedFile.url} alt={decrypt.decryptedFile.name} />
              )}
              {decrypt.previewKind === 'text' && (
                <pre className="ws-decrypted-doc-pre is-modal">
                  {decrypt.decryptedFile.textContent ?? ''}
                </pre>
              )}
              {(decrypt.previewKind === 'document' || decrypt.previewKind === 'pdf') && (
                <div className="ws-preview-fallback">
                  <FileText className="w-12 h-12" aria-hidden="true" />
                  <strong>{decrypt.decryptedFile.name}</strong>
                  <p>
                    Ce fichier a été authentifié et déchiffré ({formatFileSize(decrypt.decryptedFile.sizeBytes)}). Par mesure de sécurité, téléchargez-le pour l’ouvrir avec votre application dédiée.
                  </p>
                </div>
              )}
            </div>
            <div className="file-preview-actions">
              <a
                className="secondary-action-button"
                href={decrypt.decryptedFile.url}
                download={sanitizeDownloadFilename(decrypt.decryptedFile.name)}
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Télécharger le fichier</span>
              </a>
              <button
                type="button"
                className="secondary-action-button"
                onClick={() => decrypt.setShowDecryptedPreviewModal(false)}
              >
                Fermer
              </button>
            </div>
          </section>
        </div>
      )}

      <RecoveryKitModal
        isOpen={Boolean(auth.activeGeneratedKit && auth.profil)}
        kit={auth.activeGeneratedKit}
        identityFingerprint={auth.profil?.empreinte ?? ''}
        onConfirmed={() => {
          if (auth.profil) {
            void auth.refreshBackupMeta(auth.profil.empreinte);
          }
        }}
        onClose={() => auth.setActiveGeneratedKit(null)}
        onExportBackupWithMnemonic={auth.handleExportVlkBackupWithMnemonic}
        onUploadRemoteBackupWithMnemonic={auth.handleUploadRemoteBackupWithMnemonic}
        isBusy={auth.isBackupBusy}
        progress={auth.backupProgress}
      />

      <MnemonicPromptModal
        isOpen={Boolean(mnemonicPromptMode)}
        mode={mnemonicPromptMode}
        isBusy={auth.isBackupBusy}
        progress={auth.backupProgress}
        error={auth.backupError}
        onSubmit={async mnemonic => {
          if (mnemonicPromptMode === 'export_file') {
            await auth.handleExportVlkBackupWithMnemonic(mnemonic);
          } else if (mnemonicPromptMode === 'upload_remote') {
            await auth.handleUploadRemoteBackupWithMnemonic(mnemonic);
          }
          setMnemonicPromptMode(null);
        }}
        onClose={() => {
          auth.setBackupError('');
          setMnemonicPromptMode(null);
        }}
      />

      <IdentityRotationModal
        isOpen={showRotationModal}
        isBusy={auth.isBackupBusy}
        error={auth.rotationError}
        result={auth.rotationResult}
        onExecuteRotation={auth.handleExecuteIdentityRotation}
        onCopyText={text => {
          void copyToClipboard(text);
        }}
        onClose={() => {
          auth.setRotationError('');
          auth.setRotationResult(null);
          setShowRotationModal(false);
        }}
      />
    </div>
  );
}
