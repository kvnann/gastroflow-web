import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { endpointUrl, failEndpoint, okEndpoint, okRefresh, server, testMe } from '@/test/msw';
import { location, renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';
import { AppRouter } from '@/router';

describe('verify email', () => {
  test('calls the endpoint once under StrictMode and shows success', async () => {
    let calls = 0;
    server.use(
      http.post(endpointUrl(endpoints.auth.verifyEmail), () => {
        calls += 1;
        return HttpResponse.json({});
      }),
    );
    renderWithProviders(<AppRouter />, {
      route: '/verify-email?token=verify-1',
      session: 'anonymous',
      strict: true,
    });
    expect(await screen.findByText(t('auth:verify.success'))).toBeInTheDocument();
    expect(calls).toBe(1);
    expect(screen.getByRole('link', { name: t('auth:verify.continue') })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  test('links to the dashboard and refreshes the profile when signed in', async () => {
    let meCalls = 0;
    server.use(
      okRefresh(),
      okEndpoint(endpoints.auth.verifyEmail),
      http.get(endpointUrl(endpoints.me.get), () => {
        meCalls += 1;
        return HttpResponse.json({ ...testMe, emailVerified: meCalls > 1 });
      }),
    );
    renderWithProviders(<AppRouter />, {
      route: '/verify-email?token=verify-2',
    });
    expect(await screen.findByText(t('auth:verify.success'))).toBeInTheDocument();
    await waitFor(() => {
      expect(meCalls).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByRole('link', { name: t('auth:verify.continue') })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  test.each(['TOKEN_EXPIRED', 'TOKEN_INVALID'])('shows %s', async (code) => {
    server.use(failEndpoint(endpoints.auth.verifyEmail, 400, code));
    renderWithProviders(<AppRouter />, {
      route: `/verify-email?token=verify-${code}`,
      session: 'anonymous',
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(t(`errors:${code}`));
  });

  test('a missing token is a failure without a request', async () => {
    renderWithProviders(<AppRouter />, { route: '/verify-email', session: 'anonymous' });
    expect(await screen.findByRole('alert')).toHaveTextContent(t('errors:TOKEN_INVALID'));
  });
});

describe('verify email resilience', () => {
  test('a network error can be retried and the page heading is the state text', async () => {
    let calls = 0;
    server.use(
      http.post(endpointUrl(endpoints.auth.verifyEmail), () => {
        calls += 1;
        return calls === 1 ? HttpResponse.error() : HttpResponse.json({});
      }),
    );
    const first = renderWithProviders(<AppRouter />, {
      route: '/verify-email?token=retry-1',
      session: 'anonymous',
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(t('auth:verify.failed'));
    expect(screen.queryByText(t('auth:verify.sent'))).not.toBeInTheDocument();
    first.unmount();
    renderWithProviders(<AppRouter />, {
      route: '/verify-email?token=retry-1',
      session: 'anonymous',
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: t('auth:verify.success') }),
    ).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  test('a signed-in user can open the verification link without being bounced', async () => {
    server.use(okEndpoint(endpoints.auth.verifyEmail));
    renderWithProviders(<AppRouter />, {
      route: '/verify-email?token=signed-in-1',
      session: 'authenticated',
    });
    expect(await screen.findByText(t('auth:verify.success'))).toBeInTheDocument();
    expect(location()).toBe('/verify-email');
  });

  test('removes the token from the address bar and still verifies it', async () => {
    let body: unknown;
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(endpointUrl(endpoints.auth.verifyEmail), async ({ request }) => {
        body = await request.json();
        await gate;
        return HttpResponse.json({});
      }),
    );
    renderWithProviders(<AppRouter />, {
      route: '/verify-email?token=hidden-1',
      session: 'anonymous',
    });
    await waitFor(() => {
      expect(location()).toBe('/verify-email');
    });
    release();
    expect(await screen.findByText(t('auth:verify.success'))).toBeInTheDocument();
    expect(body).toEqual({ token: 'hidden-1' });
  });
});

describe('forgot password', () => {
  test('always shows the neutral confirmation', async () => {
    server.use(failEndpoint(endpoints.auth.forgotPassword, 404, 'NOT_FOUND'));
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: '/forgot-password', session: 'anonymous' });
    await user.type(await screen.findByLabelText(t('auth:forgot.email')), 'x@example.com');
    await user.click(screen.getByRole('button', { name: t('auth:forgot.submit') }));
    expect(await screen.findByText(t('auth:forgot.sent'))).toBeInTheDocument();
  });

  test('shows the rate limit error', async () => {
    server.use(failEndpoint(endpoints.auth.forgotPassword, 429, 'RATE_LIMITED'));
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: '/forgot-password', session: 'anonymous' });
    await user.type(await screen.findByLabelText(t('auth:forgot.email')), 'x@example.com');
    await user.click(screen.getByRole('button', { name: t('auth:forgot.submit') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('errors:RATE_LIMITED'));
    expect(screen.queryByText(t('auth:forgot.sent'))).not.toBeInTheDocument();
  });

  test.each([
    ['an unreachable server', () => HttpResponse.error(), 'errors:NETWORK_ERROR'],
    [
      'a server failure',
      () => HttpResponse.json({ code: 'INTERNAL', message: 'boom' }, { status: 503 }),
      'errors:INTERNAL',
    ],
  ])('reports %s instead of claiming the link was sent', async (_, respond, message) => {
    server.use(http.post(endpointUrl(endpoints.auth.forgotPassword), respond));
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: '/forgot-password', session: 'anonymous' });
    await user.type(await screen.findByLabelText(t('auth:forgot.email')), 'x@example.com');
    await user.click(screen.getByRole('button', { name: t('auth:forgot.submit') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t(message));
    expect(screen.queryByText(t('auth:forgot.sent'))).not.toBeInTheDocument();
  });
});

describe('reset password', () => {
  test('works for a signed-in user and keeps an all-digit token as a string', async () => {
    let body: unknown;
    server.use(
      http.post(endpointUrl(endpoints.auth.resetPassword), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, {
      route: '/reset-password?token=123456',
      session: 'authenticated',
    });
    await user.type(
      await screen.findByLabelText(t('auth:reset.password')),
      'a long enough password',
    );
    await user.type(
      screen.getByLabelText(t('auth:reset.confirmPassword')),
      'a long enough password',
    );
    await user.click(screen.getByRole('button', { name: t('auth:reset.submit') }));
    expect(await screen.findByText(t('auth:reset.success'))).toBeInTheDocument();
    expect(body).toEqual({ token: '123456', password: 'a long enough password' });
    expect(location()).toBe('/reset-password');
  });

  test('removes the token from the address bar before the form is submitted', async () => {
    renderWithProviders(<AppRouter />, {
      route: '/reset-password?token=abc',
      session: 'anonymous',
    });
    await screen.findByLabelText(t('auth:reset.password'));
    await waitFor(() => {
      expect(location()).toBe('/reset-password');
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  async function fill(user: ReturnType<typeof userEvent.setup>, confirm: string) {
    await user.type(
      await screen.findByLabelText(t('auth:reset.password')),
      'a long enough password',
    );
    await user.type(screen.getByLabelText(t('auth:reset.confirmPassword')), confirm);
    await user.click(screen.getByRole('button', { name: t('auth:reset.submit') }));
  }

  test('shows the mismatch message', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, {
      route: '/reset-password?token=abc',
      session: 'anonymous',
    });
    await fill(user, 'something else entirely');
    expect(await screen.findByText(t('auth:validation.passwordsMismatch'))).toBeInTheDocument();
  });

  test('success links to login and sends the token', async () => {
    let body: unknown;
    server.use(
      http.post(endpointUrl(endpoints.auth.resetPassword), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, {
      route: '/reset-password?token=abc',
      session: 'anonymous',
    });
    await fill(user, 'a long enough password');
    expect(await screen.findByText(t('auth:reset.success'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('auth:login.submit') })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(body).toEqual({ token: 'abc', password: 'a long enough password' });
  });

  test('shows TOKEN_EXPIRED', async () => {
    server.use(failEndpoint(endpoints.auth.resetPassword, 400, 'TOKEN_EXPIRED'));
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, {
      route: '/reset-password?token=abc',
      session: 'anonymous',
    });
    await fill(user, 'a long enough password');
    expect(await screen.findByRole('alert')).toHaveTextContent(t('errors:TOKEN_EXPIRED'));
  });

  test('without a token it shows the invalid token error', async () => {
    renderWithProviders(<AppRouter />, { route: '/reset-password', session: 'anonymous' });
    expect(await screen.findByRole('alert')).toHaveTextContent(t('errors:TOKEN_INVALID'));
  });
});
