import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { endpointUrl, failEndpoint, okMe, server, testTokens } from '@/test/msw';
import { location, renderWithProviders } from '@/test/render';
import { storePath } from '@/test/fixtures';
import { t } from '@/test/translate';
import { trackLogout } from '@/lib/pending-logout';
import { AppRouter } from '@/router';

async function renderLogin(route = '/login') {
  const user = userEvent.setup();
  renderWithProviders(<AppRouter />, { route, session: 'anonymous' });
  await screen.findByLabelText(t('auth:login.email'));
  return user;
}

async function submitCredentials(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(t('auth:login.email')), 'mia.schneider@example.com');
  await user.type(screen.getByLabelText(t('auth:login.password')), 'correct horse battery');
  await user.click(screen.getByRole('button', { name: t('auth:login.submit') }));
}

describe('login form', () => {
  test('shows the totp step when required', async () => {
    server.use(failEndpoint(endpoints.auth.login, 401, 'TOTP_REQUIRED'));
    const user = await renderLogin();
    await submitCredentials(user);
    expect(await screen.findByLabelText(t('auth:totp.label'))).toBeInTheDocument();
  });

  test('sends email, password and totpCode in the totp step and signs in', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(endpointUrl(endpoints.auth.login), async ({ request }) => {
        const body = (await request.json()) as { totpCode?: string };
        bodies.push(body);
        if (!body.totpCode) {
          return HttpResponse.json({ code: 'TOTP_REQUIRED', message: 'x' }, { status: 401 });
        }
        return HttpResponse.json(testTokens);
      }),
      okMe(),
    );
    const user = await renderLogin();
    await submitCredentials(user);
    await user.type(await screen.findByLabelText(t('auth:totp.label')), '123456');
    await user.click(screen.getByRole('button', { name: t('auth:login.submit') }));
    await waitFor(() => {
      expect(location()).toBe(storePath());
    });
    expect(bodies).toEqual([
      { email: 'mia.schneider@example.com', password: 'correct horse battery' },
      { email: 'mia.schneider@example.com', password: 'correct horse battery', totpCode: '123456' },
    ]);
  });

  test('keeps the code step on TOTP_INVALID', async () => {
    server.use(
      http.post(endpointUrl(endpoints.auth.login), async ({ request }) => {
        const body = (await request.json()) as { totpCode?: string };
        return HttpResponse.json(
          { code: body.totpCode ? 'TOTP_INVALID' : 'TOTP_REQUIRED', message: 'x' },
          { status: 401 },
        );
      }),
    );
    const user = await renderLogin();
    await submitCredentials(user);
    await user.type(await screen.findByLabelText(t('auth:totp.label')), '000000');
    await user.click(screen.getByRole('button', { name: t('auth:login.submit') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('errors:TOTP_INVALID'));
    expect(screen.getByLabelText(t('auth:totp.label'))).toBeInTheDocument();
  });

  test('back returns to the credentials step', async () => {
    server.use(failEndpoint(endpoints.auth.login, 401, 'TOTP_REQUIRED'));
    const user = await renderLogin();
    await submitCredentials(user);
    await screen.findByLabelText(t('auth:totp.label'));
    await user.click(screen.getByRole('button', { name: t('common:back') }));
    expect(await screen.findByLabelText(t('auth:login.email'))).toBeInTheDocument();
  });

  test.each(['INVALID_CREDENTIALS', 'RATE_LIMITED'])(
    'shows a translated %s error',
    async (code) => {
      server.use(failEndpoint(endpoints.auth.login, code === 'RATE_LIMITED' ? 429 : 401, code));
      const user = await renderLogin();
      await submitCredentials(user);
      expect(await screen.findByRole('alert')).toHaveTextContent(t(`errors:${code}`));
    },
  );

  test('falls back to the generic error for unknown codes', async () => {
    server.use(failEndpoint(endpoints.auth.login, 500, 'SOMETHING_NEW'));
    const user = await renderLogin();
    await submitCredentials(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(t('errors:INTERNAL'));
  });

  test('shows translated field errors for an empty submit', async () => {
    const user = await renderLogin();
    await user.click(screen.getByRole('button', { name: t('auth:login.submit') }));
    const required = await screen.findAllByText(t('app:validation.required'));
    expect(required).toHaveLength(2);
  });

  test('errors on screen follow a language change on the page', async () => {
    const user = await renderLogin();
    await user.click(screen.getByRole('button', { name: t('auth:login.submit') }));
    await screen.findAllByText(t('app:validation.required'));
    await user.selectOptions(screen.getByLabelText(t('common:language')), 'en');
    expect(await screen.findAllByText('This field is required.')).toHaveLength(2);
    expect(screen.queryByText('Dieses Feld ist erforderlich.')).not.toBeInTheDocument();
  });

  test('shows the email format error', async () => {
    const user = await renderLogin();
    await user.type(screen.getByLabelText(t('auth:login.email')), 'not-an-email');
    await user.type(screen.getByLabelText(t('auth:login.password')), 'x');
    await user.click(screen.getByRole('button', { name: t('auth:login.submit') }));
    expect(await screen.findByText(t('app:validation.email'))).toBeInTheDocument();
  });

  test('returns to the redirect target after signing in', async () => {
    server.use(
      http.post(endpointUrl(endpoints.auth.login), () => HttpResponse.json(testTokens)),
      okMe(),
    );
    const user = await renderLogin('/login?redirect=%2Fworkers');
    await submitCredentials(user);
    await waitFor(() => {
      expect(location()).toBe('/workers');
    });
  });

  test('ignores an external redirect target', async () => {
    server.use(
      http.post(endpointUrl(endpoints.auth.login), () => HttpResponse.json(testTokens)),
      okMe(),
    );
    const user = await renderLogin('/login?redirect=https%3A%2F%2Fevil.example.com');
    await submitCredentials(user);
    await waitFor(() => {
      expect(location()).toBe(storePath());
    });
  });

  test('an authenticated visitor is sent to the redirect target', async () => {
    renderWithProviders(<AppRouter />, { route: '/login?redirect=%2Fx', session: 'authenticated' });
    await waitFor(() => {
      expect(location()).toBe('/x');
    });
  });

  test('waits for a pending logout before sending the login request', async () => {
    const order: string[] = [];
    server.use(
      http.post(endpointUrl(endpoints.auth.login), () => {
        order.push('login');
        return HttpResponse.json(testTokens);
      }),
      okMe(),
    );
    const user = await renderLogin();
    trackLogout(
      new Promise<void>((resolve) => {
        setTimeout(() => {
          order.push('logout-end');
          resolve();
        }, 100);
      }),
    );
    await submitCredentials(user);
    await waitFor(() => {
      expect(order).toEqual(['logout-end', 'login']);
    });
  });
});
