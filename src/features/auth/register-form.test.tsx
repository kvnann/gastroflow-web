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

async function renderRegister() {
  const user = userEvent.setup();
  renderWithProviders(<AppRouter />, { route: '/register', session: 'anonymous' });
  await screen.findByLabelText(t('auth:register.email'));
  return user;
}

async function fill(user: ReturnType<typeof userEvent.setup>, password = 'a long enough password') {
  await user.type(screen.getByLabelText(t('auth:register.firstName')), 'Mia');
  await user.type(screen.getByLabelText(t('auth:register.lastName')), 'Schneider');
  await user.type(screen.getByLabelText(t('auth:register.email')), 'mia.schneider@example.com');
  await user.type(screen.getByLabelText(t('auth:register.password')), password);
  await user.click(screen.getByRole('button', { name: t('auth:register.submit') }));
}

describe('register form', () => {
  test('does not render business name or terms', async () => {
    await renderRegister();
    expect(screen.queryByLabelText(t('auth:register.businessName'))).not.toBeInTheDocument();
    expect(screen.queryByText(t('auth:register.terms'))).not.toBeInTheDocument();
  });

  test('shows a translated error for a taken email', async () => {
    server.use(failEndpoint(endpoints.auth.register, 409, 'EMAIL_TAKEN'));
    const user = await renderRegister();
    await fill(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(t('errors:EMAIL_TAKEN'));
  });

  test('submits the current locale and signs in', async () => {
    let body: unknown;
    server.use(
      http.post(endpointUrl(endpoints.auth.register), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(testTokens);
      }),
      okMe(),
    );
    const user = await renderRegister();
    await fill(user);
    await waitFor(() => {
      expect(location()).toBe(storePath());
    });
    expect(body).toEqual({
      email: 'mia.schneider@example.com',
      password: 'a long enough password',
      firstName: 'Mia',
      lastName: 'Schneider',
      locale: 'de',
    });
  });

  test('shows the password length rule with the contract limits', async () => {
    const user = await renderRegister();
    await fill(user, 'short');
    expect(
      await screen.findByText(t('auth:validation.passwordLength', { min: 10, max: 128 })),
    ).toBeInTheDocument();
  });

  test('waits for a pending logout before sending the register request', async () => {
    const order: string[] = [];
    server.use(
      http.post(endpointUrl(endpoints.auth.register), () => {
        order.push('register');
        return HttpResponse.json(testTokens);
      }),
      okMe(),
    );
    const user = await renderRegister();
    trackLogout(
      new Promise<void>((resolve) => {
        setTimeout(() => {
          order.push('logout-end');
          resolve();
        }, 100);
      }),
    );
    await fill(user);
    await waitFor(() => {
      expect(order).toEqual(['logout-end', 'register']);
    });
  });
});
