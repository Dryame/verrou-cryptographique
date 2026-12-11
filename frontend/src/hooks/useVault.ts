import { useCallback, useEffect, useState } from 'react';
import type { ProfilLocal } from '../crypto/cryptoService';
import { subscribeTabEvents } from '../crypto/tabCoordination';
import {
  inspectStorageState,
  requestPersistentStorage,
  type StorageDiagnosticsSnapshot
} from '../crypto/vaultDatabaseV2';
import {
  deleteVaultEntry,
  listVaultEntries,
  saveChunkedFileVaultEntry,
  saveVaultEntry,
  type VaultCategory,
  type VaultEntry
} from '../crypto/vaultStore';

export interface EncryptedEnvelopeMeta {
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
  protocol?: 'VLK2' | 'VLK3';
  msgId?: string;
  ts?: number;
  decryptedMessage?: string;
}

interface UseVaultOptions {
  isUnlocked: boolean;
  profil: ProfilLocal | null;
  activeDisplayName: string;
}

export function useVault({ isUnlocked, profil, activeDisplayName }: UseVaultOptions) {
  const [vaultEntries, setVaultEntries] = useState<VaultEntry[]>([]);
  const [vaultNotice, setVaultNotice] = useState('');
  const [isSavingVaultEntry, setIsSavingVaultEntry] = useState(false);
  const [storageDiagnostics, setStorageDiagnostics] = useState<StorageDiagnosticsSnapshot | null>(null);

  const resetVaultState = useCallback(() => {
    setVaultEntries([]);
    setVaultNotice('');
    setStorageDiagnostics(null);
    setIsSavingVaultEntry(false);
  }, []);

  const refreshStorageDiagnostics = useCallback(async (fingerprint: string) => {
    try {
      const snapshot = await inspectStorageState(fingerprint);
      setStorageDiagnostics(snapshot);
    } catch (error) {
      setVaultNotice(
        error instanceof Error
          ? `Diagnostic de stockage indisponible : ${error.message}`
          : 'Diagnostic de stockage indisponible.'
      );
    }
  }, []);

  useEffect(() => {
    const fingerprint = profil?.empreinte;
    if (!isUnlocked || !fingerprint) return;

    let cancelled = false;

    const hydrateVault = async () => {
      await requestPersistentStorage();
      try {
        const entries = await listVaultEntries(fingerprint);
        if (!cancelled) {
          setVaultEntries(entries);
        }
      } catch (error) {
        if (!cancelled) {
          setVaultNotice(
            error instanceof Error
              ? `Erreur critique du coffre : ${error.message}`
              : 'Impossible de déchiffrer les archives du coffre.'
          );
        }
      }
      if (!cancelled) {
        await refreshStorageDiagnostics(fingerprint);
      }
    };

    void hydrateVault();

    const unsubscribe = subscribeTabEvents(event => {
      if (event.type === 'VAULT_UPDATED' && event.fingerprint === fingerprint && !cancelled) {
        void listVaultEntries(fingerprint)
          .then(entries => {
            if (!cancelled) {
              setVaultEntries(entries);
            }
          })
          .catch(() => undefined);
        void refreshStorageDiagnostics(fingerprint);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isUnlocked, profil?.empreinte, refreshStorageDiagnostics]);

  const persistToVault = useCallback(async (
    ciphertextValue: string,
    meta: EncryptedEnvelopeMeta,
    direction: 'received' | 'sent',
    fileData?: Uint8Array,
    markReceivedSeen = direction === 'received'
  ): Promise<boolean> => {
    if (!profil) return false;
    if (fileData && meta.protocol === 'VLK3') {
      const { entry, created } = await saveChunkedFileVaultEntry({
        identityFingerprint: profil.empreinte,
        fileData,
        ciphertextEnvelope: ciphertextValue.startsWith('VLK3:') ? ciphertextValue : '',
        metadata: {
          direction,
          contactName: meta.contactName,
          contactFingerprint: meta.contactFingerprint,
          contactSas: meta.contactSas,
          recipientFingerprint: meta.recipientFingerprint,
          recipientSas: meta.recipientSas,
          category: meta.category,
          fileName: meta.fileName,
          mimeType: meta.mimeType,
          sizeBytes: meta.sizeBytes,
          protocol: 'VLK3',
          msgId: meta.msgId,
          ts: meta.ts,
          decryptedMessage: meta.decryptedMessage
        },
        markReceivedSeen
      });
      if (created) {
        setVaultEntries(current => [entry, ...current]);
      }
      void refreshStorageDiagnostics(profil.empreinte);
      return created;
    }

    const { entry, created } = await saveVaultEntry(
      profil.empreinte,
      ciphertextValue,
      {
        direction,
        contactName: meta.contactName,
        contactFingerprint: meta.contactFingerprint,
        contactSas: meta.contactSas,
        recipientFingerprint: meta.recipientFingerprint,
        recipientSas: meta.recipientSas,
        category: meta.category,
        fileName: meta.fileName,
        mimeType: meta.mimeType,
        sizeBytes: meta.sizeBytes,
        protocol: meta.protocol ?? (ciphertextValue.startsWith('VLK3:') ? 'VLK3' : 'VLK2'),
        msgId: meta.msgId,
        ts: meta.ts,
        decryptedMessage: meta.decryptedMessage
      },
      undefined,
      { markReceivedSeen }
    );
    if (created) {
      setVaultEntries(current => [entry, ...current]);
    }
    void refreshStorageDiagnostics(profil.empreinte);
    return created;
  }, [profil, refreshStorageDiagnostics]);

  const handleDeleteVaultEntry = useCallback(async (id: string) => {
    if (!profil) return;
    try {
      await deleteVaultEntry(profil.empreinte, id);
      setVaultEntries(current => current.filter(entry => entry.id !== id));
      setVaultNotice('Archive supprimée du coffre.');
    } catch (error) {
      setVaultNotice(error instanceof Error ? error.message : 'Impossible de supprimer cette archive du coffre.');
    }
  }, [profil]);

  const handleExportVault = useCallback(() => {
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
  }, [activeDisplayName, vaultEntries]);

  const handleRequestStoragePersist = useCallback(async () => {
    if (!profil) return;
    await requestPersistentStorage();
    await refreshStorageDiagnostics(profil.empreinte);
  }, [profil, refreshStorageDiagnostics]);

  return {
    vaultEntries,
    vaultNotice,
    setVaultNotice,
    isSavingVaultEntry,
    setIsSavingVaultEntry,
    storageDiagnostics,
    refreshStorageDiagnostics,
    persistToVault,
    handleDeleteVaultEntry,
    handleExportVault,
    handleRequestStoragePersist,
    resetVaultState
  };
}
