import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AuthScreenMode } from '../components/AuthSplitScreen';
import {
  restoreFromRemoteBackupServer,
  syncAndCheckManifestAnchor,
  uploadEncryptedBackupToServer
} from '../crypto/backupRegistry';
import {
  createVlkBackupBlob,
  restoreFromVlkBackupFile,
  rotateCompromisedIdentity,
  type BackupProgressInfo,
  type IdentityRotationResult,
  type RestoredBackupResult
} from '../crypto/backupService';
import {
  creerCarteContact,
  creerCodeRecuperation,
  type ProfilLocal
} from '../crypto/cryptoService';
import {
  authentifierIdentite,
  confirmerSauvegardeCodeRecuperation,
  creerIdentiteLocale,
  supprimerIdentiteLocaleParEmpreinte,
  verifierIdentiteLocaleExiste,
  verrouillerSession
} from '../crypto/identityStore';
import {
  generateRecoveryKit,
  readNonSecretBackupProfileMeta,
  verifyKitDryRun,
  type GeneratedRecoveryKit,
  type NonSecretBackupProfileMeta
} from '../crypto/recoveryKit';
import {
  enregistrerIdentite,
  revoquerIdentite,
  verifierPropreIdentiteRegistre
} from '../crypto/recoveryRegistry';
import { broadcastTabEvent, subscribeTabEvents } from '../crypto/tabCoordination';
import {
  enrollPasskeyPrfForUser,
  getStoredPasskeyPrfForUser,
  isWebAuthnPrfEnvironmentSupported,
  removePasskeyPrfForUser,
  unlockWithPasskeyPrf
} from '../crypto/webauthnPrf';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  loadWorkspaceSettings,
  saveWorkspaceSettings,
  type WorkspaceUserSettings
} from '../data/settingsStore';
import { sanitizeUiErrorMessage } from '../utils/uiMessages';

const PROFILE_PHOTO_KEY_PREFIX = 'fasolock_profile_photo_';
const REMEMBERED_USER_KEY = 'fasolock_remembered_user';
const HIDDEN_AUTOLOCK_GRACE_MS = 15_000;
const SELF_MONITOR_INTERVAL_MS = 5 * 60 * 1000;

export function loadRememberedUsername(): string {
  try {
    return localStorage.getItem(REMEMBERED_USER_KEY) || '';
  } catch {
    return '';
  }
}

function resizeProfilePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Ce fichier image ne peut pas être affiché.'));
    };
    img.onload = () => {
      try {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Traitement d’image indisponible sur cet appareil.'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.src = objectUrl;
  });
}

interface UseAuthSessionOptions {
  onBeforeLock?: () => void;
  onAfterUnlockSuccess?: () => void;
}

export function useAuthSession(options: UseAuthSessionOptions = {}) {
  const { onBeforeLock, onAfterUnlockSuccess } = options;

  const [isUnlocked, setIsUnlocked] = useState(false);
  const [showHome, setShowHome] = useState(true);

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
  const [selfRegistryAlert, setSelfRegistryAlert] = useState<string | null>(null);
  const [anchorAlert, setAnchorAlert] = useState<string | null>(null);

  // Phase 4 state: kit 24 mots, sauvegarde & rotation
  const [backupMeta, setBackupMeta] = useState<NonSecretBackupProfileMeta | null>(null);
  const [activeGeneratedKit, setActiveGeneratedKit] = useState<GeneratedRecoveryKit | null>(null);
  const [isBackupBusy, setIsBackupBusy] = useState(false);
  const [backupProgress, setBackupProgress] = useState<BackupProgressInfo | null>(null);
  const [backupNotice, setBackupNotice] = useState('');
  const [backupError, setBackupError] = useState('');
  const [restoreProgress, setRestoreProgress] = useState<BackupProgressInfo | null>(null);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [rotationResult, setRotationResult] = useState<IdentityRotationResult | null>(null);
  const [rotationError, setRotationError] = useState('');

  // Phase 3 state: WebAuthn PRF Passkey
  const [passkeySupported] = useState<boolean>(() => isWebAuthnPrfEnvironmentSupported());
  const [passkeyEnrolled, setPasskeyEnrolled] = useState(false);
  const [isPasskeyBusy, setIsPasskeyBusy] = useState(false);
  const [passkeyNotice, setPasskeyNotice] = useState('');
  const [passkeyError, setPasskeyError] = useState('');

  const fileDialogGuardUntilRef = useRef<number>(0);

  const markFileDialogInteraction = useCallback(() => {
    fileDialogGuardUntilRef.current = Date.now() + 30_000;
  }, []);

  const refreshBackupMeta = useCallback(async (empreinte: string) => {
    try {
      const meta = await readNonSecretBackupProfileMeta(empreinte);
      setBackupMeta(meta);
    } catch {
      setBackupMeta(null);
    }
  }, []);

  const performLocalLock = useCallback((shouldBroadcast: boolean) => {
    onBeforeLock?.();
    const currentFingerprint = profil?.empreinte;
    if (activeGeneratedKit) {
      activeGeneratedKit.wipe();
      setActiveGeneratedKit(null);
    }
    if (rotationResult?.newKit) {
      rotationResult.newKit.wipe();
      setRotationResult(null);
    }
    verrouillerSession();
    setIsUnlocked(false);
    setLoginUser(rememberUser ? loadRememberedUsername() : '');
    setLoginPass('');
    setLoginPassConfirm('');
    setAuthMode('login');
    setProfilePhoto(null);
    setProfilePhotoNotice('');
    setRecoveryCode('');
    setRecoveryCodeInput('');
    setHasConfirmedRecoveryCode(false);
    setSelfRegistryAlert(null);
    setAnchorAlert(null);
    setBackupMeta(null);
    setBackupNotice('');
    setBackupError('');
    setBackupProgress(null);
    setRotationError('');
    setPasskeyEnrolled(false);
    setIsPasskeyBusy(false);
    setPasskeyNotice('');
    setPasskeyError('');
    setProfil(null);
    setPublicCard('');
    setSessionUsername('');
    setSettings(DEFAULT_WORKSPACE_SETTINGS);
    setShowHome(true);
    if (shouldBroadcast) {
      broadcastTabEvent({ type: 'SESSION_LOCKED', fingerprint: currentFingerprint });
    }
  }, [activeGeneratedKit, onBeforeLock, profil?.empreinte, rememberUser, rotationResult]);

  const handleLogout = useCallback(() => {
    performLocalLock(true);
  }, [performLocalLock]);

  const runSecurityAndAnchorChecks = useCallback(async (targetProfil: ProfilLocal) => {
    const [regResult, anchorResult] = await Promise.all([
      verifierPropreIdentiteRegistre(targetProfil),
      syncAndCheckManifestAnchor({ profil: targetProfil })
    ]);

    if (regResult.status === 'revoked' || regResult.status === 'mismatch_or_missing') {
      setSelfRegistryAlert(
        'Anomalie détectée sur cet accès. Verrouillez immédiatement votre session par précaution.'
      );
    } else if (regResult.status === 'ok') {
      setSelfRegistryAlert(null);
    }

    if (anchorResult.status === 'rollback_detected') {
      setAnchorAlert(
        'Anomalie de cohérence détectée sur votre coffre local. Verrouillez immédiatement votre session par précaution.'
      );
    } else if (anchorResult.status === 'ok') {
      setAnchorAlert(null);
    }
  }, []);

  // Multi-tab SESSION_LOCKED listener
  useEffect(() => {
    if (!isUnlocked) return;
    return subscribeTabEvents(event => {
      if (event.type === 'SESSION_LOCKED') {
        performLocalLock(false);
      }
    });
  }, [isUnlocked, performLocalLock]);

  // Inactivity timer
  useEffect(() => {
    if (!isUnlocked || !settings.autoLockMinutes) return;
    let timerId: number | undefined;
    const resetTimer = () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        performLocalLock(true);
      }, settings.autoLockMinutes * 60 * 1000);
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    events.forEach(evt => window.addEventListener(evt, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      events.forEach(evt => window.removeEventListener(evt, resetTimer));
    };
  }, [isUnlocked, settings.autoLockMinutes, performLocalLock]);

  // Tab hide (visibilitychange) + pagehide wipe/lock
  useEffect(() => {
    if (!isUnlocked) return;
    let hiddenTimerId: number | undefined;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (!settings.autoLockOnHidden) return;
        if (Date.now() < fileDialogGuardUntilRef.current) return;
        if (hiddenTimerId !== undefined) window.clearTimeout(hiddenTimerId);
        hiddenTimerId = window.setTimeout(() => {
          if (document.hidden && Date.now() >= fileDialogGuardUntilRef.current) {
            performLocalLock(true);
          }
        }, HIDDEN_AUTOLOCK_GRACE_MS);
      } else {
        if (hiddenTimerId !== undefined) {
          window.clearTimeout(hiddenTimerId);
          hiddenTimerId = undefined;
        }
        if (profil) {
          void runSecurityAndAnchorChecks(profil);
        }
      }
    };

    const handlePageHide = () => {
      verrouillerSession();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      if (hiddenTimerId !== undefined) window.clearTimeout(hiddenTimerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [isUnlocked, settings.autoLockOnHidden, profil, performLocalLock, runSecurityAndAnchorChecks]);

  // Periodic H-6 + H-7 monitoring while unlocked
  useEffect(() => {
    if (!isUnlocked || !profil) return;
    const intervalId = window.setInterval(() => {
      void runSecurityAndAnchorChecks(profil);
    }, SELF_MONITOR_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [isUnlocked, profil, runSecurityAndAnchorChecks]);

  const handleUpdateSettings = useCallback((patch: Partial<WorkspaceUserSettings>) => {
    setSettings(previous => {
      const next = { ...previous, ...patch };
      if (profil?.empreinte) {
        saveWorkspaceSettings(profil.empreinte, next);
      }
      return next;
    });
  }, [profil?.empreinte]);

  const handleProfilePhotoChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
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
  }, [profil]);

  const handleRemoveProfilePhoto = useCallback(() => {
    if (!profil) return;
    try {
      localStorage.removeItem(`${PROFILE_PHOTO_KEY_PREFIX}${profil.empreinte}`);
    } catch {
      // Ignore storage error
    }
    setProfilePhoto(null);
    setProfilePhotoNotice('Photo de profil supprimée.');
  }, [profil]);

  const activateUnlockedSession = useCallback(async (
    identity: ProfilLocal,
    optionsUnlock?: { recoveryCode?: string; settings?: WorkspaceUserSettings; photo?: string | null }
  ) => {
    try {
      if (rememberUser) {
        localStorage.setItem(REMEMBERED_USER_KEY, identity.prenom);
      } else {
        localStorage.removeItem(REMEMBERED_USER_KEY);
      }
    } catch {
      // Ignore storage error
    }

    const loadedSettings = optionsUnlock?.settings ?? loadWorkspaceSettings(identity.empreinte);
    let loadedPhoto: string | null = optionsUnlock?.photo ?? null;
    if (loadedPhoto === null) {
      try {
        loadedPhoto = localStorage.getItem(`${PROFILE_PHOTO_KEY_PREFIX}${identity.empreinte}`) || null;
      } catch {
        loadedPhoto = null;
      }
    }

    setSettings(loadedSettings);
    setProfilePhoto(loadedPhoto);
    setProfil(identity);
    setPublicCard(await creerCarteContact(identity));
    setSessionUsername(identity.prenom);
    setLoginPass('');
    setLoginPassConfirm('');
    setAuthMode('login');
    setRecoveryCode(optionsUnlock?.recoveryCode ?? '');
    setHasConfirmedRecoveryCode(!optionsUnlock?.recoveryCode);
    setRecoveryError('');
    setRecoveryNotice('');
    setProfilePhotoNotice('');
    setSelfRegistryAlert(null);
    setAnchorAlert(null);
    setBackupNotice('');
    setBackupError('');
    setPasskeyEnrolled(Boolean(getStoredPasskeyPrfForUser(identity.prenom)));
    setPasskeyNotice('');
    setPasskeyError('');
    setIsUnlocked(true);
    setShowHome(false);
    setLoginError('');
    onAfterUnlockSuccess?.();
    await refreshBackupMeta(identity.empreinte);
    void runSecurityAndAnchorChecks(identity);
  }, [onAfterUnlockSuccess, refreshBackupMeta, rememberUser, runSecurityAndAnchorChecks]);

  const handleLogin = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    const username = loginUser.trim();
    if (!username || !loginPass.trim()) {
      setLoginError('Veuillez renseigner votre nom d’utilisateur et votre phrase secrète.');
      return;
    }
    if (authMode === 'register') {
      if (loginPass.length < 12) {
        setLoginError('La phrase secrète doit contenir au moins 12 caractères.');
        return;
      }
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
      const loaded =
        authMode === 'register'
          ? await creerIdentiteLocale(username, loginPass)
          : await authentifierIdentite(username, loginPass);
      const identity = loaded.profil;
      if (authMode === 'register') {
        createdEmpreinteOnRegister = identity.empreinte;
        await enregistrerIdentite(identity);
        createdEmpreinteOnRegister = null;
      }
      await activateUnlockedSession(identity, {
        recoveryCode: loaded.codeRecuperation
      });
    } catch (error) {
      if (createdEmpreinteOnRegister) {
        verrouillerSession();
        await supprimerIdentiteLocaleParEmpreinte(createdEmpreinteOnRegister);
      }
      setLoginError(sanitizeUiErrorMessage(error, 'Impossible de déverrouiller votre accès.'));
    }
  }, [activateUnlockedSession, authMode, loginPass, loginPassConfirm, loginUser]);

  const canUnlockWithPasskey =
    passkeySupported &&
    authMode === 'login' &&
    Boolean(loginUser.trim()) &&
    Boolean(getStoredPasskeyPrfForUser(loginUser));

  const handlePasskeyLogin = useCallback(async () => {
    const username = loginUser.trim();
    if (!username) {
      setLoginError('Renseignez votre nom d’utilisateur pour déverrouiller avec votre Passkey.');
      return;
    }
    setLoginError('');
    setIsPasskeyBusy(true);
    let unlockedSecret = '';
    try {
      const secretPayload = await unlockWithPasskeyPrf(username);
      unlockedSecret = secretPayload.passphrase;
      const loaded = await authentifierIdentite(secretPayload.username, unlockedSecret);
      await activateUnlockedSession(loaded.profil, {
        recoveryCode: loaded.codeRecuperation
      });
    } catch (error) {
      setLoginError(
        sanitizeUiErrorMessage(
          error,
          'Déverrouillage Passkey impossible. Utilisez votre phrase secrète.'
        )
      );
    } finally {
      unlockedSecret = '';
      setIsPasskeyBusy(false);
    }
  }, [activateUnlockedSession, loginUser]);

  const handleEnrollPasskey = useCallback(async (currentPassphrase: string) => {
    if (!profil || !sessionUsername) return;
    if (!currentPassphrase.trim()) {
      setPasskeyError('Confirmez votre phrase secrète actuelle pour activer la Passkey.');
      throw new Error('Phrase secrète manquante.');
    }
    setIsPasskeyBusy(true);
    setPasskeyNotice('');
    setPasskeyError('');
    try {
      const verified = await authentifierIdentite(sessionUsername, currentPassphrase);
      if (verified.profil.empreinte.toLowerCase() !== profil.empreinte.toLowerCase()) {
        throw new Error('Identité incohérente lors de la vérification locale.');
      }
      await enrollPasskeyPrfForUser({
        username: sessionUsername,
        empreinte: profil.empreinte,
        passphrase: currentPassphrase
      });
      setPasskeyEnrolled(true);
      setPasskeyNotice('Passkey locale (WebAuthn PRF) activée sur cet appareil.');
    } catch (error) {
      const msg = sanitizeUiErrorMessage(
        error,
        'Impossible d’activer la Passkey sur ce navigateur.'
      );
      setPasskeyError(msg);
      throw error;
    } finally {
      setIsPasskeyBusy(false);
    }
  }, [profil, sessionUsername]);

  const handleRemovePasskey = useCallback(() => {
    if (!sessionUsername) return;
    removePasskeyPrfForUser(sessionUsername);
    setPasskeyEnrolled(false);
    setPasskeyError('');
    setPasskeyNotice('Passkey locale retirée. Votre phrase secrète reste active.');
  }, [sessionUsername]);

  const handleRestoreFromBackup = useCallback(async (params: {
    source: 'file' | 'remote';
    file: File | null;
    mnemonic: string;
    newPassword: string;
    newPasswordConfirm: string;
  }) => {
    setLoginError('');
    if (params.newPassword.length < 12) {
      setLoginError('La nouvelle phrase secrète doit contenir au moins 12 caractères.');
      return;
    }
    if (params.newPassword !== params.newPasswordConfirm) {
      setLoginError('Les deux phrases secrètes ne correspondent pas.');
      return;
    }
    if (!params.mnemonic.trim()) {
      setLoginError('Veuillez saisir vos 24 mots de récupération.');
      return;
    }
    if (params.source === 'file' && !params.file) {
      setLoginError('Veuillez sélectionner votre fichier de sauvegarde.');
      return;
    }

    setIsRestoringBackup(true);
    setRestoreProgress({ stage: 'Initialisation de la restauration…', percent: 5 });
    try {
      let restored: RestoredBackupResult;
      if (params.source === 'file' && params.file) {
        const bytes = new Uint8Array(await params.file.arrayBuffer());
        restored = await restoreFromVlkBackupFile({
          fileBytes: bytes,
          mnemonic: params.mnemonic,
          newPassword: params.newPassword,
          allowOverwrite: true,
          onProgress: setRestoreProgress
        });
      } else {
        restored = await restoreFromRemoteBackupServer({
          mnemonic: params.mnemonic,
          newPassword: params.newPassword,
          allowOverwrite: true,
          onProgress: setRestoreProgress
        });
      }

      await activateUnlockedSession(restored.unlocked.profil, {
        settings: restored.settings,
        photo: restored.profilePhoto
      });
      setBackupNotice(
        `Sauvegarde restaurée : ${restored.restoredContactsCount} contact(s), ${restored.restoredMessagesCount} message(s), ${restored.restoredFilesCount} fichier(s).`
      );
    } catch (error) {
      setLoginError(
        sanitizeUiErrorMessage(error, 'Échec de la restauration de sauvegarde.')
      );
    } finally {
      setIsRestoringBackup(false);
      setRestoreProgress(null);
    }
  }, [activateUnlockedSession]);

  const handleGenerateNewRecoveryKit = useCallback(async () => {
    if (!profil) return;
    setBackupError('');
    setBackupNotice('');
    try {
      if (activeGeneratedKit) {
        activeGeneratedKit.wipe();
      }
      const kit = await generateRecoveryKit();
      setActiveGeneratedKit(kit);
    } catch (error) {
      setBackupError(
        sanitizeUiErrorMessage(error, 'Impossible de générer le kit 24 mots.')
      );
    }
  }, [activeGeneratedKit, profil]);

  const handleExportVlkBackupWithMnemonic = useCallback(async (mnemonic: string) => {
    if (!profil) return;
    setIsBackupBusy(true);
    setBackupError('');
    setBackupNotice('');
    try {
      const created = await createVlkBackupBlob({
        profil,
        mnemonic,
        settings,
        profilePhoto,
        onProgress: setBackupProgress
      });
      const url = URL.createObjectURL(created.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = created.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      await refreshBackupMeta(profil.empreinte);
      setBackupNotice(
        `Sauvegarde locale générée (révision #${created.header.seq}).`
      );
    } catch (error) {
      setBackupError(
        sanitizeUiErrorMessage(error, 'Impossible d’exporter le fichier de sauvegarde.')
      );
      throw error;
    } finally {
      setIsBackupBusy(false);
      setBackupProgress(null);
    }
  }, [profil, profilePhoto, refreshBackupMeta, settings]);

  const handleUploadRemoteBackupWithMnemonic = useCallback(async (mnemonic: string) => {
    if (!profil) return;
    setIsBackupBusy(true);
    setBackupError('');
    setBackupNotice('');
    try {
      const uploaded = await uploadEncryptedBackupToServer({
        profil,
        mnemonic,
        settings,
        profilePhoto,
        onProgress: setBackupProgress
      });
      await refreshBackupMeta(profil.empreinte);
      setBackupNotice(
        `Sauvegarde en ligne synchronisée (révision #${uploaded.seq}, ${Math.round(uploaded.totalBytes / 1024)} Ko).`
      );
    } catch (error) {
      setBackupError(
        sanitizeUiErrorMessage(error, 'Impossible d’envoyer la sauvegarde en ligne.')
      );
      throw error;
    } finally {
      setIsBackupBusy(false);
      setBackupProgress(null);
    }
  }, [profil, profilePhoto, refreshBackupMeta, settings]);

  const handleVerifyKitDryRun = useCallback(async (mnemonic: string): Promise<{
    valid: boolean;
    message: string;
  }> => {
    if (!backupMeta) {
      return {
        valid: false,
        message: 'Aucun kit 24 mots confirmé pour ce compte. Générez d’abord votre kit.'
      };
    }
    try {
      const res = await verifyKitDryRun(
        mnemonic,
        backupMeta.backupId,
        backupMeta.bkSignPubHex
      );
      return res.valid
        ? {
            valid: true,
            message: 'Kit 24 mots vérifié avec succès pour ce compte.'
          }
        : {
            valid: false,
            message: 'Ces 24 mots sont valides mais ne correspondent pas à ce compte.'
          };
    } catch (error) {
      return {
        valid: false,
        message: sanitizeUiErrorMessage(error, 'Phrase invalide.')
      };
    }
  }, [backupMeta]);

  const handleExecuteIdentityRotation = useCallback(async (newPassword: string) => {
    if (!profil) return;
    setIsBackupBusy(true);
    setRotationError('');
    try {
      const result = await rotateCompromisedIdentity({
        oldProfil: profil,
        newPassword,
        settings,
        profilePhoto
      });
      setRotationResult(result);
      setProfil(result.unlocked.profil);
      setPublicCard(result.newPublicCard);
      setSessionUsername(result.unlocked.profil.prenom);
      removePasskeyPrfForUser(result.unlocked.profil.prenom);
      setPasskeyEnrolled(false);
      await refreshBackupMeta(result.unlocked.profil.empreinte);
      setBackupNotice('Renouvellement effectué : votre nouvel accès est actif.');
      void runSecurityAndAnchorChecks(result.unlocked.profil);
    } catch (error) {
      setRotationError(
        sanitizeUiErrorMessage(error, 'Le renouvellement d’accès a échoué.')
      );
    } finally {
      setIsBackupBusy(false);
    }
  }, [profil, profilePhoto, refreshBackupMeta, runSecurityAndAnchorChecks, settings]);

  const handleConfirmRecoveryCode = useCallback(async () => {
    if (!sessionUsername || !hasConfirmedRecoveryCode) return;
    try {
      await confirmerSauvegardeCodeRecuperation(sessionUsername);
      setRecoveryCode('');
    } catch (error) {
      setRecoveryError(sanitizeUiErrorMessage(error, 'Impossible de confirmer la sauvegarde du code.'));
    }
  }, [hasConfirmedRecoveryCode, sessionUsername]);

  const handleShowRecoveryCode = useCallback(async () => {
    if (!profil) return;
    try {
      setRecoveryCode(await creerCodeRecuperation(profil));
      setHasConfirmedRecoveryCode(false);
      setRecoveryError('');
    } catch (error) {
      setRecoveryError(sanitizeUiErrorMessage(error, 'Impossible d’afficher le code de révocation.'));
    }
  }, [profil]);

  const handleRevokeIdentity = useCallback(async () => {
    setIsRevokingIdentity(true);
    setRecoveryError('');
    try {
      const empreinte = await revoquerIdentite(recoveryCodeInput);
      await supprimerIdentiteLocaleParEmpreinte(empreinte);
      setRecoveryCodeInput('');
      setRecoveryNotice(
        'Accès révoqué et copie locale supprimée.'
      );
      if (profil?.empreinte === empreinte) {
        performLocalLock(true);
        setShowHome(false);
      }
    } catch (error) {
      setRecoveryError(sanitizeUiErrorMessage(error, 'Impossible de révoquer cet accès.'));
    } finally {
      setIsRevokingIdentity(false);
    }
  }, [performLocalLock, profil?.empreinte, recoveryCodeInput]);

  const openSecureSpace = useCallback(() => {
    setShowHome(false);
  }, []);

  const handleRememberUserChange = useCallback((checked: boolean) => {
    setRememberUser(checked);
    if (!checked) {
      try {
        localStorage.removeItem(REMEMBERED_USER_KEY);
      } catch {
        // Ignore storage error
      }
    }
  }, []);

  return {
    isUnlocked,
    showHome,
    setShowHome,
    sessionUsername,
    profil,
    profilePhoto,
    profilePhotoNotice,
    profilePhotoInput,
    publicCard,
    settings,
    authMode,
    setAuthMode,
    loginUser,
    setLoginUser,
    loginPass,
    setLoginPass,
    loginPassConfirm,
    setLoginPassConfirm,
    rememberUser,
    handleRememberUserChange,
    loginError,
    setLoginError,
    recoveryCode,
    hasConfirmedRecoveryCode,
    setHasConfirmedRecoveryCode,
    recoveryCodeInput,
    setRecoveryCodeInput,
    recoveryError,
    setRecoveryError,
    recoveryNotice,
    isRevokingIdentity,
    selfRegistryAlert,
    anchorAlert,
    dismissSelfRegistryAlert: () => setSelfRegistryAlert(null),
    markFileDialogInteraction,
    handleUpdateSettings,
    handleProfilePhotoChange,
    handleRemoveProfilePhoto,
    handleLogin,
    handleRestoreFromBackup,
    handleLogout,
    handleConfirmRecoveryCode,
    handleShowRecoveryCode,
    handleRevokeIdentity,
    openSecureSpace,
    // Phase 4 exports
    backupMeta,
    activeGeneratedKit,
    setActiveGeneratedKit,
    refreshBackupMeta,
    isBackupBusy,
    backupProgress,
    backupNotice,
    setBackupNotice,
    backupError,
    setBackupError,
    restoreProgress,
    isRestoringBackup,
    rotationResult,
    setRotationResult,
    rotationError,
    setRotationError,
    handleGenerateNewRecoveryKit,
    handleExportVlkBackupWithMnemonic,
    handleUploadRemoteBackupWithMnemonic,
    handleVerifyKitDryRun,
    handleExecuteIdentityRotation,
    triggerSecurityAndAnchorCheck: () => (profil ? runSecurityAndAnchorChecks(profil) : Promise.resolve()),
    // Phase 3 WebAuthn PRF Passkey
    passkeySupported,
    passkeyEnrolled,
    canUnlockWithPasskey,
    isPasskeyBusy,
    passkeyNotice,
    passkeyError,
    handlePasskeyLogin,
    handleEnrollPasskey,
    handleRemovePasskey
  };
}

