import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ProfilLocal } from '../crypto/cryptoService';
import { isRegistryActive, verifierIdentiteActive } from '../crypto/recoveryRegistry';
import { chiffrerFluxVLK3DansWorker } from '../crypto/vlkWorkerClient';
import type { WorkspaceUserSettings } from '../data/settingsStore';
import type { Contact, PreviewKind } from '../types/workspace';
import {
  detectVerifiedRasterMime,
  getVaultCategoryFromFile,
  inferMimeType,
  isSafePlainTextFile,
  isTextLikelyBinary
} from '../utils/filePreview';
import { createOpenMessageUrl } from '../utils/magicLinks';
import { sanitizeProgressStage, sanitizeUiErrorMessage } from '../utils/uiMessages';
import {
  bytesToBase64,
  RELAY_MAX_AUTO_FILE_BYTES,
  type SendRelayEnvelopeInput,
  type SendRelayEnvelopeResult
} from '../crypto/relayClient';
import type { EncryptedEnvelopeMeta } from './useVault';

export const SELF_RECIPIENT_ID = '__self__';

interface UseEncryptFlowOptions {
  profil: ProfilLocal | null;
  activeDisplayName: string;
  unblockedContacts: Contact[];
  contactsLoaded: boolean;
  settings: WorkspaceUserSettings;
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
  onSendViaRelay?: (input: SendRelayEnvelopeInput) => Promise<SendRelayEnvelopeResult>;
}

export function useEncryptFlow({
  profil,
  activeDisplayName,
  unblockedContacts,
  contactsLoaded,
  settings,
  persistToVault,
  setVaultNotice,
  setIsSavingVaultEntry,
  setClipboardNote,
  onStartCryptoOperation,
  onUpdateCryptoProgress,
  onClearCryptoController,
  onSendViaRelay
}: UseEncryptFlowOptions) {
  const [message, setMessage] = useState('');
  const [encryptMode, setEncryptMode] = useState<'message' | 'file'>('message');
  const [selectedRecipient, setSelectedRecipient] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedPreviewUrl, setAttachedPreviewUrl] = useState('');
  const [attachedTextContent, setAttachedTextContent] = useState('');
  const [attachedSafeKind, setAttachedSafeKind] = useState<PreviewKind | null>(null);
  const [cipherOutput, setCipherOutput] = useState('');
  const [lastEncryptedMeta, setLastEncryptedMeta] = useState<EncryptedEnvelopeMeta | null>(null);
  const [encryptedAttachment, setEncryptedAttachment] = useState<{ name: string; url: string } | null>(null);
  const [isEncryptedFileEnvelope, setIsEncryptedFileEnvelope] = useState(false);
  const [showCiphertext, setShowCiphertext] = useState(false);
  const [cipherArchived, setCipherArchived] = useState(false);
  const [encryptCount, setEncryptCount] = useState(0);
  const [relayDeliveryNote, setRelayDeliveryNote] = useState('');

  const encryptedFileInput = useRef<HTMLInputElement>(null);
  const attachedPreviewObjectUrlRef = useRef<string | null>(null);
  const lastEncryptedFileDataRef = useRef<Uint8Array | null>(null);

  const canNativeShareFile = useMemo(() => {
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function'
    ) {
      return false;
    }
    try {
      const sample = new File(['VLK3'], 'message.vlk', { type: 'application/octet-stream' });
      return navigator.canShare({ files: [sample] });
    } catch {
      return false;
    }
  }, []);

  const selfRecipientContact = useMemo<Contact | null>(() => {
    if (!profil) return null;
    const label = activeDisplayName.trim() || profil.prenom;
    return {
      id: SELF_RECIPIENT_ID,
      name: `${label} (Coffre personnel)`,
      empreinte: profil.empreinte,
      sasCode: profil.sasCode,
      clePubChiffrement: profil.clePubChiffrement,
      clePubSignature: profil.clePubSignature,
      verifiedOutOfBand: true
    };
  }, [activeDisplayName, profil]);

  const isSelfRecipient = selectedRecipient === SELF_RECIPIENT_ID;

  const selectedRecipientContact = useMemo(() => {
    if (isSelfRecipient) return selfRecipientContact;
    return unblockedContacts.find(c => c.id === selectedRecipient) ?? null;
  }, [isSelfRecipient, selectedRecipient, selfRecipientContact, unblockedContacts]);

  const isRecipientVerified = Boolean(selectedRecipientContact?.verifiedOutOfBand);

  useEffect(() => {
    if (!profil || !contactsLoaded) return;
    const isCurrentValid =
      selectedRecipient === SELF_RECIPIENT_ID ||
      unblockedContacts.some(contact => contact.id === selectedRecipient);
    if (isCurrentValid) return;

    const defaultRecipient =
      unblockedContacts.find(contact => contact.verifiedOutOfBand)?.id ?? SELF_RECIPIENT_ID;
    const nextTimer = window.setTimeout(() => {
      setSelectedRecipient(defaultRecipient);
    }, 0);
    return () => window.clearTimeout(nextTimer);
  }, [contactsLoaded, profil, selectedRecipient, unblockedContacts]);

  const revokeDraftPreviewUrl = useCallback(() => {
    if (attachedPreviewObjectUrlRef.current) {
      URL.revokeObjectURL(attachedPreviewObjectUrlRef.current);
      attachedPreviewObjectUrlRef.current = null;
    }
  }, []);

  const clearAttachedFile = useCallback(() => {
    revokeDraftPreviewUrl();
    setAttachedFile(null);
    setAttachedPreviewUrl('');
    setAttachedTextContent('');
    setAttachedSafeKind(null);
    if (encryptedFileInput.current) encryptedFileInput.current.value = '';
  }, [revokeDraftPreviewUrl]);

  const clearCipherResult = useCallback(() => {
    setCipherOutput('');
    setLastEncryptedMeta(null);
    setEncryptedAttachment(null);
    setIsEncryptedFileEnvelope(false);
    setShowCiphertext(false);
    setCipherArchived(false);
    setRelayDeliveryNote('');
  }, []);

  const resetEncryptState = useCallback(() => {
    lastEncryptedFileDataRef.current = null;
    setSelectedRecipient('');
    setMessage('');
    clearAttachedFile();
    clearCipherResult();
  }, [clearAttachedFile, clearCipherResult]);

  // Revoke previous encrypted attachment URL
  useEffect(() => {
    return () => {
      if (encryptedAttachment) URL.revokeObjectURL(encryptedAttachment.url);
    };
  }, [encryptedAttachment]);

  // Revoke draft preview URL on unmount
  useEffect(() => {
    return () => {
      revokeDraftPreviewUrl();
    };
  }, [revokeDraftPreviewUrl]);

  // Draft file preview via ObjectURL (zero data: URI)
  useEffect(() => {
    if (!attachedFile) return;

    let cancelled = false;
    const prepareSafeDraftPreview = async () => {
      try {
        const headerBytes = new Uint8Array(await attachedFile.slice(0, 16).arrayBuffer());
        const verifiedRasterMime = detectVerifiedRasterMime(headerBytes);
        if (verifiedRasterMime) {
          const objectUrl = URL.createObjectURL(
            new Blob([attachedFile], { type: verifiedRasterMime })
          );
          if (cancelled) {
            URL.revokeObjectURL(objectUrl);
            return;
          }
          revokeDraftPreviewUrl();
          attachedPreviewObjectUrlRef.current = objectUrl;
          setAttachedTextContent('');
          setAttachedSafeKind('image');
          setAttachedPreviewUrl(objectUrl);
          return;
        }

        const safeMime = inferMimeType(attachedFile.name, attachedFile.type);
        if (isSafePlainTextFile(attachedFile.name, safeMime)) {
          const sampleBytes = new Uint8Array(await attachedFile.slice(0, 4096).arrayBuffer());
          if (!isTextLikelyBinary(sampleBytes)) {
            const txt = await attachedFile.text();
            if (!cancelled) {
              revokeDraftPreviewUrl();
              setAttachedPreviewUrl('');
              setAttachedSafeKind('text');
              setAttachedTextContent(txt);
            }
            return;
          }
        }
      } catch {
        // Fallback sécurisé en document non exécutable
      }

      if (!cancelled) {
        revokeDraftPreviewUrl();
        setAttachedPreviewUrl('');
        setAttachedTextContent('');
        setAttachedSafeKind('document');
      }
    };

    void prepareSafeDraftPreview();
    return () => {
      cancelled = true;
    };
  }, [attachedFile, revokeDraftPreviewUrl]);

  const handleDraftFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 256 * 1024 * 1024) {
      clearAttachedFile();
      clearCipherResult();
      e.currentTarget.value = '';
      setClipboardNote('Le fichier dépasse la limite de 256 Mo.');
      return;
    }
    setAttachedFile(file);
    clearCipherResult();
  }, [clearAttachedFile, clearCipherResult, setClipboardNote]);

  const performEncrypt = useCallback(async (): Promise<{
    cipher: string;
    attachmentName: string;
    isFile: boolean;
  } | null> => {
    if (!message.trim() && !attachedFile) return null;
    const recipient = isSelfRecipient
      ? selfRecipientContact
      : unblockedContacts.find(contact => contact.id === selectedRecipient) ?? null;
    if (!recipient || !profil) {
      setClipboardNote('Sélectionnez un destinataire ou « Moi-même (Coffre personnel) » dans l’étape 1.');
      return null;
    }
    if (!isSelfRecipient && !recipient.verifiedOutOfBand) {
      setClipboardNote(
        `Confirmez d’abord le code de confirmation (${recipient.sasCode}) avec ${recipient.name} avant votre premier envoi.`
      );
      return null;
    }

    const controller = onStartCryptoOperation({
      percent: 1,
      stage: isSelfRecipient ? 'Préparation du scellement local…' : 'Vérification du correspondant…'
    });

    try {
      if (!isSelfRecipient && isRegistryActive()) {
        await verifierIdentiteActive(recipient);
      }
      const currentFile = attachedFile;
      const draftNote = message;

      const vlkResult = await chiffrerFluxVLK3DansWorker({
        expediteurEmpreinte: profil.empreinte,
        destinataireEmpreinte: recipient.empreinte,
        clePubDestinataire: recipient.clePubChiffrement,
        clePriveeExpediteur: profil.clePriveeSignature,
        message: draftNote,
        file: currentFile ?? undefined,
        fileName: currentFile?.name,
        mimeType: currentFile ? inferMimeType(currentFile.name, currentFile.type) : undefined,
        signal: controller.signal,
        onProgress: (percent, stage) =>
          onUpdateCryptoProgress({
            percent,
            stage: sanitizeProgressStage(stage, 'Protection en cours…')
          })
      });

      const binaryCopy = new ArrayBuffer(vlkResult.bytes.byteLength);
      new Uint8Array(binaryCopy).set(vlkResult.bytes);
      const cipher = currentFile
        ? `VLK3-BINARY:${vlkResult.bytes.byteLength}`
        : await (await import('../crypto/vlkStream')).wrapVlk3Armor(vlkResult.bytes);

      const fileBytesForArchive = currentFile
        ? new Uint8Array(await currentFile.arrayBuffer())
        : undefined;
      lastEncryptedFileDataRef.current =
        !settings.autoArchiveOnEncrypt && fileBytesForArchive ? fileBytesForArchive : null;

      const meta: EncryptedEnvelopeMeta = currentFile
        ? {
            contactName: recipient.name,
            contactFingerprint: recipient.empreinte,
            contactSas: recipient.sasCode,
            recipientName: activeDisplayName,
            recipientFingerprint: profil.empreinte,
            recipientSas: profil.sasCode,
            category: getVaultCategoryFromFile(currentFile.name, currentFile.type),
            fileName: currentFile.name,
            mimeType: inferMimeType(currentFile.name, currentFile.type),
            sizeBytes: currentFile.size,
            protocol: 'VLK3',
            msgId: vlkResult.msgId,
            ts: vlkResult.header.ts,
            decryptedMessage: draftNote || `Fichier chiffré : ${currentFile.name}`
          }
        : {
            contactName: recipient.name,
            contactFingerprint: recipient.empreinte,
            contactSas: recipient.sasCode,
            recipientName: activeDisplayName,
            recipientFingerprint: profil.empreinte,
            recipientSas: profil.sasCode,
            category: 'message',
            protocol: 'VLK3',
            msgId: vlkResult.msgId,
            ts: vlkResult.header.ts,
            decryptedMessage: draftNote
          };

      const attachmentName = currentFile
        ? currentFile.name
        : `enveloppe-fasolock-${encryptCount + 1}`;

      setCipherOutput(cipher);
      setLastEncryptedMeta(meta);
      setIsEncryptedFileEnvelope(Boolean(currentFile));
      setMessage('');
      clearAttachedFile();
      setEncryptedAttachment({
        name: attachmentName,
        url: URL.createObjectURL(
          new Blob(
            [currentFile ? binaryCopy : cipher],
            { type: currentFile ? 'application/octet-stream' : 'text/plain' }
          )
        )
      });
      setEncryptCount(c => c + 1);
      setShowCiphertext(settings.revealCipherByDefault && !currentFile);
      setClipboardNote('');

      if (settings.autoArchiveOnEncrypt) {
        try {
          const created = await persistToVault(cipher, meta, 'sent', fileBytesForArchive);
          setCipherArchived(true);
          if (created && settings.securityNotifications) {
            setVaultNotice(
              isSelfRecipient
                ? 'Document ou note protégé(e) archivé(e) dans votre coffre personnel.'
                : `Enveloppe pour ${recipient.name} archivée automatiquement dans votre coffre.`
            );
          }
        } catch (archiveError) {
          setCipherArchived(false);
          setVaultNotice(
            `Enveloppe générée, mais l’archivage local a échoué : ${sanitizeUiErrorMessage(archiveError, 'erreur locale.')}`
          );
        }
      } else {
        setCipherArchived(false);
      }

      setRelayDeliveryNote('');
      if (!isSelfRecipient && recipient.verifiedOutOfBand && onSendViaRelay) {
        if (currentFile && vlkResult.bytes.byteLength > RELAY_MAX_AUTO_FILE_BYTES) {
          setRelayDeliveryNote(
            'Fichier trop volumineux pour le relais automatique (> 16 Mo). Utilisez Télécharger ou Partager.'
          );
        } else {
          setRelayDeliveryNote(`Transmission sécurisée vers ${recipient.name}…`);
          const relayPayload: SendRelayEnvelopeInput = currentFile
            ? {
                id: vlkResult.msgId,
                recipientFingerprint: recipient.empreinte,
                kind: 'file',
                encoding: 'vlk3-binary-b64',
                fileName: `${attachmentName}.vlk`,
                sizeBytes: currentFile.size,
                envelope: bytesToBase64(vlkResult.bytes)
              }
            : {
                id: vlkResult.msgId,
                recipientFingerprint: recipient.empreinte,
                kind: 'message',
                encoding: 'armor',
                sizeBytes: cipher.length,
                envelope: cipher
              };

          void onSendViaRelay(relayPayload).then(res => {
            if (res.ok) {
              const deliveryMsg = res.deliveredLive
                ? `Transmis automatiquement à ${recipient.name} (reçu en direct dans FASOLOCK).`
                : `Transmis au relais chiffré pour ${recipient.name} (s’affichera dès son ouverture de FASOLOCK).`;
              setRelayDeliveryNote(deliveryMsg);
              setClipboardNote(deliveryMsg);
            } else {
              const fallbackMsg = res.error
                ? `${res.error} Vous pouvez toujours copier ou partager l’enveloppe manuellement.`
                : 'Relais indisponible. Vous pouvez copier ou partager l’enveloppe manuellement.';
              setRelayDeliveryNote(fallbackMsg);
            }
          });
        }
      }

      return { cipher, attachmentName, isFile: Boolean(currentFile) };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setClipboardNote('Chiffrement annulé.');
      } else {
        setClipboardNote(sanitizeUiErrorMessage(error, 'Impossible de protéger cet envoi.'));
      }
      return null;
    } finally {
      onClearCryptoController(controller);
      onUpdateCryptoProgress(null);
    }
  }, [
    activeDisplayName,
    attachedFile,
    clearAttachedFile,
    encryptCount,
    isSelfRecipient,
    message,
    onClearCryptoController,
    onSendViaRelay,
    onStartCryptoOperation,
    onUpdateCryptoProgress,
    persistToVault,
    profil,
    selectedRecipient,
    selfRecipientContact,
    setClipboardNote,
    setVaultNotice,
    settings.autoArchiveOnEncrypt,
    settings.revealCipherByDefault,
    settings.securityNotifications,
    unblockedContacts
  ]);

  const shareEncryptedResult = useCallback(async (
    cipher: string,
    attachmentName: string,
    isFile: boolean
  ) => {
    const oneClickUrl = !isFile && !cipher.startsWith('VLK3-BINARY:') ? createOpenMessageUrl(cipher) : null;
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
        if (encryptedAttachment) {
          const response = await fetch(encryptedAttachment.url);
          const blob = await response.blob();
          const vlkFile = new File([blob], `${attachmentName}.vlk`, {
            type: isFile ? 'application/octet-stream' : 'text/plain'
          });
          if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [vlkFile] })) {
            await navigator.share({
              title: 'Enveloppe chiffrée FASOLOCK',
              files: [vlkFile]
            });
            return;
          }
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
      }
    }
  }, [encryptedAttachment]);

  const handleNativeShareEncryptedFile = useCallback(async () => {
    if (!cipherOutput || !encryptedAttachment) return;
    await shareEncryptedResult(cipherOutput, encryptedAttachment.name, isEncryptedFileEnvelope);
  }, [cipherOutput, encryptedAttachment, isEncryptedFileEnvelope, shareEncryptedResult]);

  const handleSaveEncryptedToVault = useCallback(async () => {
    if (!cipherOutput || !lastEncryptedMeta || cipherArchived) return;
    setIsSavingVaultEntry(true);
    try {
      await persistToVault(
        cipherOutput,
        lastEncryptedMeta,
        'sent',
        lastEncryptedFileDataRef.current ?? undefined
      );
      lastEncryptedFileDataRef.current = null;
      setCipherArchived(true);
      setVaultNotice('Enveloppe envoyée enregistrée dans votre coffre.');
    } catch (error) {
      setVaultNotice(error instanceof Error ? error.message : 'Impossible d’enregistrer cette enveloppe.');
    } finally {
      setIsSavingVaultEntry(false);
    }
  }, [cipherArchived, cipherOutput, lastEncryptedMeta, persistToVault, setIsSavingVaultEntry, setVaultNotice]);

  return {
    message,
    setMessage,
    encryptMode,
    setEncryptMode,
    selectedRecipient,
    setSelectedRecipient,
    selectedRecipientContact,
    isRecipientVerified,
    attachedFile,
    attachedPreviewUrl,
    attachedTextContent,
    attachedSafeKind,
    attachedPreviewKind: attachedFile ? attachedSafeKind ?? 'document' : null,
    cipherOutput,
    lastEncryptedMeta,
    encryptedAttachment,
    isEncryptedFileEnvelope,
    showCiphertext,
    setShowCiphertext,
    cipherArchived,
    encryptCount,
    relayDeliveryNote,
    encryptedFileInput,
    canNativeShareFile,
    clearAttachedFile,
    clearCipherResult,
    resetEncryptState,
    handleDraftFileInput,
    performEncrypt,
    handleNativeShareEncryptedFile,
    handleSaveEncryptedToVault
  };
}
