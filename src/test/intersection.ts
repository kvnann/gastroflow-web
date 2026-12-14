const callbacks = new Map<object, IntersectionObserverCallback>();

/** jsdom has no IntersectionObserver; this one reports only when a test calls `scrollIntoView`. */
class FakeIntersectionObserver {
  readonly root = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds = [];
  constructor(callback: IntersectionObserverCallback) {
    callbacks.set(this, callback);
  }
  observe = (): void => undefined;
  unobserve = (): void => undefined;
  disconnect(): void {
    callbacks.delete(this);
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

export function installIntersectionObserver(): void {
  globalThis.IntersectionObserver = FakeIntersectionObserver;
}

/** Reports every observed element as scrolled into view. */
export function scrollIntoView(): void {
  for (const [observer, callback] of callbacks) {
    callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      observer as IntersectionObserver,
    );
  }
}
