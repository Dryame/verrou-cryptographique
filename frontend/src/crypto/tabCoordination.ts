export type TabSyncEvent =
  | { type: 'SESSION_LOCKED'; senderTabId: string; fingerprint?: string }
  | { type: 'CONTACTS_UPDATED'; senderTabId: string; fingerprint: string }
  | { type: 'VAULT_UPDATED'; senderTabId: string; fingerprint: string };

const TAB_CHANNEL_NAME = 'verrou-session-sync';

function createTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const TAB_INSTANCE_ID = createTabId();
const fallbackQueues = new Map<string, Promise<unknown>>();

export function getTabInstanceId(): string {
  return TAB_INSTANCE_ID;
}

export async function withTabLock<T>(lockName: string, task: () => Promise<T>): Promise<T> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav && 'locks' in nav && nav.locks && typeof nav.locks.request === 'function') {
    return nav.locks.request(lockName, { mode: 'exclusive' }, () => task());
  }

  const previous = fallbackQueues.get(lockName) ?? Promise.resolve();
  let releaseCurrent!: () => void;
  const currentGate = new Promise<void>(resolve => {
    releaseCurrent = resolve;
  });
  fallbackQueues.set(
    lockName,
    previous.then(() => currentGate, () => currentGate)
  );

  await previous.catch(() => undefined);
  try {
    return await task();
  } finally {
    releaseCurrent();
    if (fallbackQueues.get(lockName) === currentGate) {
      fallbackQueues.delete(lockName);
    }
  }
}

export function broadcastTabEvent(
  event:
    | { type: 'SESSION_LOCKED'; fingerprint?: string }
    | { type: 'CONTACTS_UPDATED'; fingerprint: string }
    | { type: 'VAULT_UPDATED'; fingerprint: string }
): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(TAB_CHANNEL_NAME);
    const payload: TabSyncEvent = {
      ...event,
      senderTabId: TAB_INSTANCE_ID
    };
    channel.postMessage(payload);
    channel.close();
  } catch {
    // Ignore restricted/private context BroadcastChannel errors
  }
}

export function subscribeTabEvents(
  handler: (event: TabSyncEvent) => void
): () => void {
  if (typeof BroadcastChannel === 'undefined') {
    return () => undefined;
  }
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(TAB_CHANNEL_NAME);
    channel.onmessage = (msg: MessageEvent<unknown>) => {
      const data = msg.data;
      if (!data || typeof data !== 'object') return;
      const evt = data as Partial<TabSyncEvent>;
      if (!evt.type || !evt.senderTabId || evt.senderTabId === TAB_INSTANCE_ID) {
        return;
      }
      if (
        evt.type === 'SESSION_LOCKED' ||
        ((evt.type === 'CONTACTS_UPDATED' || evt.type === 'VAULT_UPDATED') &&
          typeof evt.fingerprint === 'string')
      ) {
        handler(evt as TabSyncEvent);
      }
    };
  } catch {
    return () => undefined;
  }

  return () => {
    try {
      channel?.close();
    } catch {
      // Ignore close error
    }
  };
}
