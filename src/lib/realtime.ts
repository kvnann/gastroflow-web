import {
  notificationCreatedEventSchema,
  realtimeEvents,
  realtimePath,
  shiftsChangedEventSchema,
  type NotificationCreatedEvent,
  type ShiftsChangedEvent,
} from '@kvnann/gastroflow-contracts';
import { io, type Socket } from 'socket.io-client';
import type { z } from 'zod';

export interface StoreRef {
  businessId: string;
  storeId: string;
}

interface EventPayloads {
  [realtimeEvents.shiftsChanged]: ShiftsChangedEvent;
  [realtimeEvents.notificationCreated]: NotificationCreatedEvent;
}

export type RealtimeEvent = keyof EventPayloads;

const schemas: { [E in RealtimeEvent]: z.ZodType<EventPayloads[E]> } = {
  [realtimeEvents.shiftsChanged]: shiftsChangedEventSchema,
  [realtimeEvents.notificationCreated]: notificationCreatedEventSchema,
};

export interface RealtimeOptions {
  /** Origin of the API; the Socket.IO path comes from the contracts. */
  url: string;
  /** Called for every (re)connection attempt; must resolve a token that is valid now. */
  getToken: () => Promise<string | null>;
  /** Replaces `io`; tests inject a fake. */
  connect?: typeof io;
}

export interface Realtime {
  /** Joins the store's rooms (again after every reconnect); the returned function leaves them. */
  subscribeStore(store: StoreRef): () => void;
  /** Listens to one server event; payloads that fail the contract are dropped. */
  on<E extends RealtimeEvent>(event: E, handler: (payload: EventPayloads[E]) => void): () => void;
  /** Called after every connection except the first; events may have been missed meanwhile. */
  onReconnect(handler: () => void): () => void;
  close(): void;
}

const RETRY_BASE_MS = 1_000;
const RETRY_MAX_MS = 30_000;

/**
 * One WebSocket-only Socket.IO connection. The handshake token is requested again for every
 * attempt, so a reconnect after the server dropped an expired token carries a fresh one.
 */
export function createRealtime(options: RealtimeOptions): Realtime {
  let closed = false;
  const socket: Socket = (options.connect ?? io)(options.url, {
    path: realtimePath,
    transports: ['websocket'],
    auth: (send) => {
      if (closed) return;
      options
        .getToken()
        .catch(() => null)
        .then(
          (token) => {
            send({ token: token ?? '' });
          },
          () => undefined,
        );
    },
  });

  let current: StoreRef | null = null;
  let attempts = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const join = (store: StoreRef): void => {
    socket.emit(realtimeEvents.subscribeStore, store);
  };
  const leave = (store: StoreRef): void => {
    socket.emit(realtimeEvents.unsubscribeStore, store);
  };

  // Socket.IO only retries on its own after transport failures; a server-side disconnect (token
  // expiry) and a rejected handshake need a manual connect, which asks for a new token.
  const reconnectLater = (): void => {
    if (closed || socket.active) return;
    clearTimeout(retry);
    const delay = Math.min(RETRY_BASE_MS * 2 ** attempts, RETRY_MAX_MS);
    attempts += 1;
    retry = setTimeout(() => {
      if (!closed) socket.connect();
    }, delay);
  };

  let connectedOnce = false;
  const reconnectHandlers = new Set<() => void>();
  socket.on('connect', () => {
    attempts = 0;
    if (current) join(current);
    if (connectedOnce) for (const handler of [...reconnectHandlers]) handler();
    connectedOnce = true;
  });
  socket.on('disconnect', (reason) => {
    if (reason === 'io server disconnect') {
      attempts = 0;
      if (!closed) socket.connect();
    } else {
      reconnectLater();
    }
  });
  socket.on('connect_error', reconnectLater);

  return {
    subscribeStore(store) {
      if (
        current &&
        (current.businessId !== store.businessId || current.storeId !== store.storeId)
      ) {
        if (socket.connected) leave(current);
      }
      const mine = { ...store };
      current = mine;
      if (socket.connected) join(mine);
      return () => {
        if (current !== mine) return;
        current = null;
        if (socket.connected) leave(mine);
      };
    },
    on(event, handler) {
      const schema = schemas[event];
      const listener = (raw: unknown): void => {
        const parsed = schema.safeParse(raw);
        if (parsed.success) handler(parsed.data);
      };
      const name: string = event;
      socket.on(name, listener);
      return () => {
        socket.off(name, listener);
      };
    },
    onReconnect(handler) {
      reconnectHandlers.add(handler);
      return () => {
        reconnectHandlers.delete(handler);
      };
    },
    close() {
      closed = true;
      reconnectHandlers.clear();
      clearTimeout(retry);
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
