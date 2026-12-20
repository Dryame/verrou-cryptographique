import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  identifierEtDechiffrerDonnees,
  type ProfilLocal
} from '../crypto/cryptoService';
import { isRegistryActive, verifierIdentiteActive } from '../crypto/recoveryRegistry';
import {
  assertMessageNotReplayed,
  commitMessageSeenAtomically
} from '../crypto/vaultDatabaseV2';
import { readChunkedFileFromVault, type VaultEntry } from '../crypto/vaultStore';
import { isVlk3Binary, unwrapVlk3Armor } from '../crypto/vlkStream';
import { dechiffrerFluxVLK3DansWorker } from '../crypto/vlkWorkerClient';
import type { WorkspaceUserSettings } from '../data/settingsStore';
import type { Contact, FichierPrevisualisable } from '../types/workspace';
import {
  detectVerifiedRasterMime,
  getPreviewKind,
  getVaultCategoryFromFile,
  sanitizeDownloadFilename
} from '../utils/filePreview';
import { parseMagicFragment } from '../utils/magicLinks';
import { sanitizeProgressStage, sanitizeUiErrorMessage } from '../utils/uiMessages';
import { base64ToBytes, type IncomingRelayEnvelope } from '../crypto/relayClient';
import type { EncryptedEnvelopeMeta } from './useVault';

interface FichierDechiffre {
  name: string;
  mimeType: string;
  message: string;
  donnees: Uint8Array;
}

const FILE_MAGIC = new TextEncoder().encode('VERROU-FILE-1\0');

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

interface UseDecryptFlowOptions {
  isUnlocked: boolean;
  profil: ProfilLocal | null;
  activeDisplayName: string;
  contacts: Contact[];
  contactsLoadedForFingerprint: string | null;
  blockedFingerprintsSet: ReadonlySet<string>;
  recoveryCode: string;
  settings: WorkspaceUserSettings;
  pendingOpenCipher: string | null;
  pendingOpenFile: File | null;
  clearPendingOpenCipher: () => void;
  clearPendingOpenFile: () => void;
  onActivateDecryptTab: () => void;
  persistToVault: (
    ciphertextValue: string,
    meta: EncryptedEnvelopeMeta,
    direction: 'received' | 'sent',
    fileData?: Uint8Array,
    markReceivedSeen?: boolean
  ) => Promise<boolean>;
  setVaultNotice: (notice: string) => void;
  setIsSavingVaultEntry: (saving: boolean) => void;
  setClipboardNote: (note: string) => void;
  onStartCryptoOperation: (progress: { percent: number; stage: string }) => AbortController;
  onUpdateCryptoProgress: (progress: { percent: number; stage: string } | null) => void;
  onClearCryptoController: (controller: AbortController) => void;
}

export function useDecryptFlow({
  isUnlocked,
  profil,
  activeDisplayName,
  contacts,
  contactsLoadedForFingerprint,
  blockedFingerprintsSet,
  recoveryCode,
  settings,
  pendingOpenCipher,
  pendingOpenFile,
  clearPendingOpenCipher,
  clearPendingOpenFile,
  onActivateDecryptTab,
  persistToVault,
  setVaultNotice,
  setIsSavingVaultEntry,
  setClipboardNote,
  onStartCryptoOperation,
  onUpdateCryptoProgress,
  onClearCryptoController
}: UseDecryptFlowOptions) {
  const [decryptInput, setDecryptInput] = useState('');
  const [decryptedText, setDecryptedText] = useState<string | null>(null);
  const [decryptedCiphertext, setDecryptedCiphertext] = useState('');
  const [lastDecryptedMeta, setLastDecryptedMeta] = useState<EncryptedEnvelopeMeta | null>(null);
  const [decryptedArchived, setDecryptedArchived] = useState(false);
  const [canArchiveDecryptedEntry, setCanArchiveDecryptedEntry] = useState(false);
  const [decryptedFile, setDecryptedFile] = useState<FichierPrevisualisable | null>(null);
  const [isEncryptedFileDragging, setIsEncryptedFileDragging] = useState(false);
  const [showDecryptedPreviewModal, setShowDecryptedPreviewModal] = useState(false);

  const decryptedBlobUrlRef = useRef<string | null>(null);
  const lastDecryptedFileDataRef = useRef<Uint8Array | null>(null);

  const previewKind = decryptedFile ? getPreviewKind(decryptedFile) : null;

  const decryptContacts = useMemo(() => {
    if (!profil) return contacts;
    const alreadyPresent = contacts.some(
      contact => contact.empreinte.toLowerCase() === profil.empreinte.toLowerCase()
    );
    if (alreadyPresent) return contacts;
    const label = activeDisplayName.trim() || profil.prenom;
    return [
      ...contacts,
      {
        id: '__self__',
        name: `${label} (Coffre personnel)`,
        empreinte: profil.empreinte,
        sasCode: profil.sasCode,
        clePubChiffrement: profil.clePubChiffrement,
        clePubSignature: profil.clePubSignature,
        verifiedOutOfBand: true
      }
    ];
  }, [activeDisplayName, contacts, profil]);

  const verifySenderOrSelf = useCallback(
    async (sender: Contact) => {
      if (profil && sender.empreinte.toLowerCase() === profil.empreinte.toLowerCase()) {
        return;
      }
      if (isRegistryActive()) {
        await verifierIdentiteActive(sender);
      }
    },
    [profil]
  );

  const replaceDecryptedFile = useCallback((next: FichierPrevisualisable | null) => {
    if (decryptedBlobUrlRef.current && decryptedBlobUrlRef.current !== next?.url) {
      URL.revokeObjectURL(decryptedBlobUrlRef.current);
    }
    decryptedBlobUrlRef.current = next?.url ?? null;
    setDecryptedFile(next);
  }, []);

  useEffect(() => {
    return () => {
      if (decryptedBlobUrlRef.current) {
        URL.revokeObjectURL(decryptedBlobUrlRef.current);
        decryptedBlobUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!showDecryptedPreviewModal) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowDecryptedPreviewModal(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [showDecryptedPreviewModal]);

  const setDecryptionSource = useCallback((text: string, note: string) => {
    setDecryptInput(text);
    setDecryptedText(null);
    setDecryptedCiphertext('');
    setLastDecryptedMeta(null);
    setDecryptedArchived(false);
    setCanArchiveDecryptedEntry(false);
    lastDecryptedFileDataRef.current = null;
    replaceDecryptedFile(null);
    setShowDecryptedPreviewModal(false);
    setClipboardNote(note);
  }, [replaceDecryptedFile, setClipboardNote]);

  const resetDecryptState = useCallback(() => {
    lastDecryptedFileDataRef.current = null;
    setDecryptedText(null);
    setDecryptedCiphertext('');
    setLastDecryptedMeta(null);
    setDecryptedArchived(false);
    setCanArchiveDecryptedEntry(false);
    setDecryptInput('');
    replaceDecryptedFile(null);
    setShowDecryptedPreviewModal(false);
    setIsEncryptedFileDragging(false);
  }, [replaceDecryptedFile]);

  const presentDecryptedOutput = useCallback(async (params: {
    sender: Contact;
    plainBytes: Uint8Array;
    fileMeta?: { name: string; mimeType: string; message: string };
    cipherString: string;
    protocol: 'VLK2' | 'VLK3';
    msgId?: string;
    ts?: number;
    routeBoundInSignature: boolean;
    archiveMode: 'received-auto' | 'received-manual' | 'vault-reopen';
    legacyWarning?: string;
  }) => {
    if (!profil) return;
    const {
      sender,
      plainBytes,
      fileMeta,
      cipherString,
      protocol,
      msgId,
      ts,
      routeBoundInSignature,
      archiveMode,
      legacyWarning
    } = params;

    let meta: EncryptedEnvelopeMeta;
    let decryptedBinaryForArchive: Uint8Array | undefined;

    if (fileMeta) {
      const safeName = sanitizeDownloadFilename(fileMeta.name);
      const verifiedRasterMime = detectVerifiedRasterMime(plainBytes);
      const safeBlobMime = verifiedRasterMime ?? 'application/octet-stream';
      const fileBuffer = new ArrayBuffer(plainBytes.byteLength);
      new Uint8Array(fileBuffer).set(plainBytes);
      const blobUrl = URL.createObjectURL(new Blob([fileBuffer], { type: safeBlobMime }));
      const kind = getPreviewKind({ name: safeName, mimeType: safeBlobMime }, plainBytes);
      const textContent = kind === 'text' ? new TextDecoder().decode(plainBytes) : undefined;
      replaceDecryptedFile({
        name: safeName,
        mimeType: safeBlobMime,
        sizeBytes: plainBytes.byteLength,
        url: blobUrl,
        textContent
      });
      const displayMsg = fileMeta.message || `Fichier déchiffré : ${safeName}`;
      setDecryptedText(displayMsg);
      decryptedBinaryForArchive = plainBytes;

      meta = {
        contactName: sender.name,
        contactFingerprint: sender.empreinte,
        contactSas: sender.sasCode,
        recipientName: activeDisplayName,
        recipientFingerprint: profil.empreinte,
        recipientSas: profil.sasCode,
        routeBoundInSignature,
        category: getVaultCategoryFromFile(safeName, safeBlobMime),
        fileName: safeName,
        mimeType: safeBlobMime,
        sizeBytes: plainBytes.byteLength,
        protocol,
        msgId,
        ts,
        decryptedMessage: displayMsg
      };
    } else {
      replaceDecryptedFile(null);
      const plainText = new TextDecoder().decode(plainBytes);
      setDecryptedText(plainText);
      meta = {
        contactName: sender.name,
        contactFingerprint: sender.empreinte,
        contactSas: sender.sasCode,
        recipientName: activeDisplayName,
        recipientFingerprint: profil.empreinte,
        recipientSas: profil.sasCode,
        routeBoundInSignature,
        category: 'message',
        protocol,
        msgId,
        ts,
        decryptedMessage: plainText
      };
    }

    setLastDecryptedMeta(meta);
    setDecryptedCiphertext(cipherString);
    const hasManualArchivePayload =
      archiveMode === 'received-manual' && (Boolean(cipherString) || Boolean(decryptedBinaryForArchive));
    lastDecryptedFileDataRef.current =
      archiveMode === 'received-manual' && decryptedBinaryForArchive
        ? decryptedBinaryForArchive
        : null;
    setCanArchiveDecryptedEntry(
      archiveMode === 'received-manual' ? hasManualArchivePayload : Boolean(cipherString)
    );

    if (archiveMode === 'vault-reopen') {
      setDecryptedArchived(true);
      setCanArchiveDecryptedEntry(false);
      setClipboardNote(legacyWarning ?? 'Archive ouverte directement depuis votre coffre.');
      return;
    }

    if (archiveMode === 'received-auto') {
      try {
        const created = await persistToVault(cipherString, meta, 'received', decryptedBinaryForArchive);
        setDecryptedArchived(true);
        setCanArchiveDecryptedEntry(false);
        setClipboardNote(
          legacyWarning ??
            (created && settings.securityNotifications
              ? `Émetteur (${sender.name}) et récepteur authentifiés. Contenu archivé dans le coffre.`
              : '')
        );
      } catch (archiveError) {
        if (archiveError instanceof Error && archiveError.message.includes('Rejeu bloqué')) {
          throw archiveError;
        }
        setDecryptedArchived(false);
        lastDecryptedFileDataRef.current = decryptedBinaryForArchive ?? null;
        setCanArchiveDecryptedEntry(Boolean(cipherString) || Boolean(decryptedBinaryForArchive));
        const msg = sanitizeUiErrorMessage(archiveError, 'L’archivage local a échoué.');
        setVaultNotice(`Contenu déchiffré, mais échec d’archivage dans le coffre : ${msg}`);
        setClipboardNote(legacyWarning ?? `Émetteur authentifié, mais archivage impossible : ${msg}`);
      }
    } else {
      if (protocol === 'VLK3' && msgId) {
        await commitMessageSeenAtomically(profil.empreinte, {
          msgId,
          senderFingerprint: sender.empreinte,
          ts: ts ?? Date.now()
        });
      }
      setDecryptedArchived(false);
      setClipboardNote(legacyWarning ?? '');
    }
  }, [activeDisplayName, persistToVault, profil, replaceDecryptedFile, setClipboardNote, setVaultNotice, settings.securityNotifications]);

  const executeDecryptVlk3Source = useCallback(async (
    source: Blob | Uint8Array,
    armoredCipherString: string
  ): Promise<boolean> => {
    if (!profil) {
      setClipboardNote('Déverrouillez votre espace pour ouvrir ce contenu.');
      return false;
    }

    const controller = onStartCryptoOperation({
      percent: 2,
      stage: 'Initialisation de la lecture…'
    });
    setShowDecryptedPreviewModal(false);

    try {
      const result = await dechiffrerFluxVLK3DansWorker({
        source,
        clePubDestinataire: profil.clePubChiffrement,
        clePriveeDestinataire: profil.clePriveeChiffrement,
        contacts: decryptContacts,
        blockedFingerprints: blockedFingerprintsSet,
        verifyContactActive: verifySenderOrSelf,
        expectedRecipientFingerprint: profil.empreinte,
        signal: controller.signal,
        onProgress: (percent, stage) =>
          onUpdateCryptoProgress({
            percent,
            stage: sanitizeProgressStage(stage, 'Vérification en cours…')
          })
      });

      await assertMessageNotReplayed(profil.empreinte, result.header.msgId);

      setDecryptInput('');
      await presentDecryptedOutput({
        sender: result.contact,
        plainBytes: result.data,
        fileMeta:
          result.meta.t === 'file'
            ? {
                name: result.meta.name || 'fichier',
                mimeType: result.meta.mimeType || 'application/octet-stream',
                message: result.meta.msg
              }
            : undefined,
        cipherString: armoredCipherString,
        protocol: 'VLK3',
        msgId: result.header.msgId,
        ts: result.header.ts,
        routeBoundInSignature: true,
        archiveMode: settings.autoArchiveOnDecrypt ? 'received-auto' : 'received-manual'
      });
      return true;
    } catch (error) {
      replaceDecryptedFile(null);
      setDecryptedText(null);
      setDecryptedCiphertext('');
      setLastDecryptedMeta(null);
      setDecryptedArchived(false);
      setCanArchiveDecryptedEntry(false);
      lastDecryptedFileDataRef.current = null;
      if (error instanceof DOMException && error.name === 'AbortError') {
        setClipboardNote('Déchiffrement annulé.');
      } else {
        setClipboardNote(sanitizeUiErrorMessage(error, 'Impossible d’ouvrir ce contenu.'));
      }
      return false;
    } finally {
      onClearCryptoController(controller);
      onUpdateCryptoProgress(null);
    }
  }, [
    blockedFingerprintsSet,
    decryptContacts,
    onClearCryptoController,
    onStartCryptoOperation,
    onUpdateCryptoProgress,
    presentDecryptedOutput,
    profil,
    replaceDecryptedFile,
    setClipboardNote,
    settings.autoArchiveOnDecrypt,
    verifySenderOrSelf
  ]);

  const executeDecryptPayload = useCallback(async (rawPayload: string): Promise<boolean> => {
    const encryptedPayload = rawPayload.trim();
    if (!encryptedPayload) {
      setClipboardNote('Déposez un fichier protégé ou collez le message reçu.');
      return false;
    }
    if (!encryptedPayload.startsWith('VLK3:') && !encryptedPayload.startsWith('VLK2:')) {
      setClipboardNote('Ce contenu ne correspond pas à un format FASOLOCK valide.');
      return false;
    }
    if (!profil) {
      setClipboardNote('Déverrouillez votre espace pour ouvrir ce contenu.');
      return false;
    }

    if (encryptedPayload.startsWith('VLK3:')) {
      try {
        const binaryBytes = await unwrapVlk3Armor(encryptedPayload);
        return await executeDecryptVlk3Source(binaryBytes, encryptedPayload);
      } catch (error) {
        setClipboardNote(sanitizeUiErrorMessage(error, 'Enveloppe invalide ou corrompue.'));
        return false;
      }
    }

    // Rétrocompatibilité format précédent : lecture seule avec avertissement explicite
    setShowDecryptedPreviewModal(false);
    try {
      const { contact: sender, donnees: plain, identitesAuthentifiees } = await identifierEtDechiffrerDonnees(
        encryptedPayload,
        profil.clePubChiffrement,
        profil.clePriveeChiffrement,
        decryptContacts,
        blockedFingerprintsSet,
        verifySenderOrSelf,
        profil.empreinte
      );

      const fichier = extraireFichier(plain);
      setDecryptedCiphertext(encryptedPayload);
      setDecryptInput('');

      const legacyWarning =
        'Format précédent détecté (lecture seule) : demandez à votre correspondant de mettre à jour son application.';

      await presentDecryptedOutput({
        sender,
        plainBytes: fichier ? fichier.donnees : plain,
        fileMeta: fichier
          ? { name: fichier.name, mimeType: fichier.mimeType, message: fichier.message }
          : undefined,
        cipherString: encryptedPayload,
        protocol: 'VLK2',
        routeBoundInSignature: identitesAuthentifiees.lieeDansSignature,
        archiveMode: settings.autoArchiveOnDecrypt ? 'received-auto' : 'received-manual',
        legacyWarning
      });
      return true;
    } catch (error) {
      replaceDecryptedFile(null);
      setDecryptedText(null);
      setDecryptedCiphertext('');
      setLastDecryptedMeta(null);
      setDecryptedArchived(false);
      setCanArchiveDecryptedEntry(false);
      setClipboardNote(sanitizeUiErrorMessage(error, 'Impossible d’ouvrir ce contenu.'));
      return false;
    }
  }, [
    blockedFingerprintsSet,
    decryptContacts,
    executeDecryptVlk3Source,
    presentDecryptedOutput,
    profil,
    replaceDecryptedFile,
    setClipboardNote,
    settings.autoArchiveOnDecrypt,
    verifySenderOrSelf
  ]);

  // Auto-open pending magic-link cipher via microtask (avoids set-state-in-effect warnings)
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
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      clearPendingOpenCipher();
      onActivateDecryptTab();
      setDecryptionSource(cipherToOpen, 'Vérification de la signature et déchiffrement automatique…');
      void executeDecryptPayload(cipherToOpen);
    });
    return () => {
      active = false;
    };
  }, [
    clearPendingOpenCipher,
    contactsLoadedForFingerprint,
    executeDecryptPayload,
    isUnlocked,
    onActivateDecryptTab,
    pendingOpenCipher,
    profil,
    recoveryCode,
    setDecryptionSource
  ]);

  // Auto-open pending .vlk file via microtask
  useEffect(() => {
    if (
      !isUnlocked ||
      !profil ||
      recoveryCode ||
      !pendingOpenFile ||
      contactsLoadedForFingerprint !== profil.empreinte
    ) {
      return;
    }
    const fileToOpen = pendingOpenFile;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      clearPendingOpenFile();
      onActivateDecryptTab();
      setDecryptionSource('', 'Fichier chargé. Vérification en cours…');
      void executeDecryptVlk3Source(fileToOpen, '');
    });
    return () => {
      active = false;
    };
  }, [
    clearPendingOpenFile,
    contactsLoadedForFingerprint,
    executeDecryptVlk3Source,
    isUnlocked,
    onActivateDecryptTab,
    pendingOpenFile,
    profil,
    recoveryCode,
    setDecryptionSource
  ]);

  const handlePasteClipboard = useCallback(async () => {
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
      if (payload.startsWith('VLK3:') || payload.startsWith('VLK2:')) {
        await executeDecryptPayload(payload);
      }
    } catch {
      setClipboardNote('Impossible de lire le presse-papiers. Collez le message dans le champ ci-dessous.');
    }
  }, [executeDecryptPayload, setClipboardNote, setDecryptionSource]);

  const handleEncryptedFile = useCallback(async (file?: File) => {
    if (!file) return;
    setDecryptionSource('', '');
    try {
      const headerSlice = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      if (isVlk3Binary(headerSlice)) {
        setClipboardNote('Document protégé détecté. Vérification en cours…');
        await executeDecryptVlk3Source(file, '');
        return;
      }

      if (file.size > 20 * 1024 * 1024) {
        setClipboardNote('Ce fichier texte dépasse la taille maximale autorisée (20 Mo).');
        return;
      }
      const text = (await file.text()).trim();
      if (!text.startsWith('VLK3:') && !text.startsWith('VLK2:')) {
        setClipboardNote('Ce fichier ne contient pas une enveloppe FASOLOCK valide.');
        return;
      }
      setDecryptionSource(text, 'Fichier chargé. Lecture automatique en cours…');
      await executeDecryptPayload(text);
    } catch {
      setClipboardNote('Impossible de lire le fichier sélectionné.');
    }
  }, [executeDecryptPayload, executeDecryptVlk3Source, setClipboardNote, setDecryptionSource]);

  const handleEncryptedFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    await handleEncryptedFile(input.files?.[0]);
    input.value = '';
  }, [handleEncryptedFile]);

  const handleDecrypt = useCallback(async () => {
    await executeDecryptPayload(decryptInput);
  }, [decryptInput, executeDecryptPayload]);

  const handleSaveToVault = useCallback(async () => {
    if (!lastDecryptedMeta || !profil || (!decryptedCiphertext && !lastDecryptedFileDataRef.current)) {
      return;
    }
    setIsSavingVaultEntry(true);
    try {
      const alreadyMarkedSeenAtDecrypt =
        lastDecryptedMeta.protocol === 'VLK3' && Boolean(lastDecryptedMeta.msgId);
      await persistToVault(
        decryptedCiphertext,
        lastDecryptedMeta,
        'received',
        lastDecryptedFileDataRef.current ?? undefined,
        !alreadyMarkedSeenAtDecrypt
      );
      lastDecryptedFileDataRef.current = null;
      setDecryptedArchived(true);
      setCanArchiveDecryptedEntry(false);
      setVaultNotice('Archive enregistrée dans votre coffre.');
      setClipboardNote('Archive enregistrée dans votre coffre.');
    } catch (error) {
      setVaultNotice(sanitizeUiErrorMessage(error, 'Impossible d’enregistrer cette archive dans le coffre.'));
    } finally {
      setIsSavingVaultEntry(false);
    }
  }, [decryptedCiphertext, lastDecryptedMeta, persistToVault, profil, setClipboardNote, setIsSavingVaultEntry, setVaultNotice]);

  const handleOpenVaultEntry = useCallback(async (entry: VaultEntry) => {
    if (!profil) return;
    onActivateDecryptTab();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const syntheticSender: Contact = contacts.find(
      c => c.empreinte.toLowerCase() === (entry.contactFingerprint ?? '').toLowerCase()
    ) ?? {
      id: entry.id,
      name: entry.contactName || 'Correspondant archivé',
      empreinte: entry.contactFingerprint || '',
      sasCode: entry.contactSas || '—',
      clePubChiffrement: new Uint8Array(32),
      clePubSignature: new Uint8Array(32)
    };

    if (entry.chunked) {
      setDecryptionSource('', 'Ouverture directe du fichier depuis votre coffre…');
      try {
        const plainBytes = await readChunkedFileFromVault(profil.empreinte, entry);
        await presentDecryptedOutput({
          sender: syntheticSender,
          plainBytes,
          fileMeta: {
            name: entry.fileName || 'fichier',
            mimeType: entry.mimeType || 'application/octet-stream',
            message: entry.decryptedMessage || `Fichier archivé : ${entry.fileName || 'fichier'}`
          },
          cipherString: entry.ciphertext,
          protocol: 'VLK3',
          msgId: entry.msgId,
          ts: entry.ts,
          routeBoundInSignature: true,
          archiveMode: 'vault-reopen'
        });
      } catch (error) {
        setClipboardNote(
          `Impossible d’ouvrir cette archive du coffre : ${sanitizeUiErrorMessage(error, 'erreur locale.')}`
        );
      }
      return;
    }

    if (entry.protocol === 'VLK3' && typeof entry.decryptedMessage === 'string') {
      setDecryptionSource('', 'Ouverture directe du message depuis votre coffre…');
      await presentDecryptedOutput({
        sender: syntheticSender,
        plainBytes: new TextEncoder().encode(entry.decryptedMessage),
        cipherString: entry.ciphertext,
        protocol: 'VLK3',
        msgId: entry.msgId,
        ts: entry.ts,
        routeBoundInSignature: true,
        archiveMode: 'vault-reopen'
      });
      return;
    }

    setDecryptionSource(entry.ciphertext, 'Archive héritée chargée. Ouverture en lecture seule…');
    await executeDecryptPayload(entry.ciphertext);
  }, [contacts, executeDecryptPayload, onActivateDecryptTab, presentDecryptedOutput, profil, setClipboardNote, setDecryptionSource]);

  const handleOpenRelayEnvelope = useCallback(async (
    item: IncomingRelayEnvelope,
    onAck: (id: string) => Promise<void> | void
  ) => {
    onActivateDecryptTab();
    setDecryptionSource('', 'Vérification et ouverture du message reçu…');
    let opened = false;
    if (item.encoding === 'vlk3-binary-b64') {
      try {
        const rawBytes = base64ToBytes(item.envelope);
        const safeName = sanitizeDownloadFilename(item.fileName || 'message.vlk');
        const binaryCopy = new ArrayBuffer(rawBytes.byteLength);
        new Uint8Array(binaryCopy).set(rawBytes);
        const fileObj = new File([binaryCopy], safeName, { type: 'application/octet-stream' });
        opened = await executeDecryptVlk3Source(fileObj, '');
      } catch {
        setClipboardNote('Impossible de décoder le fichier reçu depuis le relais.');
        opened = false;
      }
    } else {
      opened = await executeDecryptPayload(item.envelope);
    }
    if (opened) {
      await onAck(item.id);
    }
  }, [executeDecryptPayload, executeDecryptVlk3Source, onActivateDecryptTab, setClipboardNote, setDecryptionSource]);

  return {
    decryptInput,
    decryptedText,
    lastDecryptedMeta,
    decryptedArchived,
    canArchiveDecryptedEntry,
    decryptedFile,
    previewKind,
    isEncryptedFileDragging,
    setIsEncryptedFileDragging,
    showDecryptedPreviewModal,
    setShowDecryptedPreviewModal,
    setDecryptionSource,
    resetDecryptState,
    handlePasteClipboard,
    handleEncryptedFile,
    handleEncryptedFileChange,
    handleDecrypt,
    handleSaveToVault,
    handleOpenVaultEntry,
    handleOpenRelayEnvelope
  };
}
