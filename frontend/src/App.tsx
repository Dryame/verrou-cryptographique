import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, ShieldAlert } from 'lucide-react';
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
import { DecryptPanel } from './components/DecryptPanel';
import { EncryptPanel } from './components/EncryptPanel';
import { HelpSupportPanel } from './components/HelpSupportPanel';
import { HomePage } from './components/HomePage';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SettingsPanel } from './components/SettingsPanel';
import { VaultPanel } from './components/VaultPanel';
import { DecryptedPreviewModal, RecoveryCodeDialog } from './components/WorkspaceDialogs';
import { WorkspaceTabShell, type WorkspaceTabId } from './components/WorkspaceLayout';
import { isVlk3Binary } from './crypto/vlkStream';
import type { SettingsSectionId } from './data/settingsStore';
import { useAuthSession } from './hooks/useAuthSession';
import { useContacts } from './hooks/useContacts';
import { useDecryptFlow } from './hooks/useDecryptFlow';
import { useEncryptFlow } from './hooks/useEncryptFlow';
import { useVault } from './hooks/useVault';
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
  const lockCleanupRef = useRef<() => void>(() => undefined);

  const navigateToTab = useCallback((nextTab: WorkspaceTabId) => {
    setActiveTab(nextTab);
    setIsSidebarOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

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
  const activateDecryptTab = useCallback(() => navigateToTab('dechiffrer'), [navigateToTab]);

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

  const { setShowHome } = auth;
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

  useEffect(() => {
    const consumeHashFragment = () => {
      const parsed = parseMagicFragment(window.location.hash);
      if (!parsed) return;
      clearMagicFragmentFromUrl();
      if (parsed.kind === 'invite') {
        setPendingInviteCard(parsed.cardText);
      } else {
        setPendingOpenCipher(parsed.cipherText);
      }
      setShowHome(false);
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
  }, [setShowHome]);

  useEffect(() => {
    const queue = (window as Window & { launchQueue?: LaunchQueueConsumerTarget }).launchQueue;
    if (!queue || typeof queue.setConsumer !== 'function') return;

    queue.setConsumer(async launchParams => {
      const handle = launchParams.files?.[0];
      if (!handle) return;
      try {
        const file = await handle.getFile();
        if (!file.name.toLowerCase().endsWith('.vlk')) {
          setClipboardNote('Seuls les fichiers protégés FASOLOCK peuvent être ouverts ici.');
          return;
        }
        const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
        if (isVlk3Binary(head)) {
          setPendingOpenFile(file);
          setShowHome(false);
          return;
        }
        const text = (await file.text()).trim();
        if (!text.startsWith('VLK3:') && !text.startsWith('VLK2:')) {
          setClipboardNote('Ce fichier ne contient pas une enveloppe FASOLOCK valide.');
          return;
        }
        setPendingOpenCipher(text);
        setShowHome(false);
      } catch {
        setClipboardNote('Impossible de lire le fichier sélectionné.');
      }
    });
  }, [setShowHome]);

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

  if (auth.showHome) {
    return (
      <>
        <HomePage onOpenLogin={auth.openSecureSpace} />
        <OfflineIndicator />
      </>
    );
  }

  if (!auth.isUnlocked) {
    const pendingNotice = pendingInviteCard
      ? 'Invitation contact reçue : déverrouillez votre espace pour vérifier le code personnel et confirmer l’ajout.'
      : pendingOpenCipher
        ? 'Message protégé reçu : déverrouillez votre espace pour authentifier l’expéditeur et consulter son contenu.'
        : undefined;

    return (
      <>
        <AuthSplitScreen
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
          onSubmitLogin={auth.handleLogin}
          onBackHome={() => auth.setShowHome(true)}
          isRestoringBackup={auth.isRestoringBackup}
          restoreProgress={auth.restoreProgress}
          onRestoreBackup={auth.handleRestoreFromBackup}
        />
        <OfflineIndicator />
      </>
    );
  }

  const headerMeta =
    activeTab === 'chiffrer'
      ? (encrypt.encryptCount > 0 ? `${encrypt.encryptCount} enveloppe(s) scellée(s)` : 'Protection locale active')
      : activeTab === 'dechiffrer'
        ? (decrypt.decryptedText ? 'Émetteur & récepteur vérifiés' : undefined)
        : activeTab === 'contacts'
          ? `${unblockedContacts.length} ${unblockedContacts.length > 1 ? 'contacts' : 'contact'}`
          : activeTab === 'parametres'
            ? activeDisplayName
            : activeTab === 'aide'
              ? 'FASOLOCK'
              : undefined;

  return (
    <div className="verrou-app">
      <main className="ws-main">
        <RecoveryCodeDialog
          recoveryCode={auth.recoveryCode}
          copied={copied}
          hasConfirmed={auth.hasConfirmedRecoveryCode}
          error={auth.recoveryError}
          onCopy={code => void copyToClipboard(code)}
          onToggleConfirmed={auth.setHasConfirmedRecoveryCode}
          onConfirm={auth.handleConfirmRecoveryCode}
        />

        <WorkspaceTabShell
          tab={activeTab}
          displayName={activeDisplayName}
          profilePhoto={auth.profilePhoto}
          headerMeta={headerMeta}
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
          onNavigateTab={navigateToTab}
          onOpenProfile={() => {
            setSettingsSection('profil');
            navigateToTab('parametres');
          }}
          onLogout={auth.handleLogout}
        >
          {auth.selfRegistryAlert && (
            <div className="fl-self-registry-banner" role="alert">
              <div className="fl-self-registry-copy">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                <span>{auth.selfRegistryAlert}</span>
              </div>
              <button type="button" className="fl-stream-cancel-btn" onClick={auth.handleLogout}>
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
              <button type="button" className="fl-stream-cancel-btn" onClick={auth.handleLogout}>
                Verrouiller immédiatement
              </button>
            </div>
          )}

          {contactsState.contactsLoadError && activeTab !== 'contacts' && (
            <p className="auth-error" role="alert">{contactsState.contactsLoadError}</p>
          )}

          <div key={activeTab} className="ws-tab-stage">
            {activeTab === 'chiffrer' && (
              <EncryptPanel
                activeDisplayName={activeDisplayName}
                unblockedContacts={unblockedContacts}
                selectedRecipient={encrypt.selectedRecipient}
                selectedRecipientContact={encrypt.selectedRecipientContact}
                onSelectRecipient={encrypt.setSelectedRecipient}
                encryptMode={encrypt.encryptMode}
                onChangeMode={encrypt.setEncryptMode}
                message={encrypt.message}
                onChangeMessage={encrypt.setMessage}
                attachedFile={encrypt.attachedFile}
                attachedPreviewUrl={encrypt.attachedPreviewUrl || null}
                attachedPreviewKind={encrypt.attachedPreviewKind}
                attachedTextContent={encrypt.attachedTextContent}
                fileInputRef={encrypt.encryptedFileInput}
                onFileDialogInteraction={auth.markFileDialogInteraction}
                onFileInputChange={encrypt.handleDraftFileInput}
                onClearAttachedFile={encrypt.clearAttachedFile}
                cipherOutput={encrypt.cipherOutput}
                encryptCount={encrypt.encryptCount}
                lastEncryptedContactName={encrypt.lastEncryptedMeta?.contactName}
                encryptedAttachment={encrypt.encryptedAttachment}
                isEncryptedFileEnvelope={encrypt.isEncryptedFileEnvelope}
                canNativeShareFile={encrypt.canNativeShareFile}
                onNativeShareFile={encrypt.handleNativeShareEncryptedFile}
                showCiphertext={encrypt.showCiphertext}
                onToggleCiphertext={() => encrypt.setShowCiphertext(visible => !visible)}
                onClearCipherResult={encrypt.clearCipherResult}
                onPerformEncrypt={encrypt.performEncrypt}
                cryptoProgress={cryptoProgress}
                onCancelProgress={cancelActiveCryptoOperation}
                clipboardNote={clipboardNote}
                copied={copied}
                onCopy={copyToClipboard}
                onShareWhatsApp={partagerWhatsApp}
                onShareGmail={partagerGmail}
                cipherArchived={encrypt.cipherArchived}
                isSavingVaultEntry={vault.isSavingVaultEntry}
                onSaveEncryptedToVault={encrypt.handleSaveEncryptedToVault}
                autoArchiveOnEncrypt={auth.settings.autoArchiveOnEncrypt}
                onConfirmContactVerified={id => contactsState.handleToggleContactVerified(id, true)}
                onOpenContacts={() => navigateToTab('contacts')}
              />
            )}

            {activeTab === 'dechiffrer' && (
              <DecryptPanel
                activeDisplayName={activeDisplayName}
                mySasCode={auth.profil?.sasCode ?? ''}
                decryptInput={decrypt.decryptInput}
                onChangeDecryptInput={value => decrypt.setDecryptionSource(value, '')}
                showManualDecryptInput={decrypt.showManualDecryptInput}
                onToggleManualInput={() => decrypt.setShowManualDecryptInput(prev => !prev)}
                isEncryptedFileDragging={decrypt.isEncryptedFileDragging}
                onDragStateChange={decrypt.setIsEncryptedFileDragging}
                onDropEncryptedFile={file => void decrypt.handleEncryptedFile(file)}
                onFileDialogInteraction={auth.markFileDialogInteraction}
                onEncryptedFileChange={decrypt.handleEncryptedFileChange}
                onPasteClipboard={decrypt.handlePasteClipboard}
                onDecrypt={decrypt.handleDecrypt}
                decryptedText={decrypt.decryptedText}
                lastDecryptedMeta={decrypt.lastDecryptedMeta}
                decryptedFile={decrypt.decryptedFile}
                previewKind={decrypt.previewKind}
                openPreviewAutomatically={auth.settings.openPreviewAutomatically}
                onOpenPreviewModal={() => decrypt.setShowDecryptedPreviewModal(true)}
                canArchiveDecryptedEntry={decrypt.canArchiveDecryptedEntry}
                decryptedArchived={decrypt.decryptedArchived}
                isSavingVaultEntry={vault.isSavingVaultEntry}
                onSaveToVault={decrypt.handleSaveToVault}
                cryptoProgress={cryptoProgress}
                onCancelProgress={cancelActiveCryptoOperation}
                clipboardNote={clipboardNote}
              />
            )}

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
                  navigateToTab('chiffrer');
                }}
              />
            )}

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
                onNavigateTab={navigateToTab}
              />
            )}

            {activeTab === 'parametres' && (
              <SettingsPanel
                activeSection={settingsSection}
                onSelectSection={section => {
                  setSettingsSection(section);
                  if (typeof window !== 'undefined' && window.innerWidth <= 960) {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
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
                recoveryCodeInput={auth.recoveryCodeInput}
                onRecoveryCodeInputChange={auth.setRecoveryCodeInput}
                recoveryError={auth.recoveryError}
                recoveryNotice={auth.recoveryNotice}
                isRevokingIdentity={auth.isRevokingIdentity}
                onRevokeIdentity={auth.handleRevokeIdentity}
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

            {activeTab === 'aide' && <HelpSupportPanel onNavigateTab={navigateToTab} />}
          </div>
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
            navigateToTab('contacts');
          }}
          onDone={() => setPendingInviteCard(null)}
        />
      )}

      <DecryptedPreviewModal
        isOpen={decrypt.showDecryptedPreviewModal}
        file={decrypt.decryptedFile}
        previewKind={decrypt.previewKind}
        onClose={() => decrypt.setShowDecryptedPreviewModal(false)}
      />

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
