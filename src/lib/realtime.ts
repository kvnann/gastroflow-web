import {
  notificationCreatedEventSchema,
  realtimeEvents,
  realtimePath,
  scheduleRunUpdatedEventSchema,
  shiftsChangedEventSchema,
  timeStatusEventSchema,
  type NotificationCreatedEvent,
  type ScheduleRunUpdatedEvent,
  type ShiftsChangedEvent,
  type TimeStatusEvent,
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
  [realtimeEvents.scheduleRunUpdated]: ScheduleRunUpdatedEvent;
  [realtimeEvents.timeStatus]: TimeStatusEvent;
}

export type RealtimeEvent = keyof EventPayloads;

const schemas: { [E in RealtimeEvent]: z.ZodType<EventPayloads[E]> } = {
  [realtimeEvents.shiftsChanged]: shiftsChangedEventSchema,
  [realtimeEvents.notificationCreated]: notificationCreatedEventSchema,
  [realtimeEvents.scheduleRunUpdated]: scheduleRunUpdatedEventSchema,
  [realtimeEvents.timeStatus]: timeStatusEventSchema,
};

export interface RealtimeOptions {
  /** Origin of the API; the Socket.IO path comes from the contracts. */
  url: string;
  /**
   * Called for every (re)connection attempt; must resolve a token that is valid now. `force` is
   * set after the server refused the previous handshake: the token must then be renewed even if it
   * looks valid, and `null` means the session is gone.
   */
  getToken: (options: { force: boolean }) => Promise<string | null>;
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
/** Refused handshakes in a row (each with a renewed token) after which the connection is dropped. */
const MAX_REFUSED_HANDSHAKES = 3;

/**
 * One WebSocket-only Socket.IO connection. The handshake token is requested again for every
 * attempt, so a reconnect after the server dropped an expired token carries a fresh one.
 */
export function createRealtime(options: RealtimeOptions): Realtime {
  let closed = false;
  let forceRefresh = false;
  let refused = 0;
  let gaveUp = false;
  const socket: Socket = (options.connect ?? io)(options.url, {
    path: realtimePath,
    transports: ['websocket'],
    auth: (send) => {
      if (closed) return;
      const force = forceRefresh;
      forceRefresh = false;
      options
        .getToken({ force })
        .catch(() => null)
        .then(
          (token) => {
            // A forced renewal that finds no session means it was revoked or ended elsewhere.
            if (force && token === null) gaveUp = true;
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
    if (closed || gaveUp || socket.active) return;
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
    refused = 0;
    if (current) join(current);
    if (connectedOnce) for (const handler of [...reconnectHandlers]) handler();
    connectedOnce = true;
  });
  socket.on('disconnect', (reason) => {
    if (reason === 'io server disconnect') {
      attempts = 0;
      forceRefresh = true;
      if (!closed && !gaveUp) socket.connect();
    } else {
      reconnectLater();
    }
  });
  socket.on('connect_error', (error: Error) => {
    if (error.message === 'UNAUTHENTICATED') {
      // The server's clock decides, so the next handshake renews the token whatever ours says.
      forceRefresh = true;
      refused += 1;
      if (refused >= MAX_REFUSED_HANDSHAKES) gaveUp = true;
    }
    reconnectLater();
  });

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
