interface SessionEventMap {
  /** The refresh cookie no longer yields a session. */
  expired: undefined;
  /** A token refresh returned tokens of a different user than the one signed in. */
  identityChanged: undefined;
}

type SessionEvent = keyof SessionEventMap;
type Listener = () => void;

const listeners: Record<SessionEvent, Set<Listener>> = {
  expired: new Set(),
  identityChanged: new Set(),
};

/** Process-wide channel for session lifecycle events raised outside React (the API client). */
export const sessionEvents = {
  /** Subscribes to an event and returns the unsubscribe function. */
  on(event: SessionEvent, listener: Listener): () => void {
    listeners[event].add(listener);
    return () => {
      listeners[event].delete(listener);
    };
  },
  emit(event: SessionEvent): void {
    for (const listener of [...listeners[event]]) listener();
  },
};
