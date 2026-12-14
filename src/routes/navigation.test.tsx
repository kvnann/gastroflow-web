import { endpoints } from '@kvnann/gastroflow-contracts';
import { createMemoryHistory } from '@tanstack/react-router';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { i18n } from '@/lib/i18n';
import { AppRouter, createAppRouter } from '@/router';
import { endpointUrl, failEndpoint, okEndpoint, okMe, server, testTokens } from '@/test/msw';
import { renderWithProviders, type SessionPreset } from '@/test/render';
import { storePath } from '@/test/fixtures';
import { t } from '@/test/translate';

interface RouteInfo {
  id: string;
  isRoot: boolean;
  options: { component?: unknown; staticData?: { titleKey?: string } };
}

// Layouts only render their children.
const layoutRoutes = new Set([
  '/_app',
  '/_app/b/$businessId',
  '/_app/b/$businessId/s/$storeId',
  '/_app/b/$businessId/s/$storeId/workers',
]);

function documentTitle(pageKey: string): string {
  return t('app:documentTitle', { page: t(pageKey), appName: t('common:appName') });
}

describe('document title', () => {
  test.each<[string, string, SessionPreset]>([
    ['/login', 'auth:login.title', 'anonymous'],
    ['/register', 'auth:register.title', 'anonymous'],
    ['/forgot-password', 'auth:forgot.title', 'anonymous'],
    ['/reset-password?token=abc', 'auth:reset.title', 'anonymous'],
    ['/verify-email?token=title-1', 'app:titles.verifyEmail', 'anonymous'],
    ['/does-not-exist', 'common:notFound.title', 'anonymous'],
    [storePath(), 'nav:dashboard', 'authenticated'],
    [storePath('workers'), 'nav:workers', 'authenticated'],
    ['/onboarding', 'business:onboarding.title', 'authenticated'],
    ['/account', 'account:title', 'authenticated'],
  ])('%s is titled with %s', async (route, key, session) => {
    server.use(okEndpoint(endpoints.auth.verifyEmail));
    renderWithProviders(<AppRouter />, { route, session });
    await waitFor(() => {
      expect(document.title).toBe(documentTitle(key));
    });
  });

  test('follows a language switch', async () => {
    renderWithProviders(<AppRouter />, { route: '/login', session: 'anonymous' });
    await waitFor(() => {
      expect(document.title).toBe(documentTitle('auth:login.title'));
    });
    await i18n.changeLanguage('en');
    await waitFor(() => {
      expect(document.title).toBe(i18n.getFixedT('en')('auth:login.title') + ' · Gastroflow');
    });
  });

  test('every page route names a title that exists in every language', () => {
    const router = createAppRouter({ history: createMemoryHistory() });
    const routes = Object.values(router.routesById as unknown as Record<string, RouteInfo>);
    const pages = routes.filter(
      (route) => !route.isRoot && route.options.component && !layoutRoutes.has(route.id),
    );
    expect(pages.length).toBeGreaterThan(0);
    for (const route of pages) {
      const key = route.options.staticData?.titleKey;
      expect(key, route.id).toBeDefined();
      for (const lng of ['de', 'en']) {
        expect(i18n.exists(key ?? '', { lng }), `${route.id} ${lng}`).toBe(true);
      }
    }
  });
});

describe('page structure', () => {
  test.each([
    ['/login', 'auth:login.title'],
    ['/register', 'auth:register.title'],
    ['/forgot-password', 'auth:forgot.title'],
    ['/reset-password?token=abc', 'auth:reset.title'],
    ['/does-not-exist', 'common:notFound.title'],
  ])('%s has one main and its card title as the h1', async (route, key) => {
    renderWithProviders(<AppRouter />, { route, session: 'anonymous' });
    expect(await screen.findByRole('heading', { level: 1, name: t(key) })).toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
  });

  test.each([
    [storePath(), () => t('home:greeting', { firstName: 'Mia' })],
    ['/account', () => t('account:title')],
  ])('%s has one main, owned by the shell, holding the h1', async (route, heading) => {
    renderWithProviders(<AppRouter />, { route, session: 'authenticated' });
    const h1 = await screen.findByRole('heading', { level: 1, name: heading() });
    const mains = screen.getAllByRole('main');
    expect(mains).toHaveLength(1);
    expect(mains[0]).toHaveAttribute('id', 'content');
    expect(mains[0]).toContainElement(h1);
  });

  test('the shell offers a skip link that focuses the main content', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: storePath(), session: 'authenticated' });
    await screen.findByRole('heading', { level: 1 });
    const skip = screen.getByRole('link', { name: t('app:skipToContent') });
    expect(skip).toHaveAttribute('href', '#content');
    await user.tab();
    expect(skip).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
  });
});

describe('focus after navigation', () => {
  test('the first page load leaves focus alone', async () => {
    renderWithProviders(<AppRouter />, { route: '/login', session: 'anonymous' });
    await screen.findByRole('heading', { level: 1 });
    expect(document.body).toHaveFocus();
  });

  test('following a link focuses the new page heading', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: '/login', session: 'anonymous' });
    await user.click(await screen.findByRole('link', { name: t('auth:login.noAccount') }));
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: t('auth:register.title'),
    });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
  });

  test('signing in focuses the dashboard heading', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(endpointUrl(endpoints.auth.login), () => HttpResponse.json(testTokens)),
      okMe(),
    );
    renderWithProviders(<AppRouter />, { route: '/login', session: 'anonymous' });
    await user.type(
      await screen.findByLabelText(t('auth:login.email')),
      'mia.schneider@example.com',
    );
    await user.type(screen.getByLabelText(t('auth:login.password')), 'correct horse battery');
    await user.click(screen.getByRole('button', { name: t('auth:login.submit') }));
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: t('home:greeting', { firstName: 'Mia' }),
    });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
  });

  test('opening the account page from the user menu focuses its heading', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: storePath(), session: 'authenticated' });
    await user.click(await screen.findByRole('button', { name: new RegExp(t('nav:userMenu')) }));
    await user.click(await screen.findByRole('menuitem', { name: t('nav:account') }));
    const heading = await screen.findByRole('heading', { level: 1, name: t('account:title') });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
  });

  test('the code step of the login focuses the code input', async () => {
    const user = userEvent.setup();
    server.use(failEndpoint(endpoints.auth.login, 401, 'TOTP_REQUIRED'));
    renderWithProviders(<AppRouter />, { route: '/login', session: 'anonymous' });
    await user.type(
      await screen.findByLabelText(t('auth:login.email')),
      'mia.schneider@example.com',
    );
    await user.type(screen.getByLabelText(t('auth:login.password')), 'correct horse battery');
    await user.click(screen.getByRole('button', { name: t('auth:login.submit') }));
    const code = await screen.findByLabelText(t('auth:totp.label'));
    await waitFor(() => {
      expect(code).toHaveFocus();
    });
  });

  test('a card title used inside a page stays a plain title', async () => {
    renderWithProviders(<AppRouter />, { route: '/account', session: 'authenticated' });
    await screen.findByRole('heading', { level: 1, name: t('account:title') });
    const security = screen.getByRole('region', { name: t('account:security.title') });
    expect(within(security).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(within(security).getByText(t('account:twoFactor.title'))).toBeInTheDocument();
  });
});
