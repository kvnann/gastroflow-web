import { endpoints, type Me } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, test } from 'vitest';
import { i18n } from '@/lib/i18n';
import { AppRouter } from '@/router';
import { endpointUrl, failEndpoint, okEndpoint, okRefresh, server, testMe } from '@/test/msw';
import { location, renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

let requests: { path: string; body: unknown }[] = [];

beforeEach(() => {
  requests = [];
});

function lastRequest(path: string): { body: unknown } {
  const found = requests.filter((request) => request.path === path).at(-1);
  if (!found) throw new Error(`No request to ${path}`);
  return found;
}

/** A stateful profile: PATCH merges into it and later GETs see the change. */
async function renderAccount(initial: Partial<Me> = {}, patchGate?: Promise<void>) {
  let me: Me = { ...testMe, ...initial };
  server.use(
    okRefresh(),
    http.get(endpointUrl(endpoints.me.get), () => HttpResponse.json(me)),
    http.patch(endpointUrl(endpoints.me.update), async ({ request }) => {
      const body = (await request.json()) as Partial<Me>;
      requests.push({ path: '/v1/me', body });
      await patchGate;
      me = { ...me, ...body };
      return HttpResponse.json(me);
    }),
  );
  renderWithProviders(<AppRouter />, { route: '/account' });
  await screen.findByRole('heading', { level: 1, name: t('account:title') });
}

function acceptPatches() {
  server.use(
    http.patch(endpointUrl(endpoints.me.update), async ({ request }) => {
      const body = (await request.json()) as Partial<Me>;
      return HttpResponse.json({ ...testMe, ...body });
    }),
  );
}

describe('profile form', () => {
  test('changing language updates UI immediately and saves', async () => {
    const user = userEvent.setup();
    await renderAccount();
    await user.selectOptions(screen.getByLabelText(t('common:language')), 'Englisch');
    await user.click(screen.getByRole('button', { name: i18n.getFixedT('de')('common:save') }));
    expect(
      await screen.findByRole('button', { name: i18n.getFixedT('en')('common:save') }),
    ).toBeInTheDocument();
    expect(lastRequest('/v1/me').body).toEqual({ locale: 'en' });
    expect(i18n.language).toBe('en');
  });

  test('sends only the fields that changed', async () => {
    const user = userEvent.setup();
    await renderAccount();
    const first = screen.getByLabelText(t('account:profile.firstName'));
    await user.clear(first);
    await user.type(first, 'Lena');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await screen.findByText(t('common:saved'));
    expect(lastRequest('/v1/me').body).toEqual({ firstName: 'Lena' });
    expect(screen.getByRole('button', { name: t('common:save') })).toBeDisabled();
  });

  test('save is disabled while nothing changed and the email is read-only', async () => {
    await renderAccount();
    expect(screen.getByRole('button', { name: t('common:save') })).toBeDisabled();
    expect(screen.getByLabelText(t('account:profile.email'))).toHaveValue(testMe.email);
    expect(screen.getByLabelText(t('account:profile.email'))).toHaveAttribute('readonly');
  });

  test('a failed save keeps the old language and shows the error', async () => {
    const user = userEvent.setup();
    await renderAccount();
    server.use(failEndpoint(endpoints.me.update, 500, 'INTERNAL'));
    await user.selectOptions(screen.getByLabelText(t('common:language')), 'Englisch');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('errors:INTERNAL'));
    expect(i18n.language).toBe('de');
  });

  test('a failed save is shown in the form, not as a toast, and clears on the next save', async () => {
    const user = userEvent.setup();
    await renderAccount();
    server.use(failEndpoint(endpoints.me.update, 500, 'INTERNAL'));
    const first = screen.getByLabelText(t('account:profile.firstName'));
    await user.clear(first);
    await user.type(first, 'Lena');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    const form = screen.getByRole('button', { name: t('common:save') }).closest('form');
    expect(await screen.findByRole('alert')).toHaveTextContent(t('errors:INTERNAL'));
    expect(form).toContainElement(screen.getByRole('alert'));
    expect(document.querySelector('[data-sonner-toast]')).toBeNull();

    acceptPatches();
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await screen.findByText(t('common:saved'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('an unverified email offers a resend button', async () => {
    const user = userEvent.setup();
    await renderAccount({ emailVerified: false });
    server.use(okEndpoint(endpoints.auth.resendVerification));
    expect(screen.getByText(t('auth:verify.notVerified'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('auth:verify.resend') }));
    expect(await screen.findByText(t('auth:verify.resent'))).toBeInTheDocument();
  });

  test('resend rate limit shows the translated error', async () => {
    const user = userEvent.setup();
    await renderAccount({ emailVerified: false });
    server.use(failEndpoint(endpoints.auth.resendVerification, 429, 'RATE_LIMITED'));
    await user.click(screen.getByRole('button', { name: t('auth:verify.resend') }));
    expect(await screen.findByText(t('errors:RATE_LIMITED'))).toBeInTheDocument();
  });

  test('a verified email shows no resend button', async () => {
    await renderAccount();
    expect(screen.queryByRole('button', { name: t('auth:verify.resend') })).not.toBeInTheDocument();
  });

  test('a slow save does not switch language after the user signed out', async () => {
    const user = userEvent.setup();
    let releasePatch: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      releasePatch = resolve;
    });
    await renderAccount({}, gate);
    server.use(okEndpoint(endpoints.auth.logout));
    await user.selectOptions(screen.getByLabelText(t('common:language')), 'Englisch');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(requests).toHaveLength(1);
    });
    await user.click(screen.getByRole('button', { name: new RegExp(testMe.firstName) }));
    await user.click(await screen.findByRole('menuitem', { name: t('nav:logout') }));
    await waitFor(() => {
      expect(location()).toBe('/login');
    });
    // The save is held open until the sign-out is complete, so the order is not left to timers.
    releasePatch();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(i18n.language).toBe('de');
  });
});
