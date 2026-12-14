import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { toast } from 'sonner';
import { tokenStore } from '@/lib/api';
import { i18n, initI18n } from '@/lib/i18n';
import { resetFakeIo } from './fake-io';
import { server } from './msw';
import { okEmptyNotifications } from './notifications';
import { installIntersectionObserver } from './intersection';
import { matchMediaMock, resetViewport } from './viewport';

await initI18n('de');

// No test opens a real WebSocket; sockets are inspected and driven through `fake-io`.
vi.mock('socket.io-client', async () => ({ io: (await import('./fake-io')).fakeIo }));

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
  // The bell is on every page of the shell; tests override these where they care.
  server.resetHandlers(...okEmptyNotifications());
});

afterEach(async () => {
  cleanup();
  resetFakeIo();
  resetViewport();
  localStorage.clear();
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
Object.defineProperty(window, 'matchMedia', { writable: true, value: matchMediaMock });

// The router scrolls to the top on navigation; jsdom only logs "not implemented" for it.
window.scrollTo = vi.fn();

// Radix popper (tooltips, menus) observes its anchor size; jsdom has no ResizeObserver.
globalThis.ResizeObserver = class {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
};

// The team list loads its next page when its end scrolls into view; jsdom cannot observe that.
installIntersectionObserver();
