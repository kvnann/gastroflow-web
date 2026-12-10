import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { toast } from 'sonner';
import { tokenStore } from '@/lib/api';
import { i18n, initI18n } from '@/lib/i18n';
import { server } from './msw';

await initI18n('de');

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(async () => {
  cleanup();
  // Toasts live in a module-level store and would otherwise leak into the next test.
  toast.dismiss();
  server.resetHandlers();
  await tokenStore.clear();
  await i18n.changeLanguage('de');
});

afterAll(() => {
  server.close();
});

// jsdom does not implement matchMedia; the breakpoint hook relies on it.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string): Omit<MediaQueryList, 'addListener' | 'removeListener'> => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }),
});

// The router scrolls to the top on navigation; jsdom only logs "not implemented" for it.
window.scrollTo = vi.fn();
