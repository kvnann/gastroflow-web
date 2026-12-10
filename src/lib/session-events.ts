interface SessionEventMap {
  expired: undefined;
}

type Listener = () => void;

const listeners: { [K in keyof SessionEventMap]: Set<Listener> } = { expired: new Set() };

/** Process-wide channel for session lifecycle events raised outside React (the API client). */
export const sessionEvents = {
  /** Subscribes to an event and returns the unsubscribe function. */
  on(event: keyof SessionEventMap, listener: Listener): () => void {
    listeners[event].add(listener);
    return () => {
      listeners[event].delete(listener);
    };
  },
  emit(event: keyof SessionEventMap): void {
    for (const listener of [...listeners[event]]) listener();
  },
};
