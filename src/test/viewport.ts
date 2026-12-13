type Listener = (event: MediaQueryListEvent) => void;

const DESKTOP_WIDTH = 1280;
let width = DESKTOP_WIDTH;
const queries = new Set<{ query: MediaQueryList; listeners: Set<Listener> }>();

function matches(media: string): boolean {
  const max = /\(max-width:\s*(\d+)px\)/.exec(media);
  return max?.[1] !== undefined && width <= Number(max[1]);
}

/** Minimal `matchMedia` for jsdom that follows `setViewport`; only `max-width` queries match. */
export function matchMediaMock(media: string): MediaQueryList {
  const listeners = new Set<Listener>();
  const query = {
    get matches() {
      return matches(media);
    },
    media,
    onchange: null,
    addEventListener: (_type: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
    dispatchEvent: () => true,
  } as unknown as MediaQueryList;
  queries.add({ query, listeners });
  return query;
}

/** Sets the simulated viewport width and notifies matchMedia listeners. */
export function setViewport(next: number): void {
  width = next;
  for (const { query, listeners } of queries) {
    for (const listener of listeners)
      listener({ matches: query.matches, media: query.media } as MediaQueryListEvent);
  }
}

export function resetViewport(): void {
  width = DESKTOP_WIDTH;
  queries.clear();
}
