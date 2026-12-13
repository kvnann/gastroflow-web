import { z } from 'zod';

const CHANNEL_NAME = 'gf.session';
const STORAGE_KEY = 'gf.session.event';

// Only the event and the user id cross tabs; tokens never leave the tab that holds them.
const messageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('signedIn'), userId: z.string().min(1) }),
  z.object({ type: z.literal('signedOut') }),
]);

export type SessionMessage = z.infer<typeof messageSchema>;

export interface SessionBroadcast {
  /** Tells every other tab of this origin; the sending tab does not receive its own message. */
  post(message: SessionMessage): void;
  close(): void;
}

function parse(data: unknown): SessionMessage | null {
  const parsed = messageSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/** Opens the cross-tab session channel; `onMessage` receives sign-ins and sign-outs of other tabs. */
export function openSessionBroadcast(
  onMessage: (message: SessionMessage) => void,
): SessionBroadcast {
  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      const message = parse(event.data);
      if (message) onMessage(message);
    };
    return {
      post: (message) => {
        channel.postMessage(message);
      },
      close: () => {
        channel.close();
      },
    };
  }

  // Without BroadcastChannel, a storage write raises `storage` in every other tab of the origin.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || event.newValue === null) return;
    let data: unknown;
    try {
      data = JSON.parse(event.newValue);
    } catch {
      return;
    }
    const message = parse(data);
    if (message) onMessage(message);
  };
  window.addEventListener('storage', onStorage);
  return {
    post: (message) => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(message));
        // Removed at once: the event is already queued, and the user id need not stay stored.
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Storage disabled: other tabs notice the change on their next refresh.
      }
    },
    close: () => {
      window.removeEventListener('storage', onStorage);
    },
  };
}
