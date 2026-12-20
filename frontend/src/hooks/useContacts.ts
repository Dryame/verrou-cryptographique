import { useCallback, useEffect, useState } from 'react';
import { lireCarteContact, type ProfilLocal } from '../crypto/cryptoService';
import {
  listStoredContacts,
  saveStoredContact,
  setContactOutOfBandVerified
} from '../crypto/contactsStore';
import { isRegistryActive, verifierIdentiteActive } from '../crypto/recoveryRegistry';
import { subscribeTabEvents } from '../crypto/tabCoordination';
import type { Contact } from '../types/workspace';

interface UseContactsOptions {
  isUnlocked: boolean;
  profil: ProfilLocal | null;
  onContactsMutated?: (fingerprint: string) => void;
  onContactAdded?: (contact: Contact) => void;
}

export function useContacts({
  isUnlocked,
  profil,
  onContactsMutated,
  onContactAdded
}: UseContactsOptions) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactsLoadedForFingerprint, setContactsLoadedForFingerprint] = useState<string | null>(null);
  const [contactsLoadError, setContactsLoadError] = useState('');

  const resetContactsState = useCallback(() => {
    setContacts([]);
    setContactsLoadedForFingerprint(null);
    setContactsLoadError('');
  }, []);

  const loadContactsForIdentity = useCallback(async (fingerprint: string): Promise<void> => {
    try {
      const storedContacts = await listStoredContacts(fingerprint);
      setContacts(storedContacts);
      setContactsLoadError('');
      setContactsLoadedForFingerprint(fingerprint);
    } catch (error) {
      setContactsLoadError(
        error instanceof Error
          ? `Erreur critique des contacts : ${error.message}`
          : 'Impossible de déchiffrer vos contacts enregistrés.'
      );
      setContactsLoadedForFingerprint(fingerprint);
    }
  }, []);

  useEffect(() => {
    const fingerprint = profil?.empreinte;
    if (!isUnlocked || !fingerprint) return;

    let cancelled = false;
    void listStoredContacts(fingerprint)
      .then(stored => {
        if (!cancelled) {
          setContacts(stored);
          setContactsLoadError('');
          setContactsLoadedForFingerprint(fingerprint);
        }
      })
      .catch(error => {
        if (!cancelled) {
          setContactsLoadError(
            error instanceof Error
              ? `Erreur critique des contacts : ${error.message}`
              : 'Impossible de déchiffrer vos contacts enregistrés.'
          );
          setContactsLoadedForFingerprint(fingerprint);
        }
      });

    const unsubscribe = subscribeTabEvents(event => {
      if (event.type === 'CONTACTS_UPDATED' && event.fingerprint === fingerprint && !cancelled) {
        void listStoredContacts(fingerprint)
          .then(stored => {
            if (!cancelled) {
              setContacts(stored);
              setContactsLoadError('');
            }
          })
          .catch(() => undefined);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isUnlocked, profil?.empreinte]);

  const handleAddContact = useCallback(async (name: string, cardText: string) => {
    if (!profil) {
      throw new Error('Déverrouillez votre session avant d’ajouter un contact.');
    }
    const carte = await lireCarteContact(cardText.trim());
    if (isRegistryActive()) {
      await verifierIdentiteActive(carte);
    }
    const contact: Contact = {
      id: `${Date.now()}-${carte.empreinte.slice(0, 8)}`,
      name: name.trim() || carte.prenom,
      clePubChiffrement: carte.clePubChiffrement,
      clePubSignature: carte.clePubSignature,
      empreinte: carte.empreinte,
      sasCode: carte.sasCode,
      verifiedOutOfBand: false
    };
    const savedContact = await saveStoredContact(profil.empreinte, contact);
    setContacts(current => [
      savedContact,
      ...current.filter(existing => existing.empreinte !== savedContact.empreinte)
    ]);
    setContactsLoadError('');
    onContactAdded?.(savedContact);
    onContactsMutated?.(profil.empreinte);
  }, [onContactAdded, onContactsMutated, profil]);

  const handleToggleContactVerified = useCallback(async (contactId: string, verified: boolean) => {
    if (!profil) return;
    try {
      const updated = await setContactOutOfBandVerified(profil.empreinte, contactId, verified);
      setContacts(current => current.map(item => (item.id === contactId ? updated : item)));
      setContactsLoadError('');
    } catch (error) {
      setContactsLoadError(
        error instanceof Error
          ? error.message
          : 'Impossible de mettre à jour la vérification du contact.'
      );
    }
  }, [profil]);

  return {
    contacts,
    contactsLoadedForFingerprint,
    contactsLoadError,
    setContactsLoadError,
    loadContactsForIdentity,
    handleAddContact,
    handleToggleContactVerified,
    resetContactsState
  };
}
