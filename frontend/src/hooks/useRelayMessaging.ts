import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProfilLocal } from '../crypto/cryptoService';
import {
  RelayClient,
  type IncomingRelayEnvelope,
  type RelayConnectionStatus,
  type SendRelayEnvelopeInput,
  type SendRelayEnvelopeResult,
} from '../crypto/relayClient';

interface UseRelayMessagingOptions {
  isUnlocked: boolean;
  profil: ProfilLocal | null;
}

export function useRelayMessaging({ isUnlocked, profil }: UseRelayMessagingOptions) {
  const [status, setStatus] = useState<RelayConnectionStatus>('idle');
  const [incomingEnvelopes, setIncomingEnvelopes] = useState<IncomingRelayEnvelope[]>([]);
  const clientRef = useRef<RelayClient | null>(null);

  useEffect(() => {
    if (!isUnlocked || !profil) {
      if (clientRef.current) {
        clientRef.current.disconnect();
        clientRef.current = null;
      }
      setStatus('idle');
      setIncomingEnvelopes([]);
      return;
    }

    const client = new RelayClient(profil, {
      onStatusChange: nextStatus => {
        setStatus(nextStatus);
      },
      onEnvelope: envelope => {
        setIncomingEnvelopes(prev => {
          if (prev.some(item => item.id === envelope.id)) {
            return prev;
          }
          const next = [envelope, ...prev];
          next.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          return next;
        });
      },
    });

    clientRef.current = client;
    client.connect();

    const handleOnline = () => {
      client.syncPending();
    };
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('online', handleOnline);
      client.disconnect();
      if (clientRef.current === client) {
        clientRef.current = null;
      }
    };
  }, [isUnlocked, profil]);

  const sendEncryptedViaRelay = useCallback(
    async (input: SendRelayEnvelopeInput): Promise<SendRelayEnvelopeResult> => {
      const client = clientRef.current;
      if (!client) {
        return { ok: false, error: 'Relais non connecté.' };
      }
      return client.sendEnvelope(input);
    },
    []
  );

  const ackIncoming = useCallback(async (id: string) => {
    const cleanId = id.toLowerCase();
    setIncomingEnvelopes(prev => prev.filter(item => item.id !== cleanId));
    await clientRef.current?.ackEnvelope(cleanId);
  }, []);

  const dismissIncoming = useCallback(async (id: string) => {
    await ackIncoming(id);
  }, [ackIncoming]);

  const resetRelayState = useCallback(() => {
    if (clientRef.current) {
      clientRef.current.disconnect();
      clientRef.current = null;
    }
    setStatus('idle');
    setIncomingEnvelopes([]);
  }, []);

  return {
    relayStatus: status,
    incomingEnvelopes,
    incomingCount: incomingEnvelopes.length,
    sendEncryptedViaRelay,
    ackIncoming,
    dismissIncoming,
    resetRelayState,
  };
}
