import { endpoints, type EndpointDef, type Me } from '@kvnann/gastroflow-contracts';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { endpointUrl, failEndpoint, okRefresh, server, testMe } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

const secret = 'JBSWY3DPEHPK3PXP';
const otpauthUrl = `otpauth://totp/Gastroflow:mia.schneider%40example.com?secret=${secret}&issuer=Gastroflow`;

let requests: { path: string; body: unknown }[] = [];
let twoFactorEnabled = false;
let meFails = false;
let setupCalls = 0;

beforeEach(() => {
  requests = [];
  twoFactorEnabled = false;
  meFails = false;
  setupCalls = 0;
});

function recording(path: string, endpoint: EndpointDef, flip: boolean) {
  return http.post(endpointUrl(endpoint), async ({ request }) => {
    requests.push({ path, body: await request.json() });
    if (flip) twoFactorEnabled = !twoFactorEnabled;
    return HttpResponse.json({});
  });
}

async function renderAccount(initial: Partial<Me> = {}) {
  twoFactorEnabled = initial.twoFactorEnabled ?? false;
  server.use(
    okRefresh(),
    http.get(endpointUrl(endpoints.me.get), () =>
      meFails
        ? HttpResponse.json({ code: 'INTERNAL', message: 'x' }, { status: 500 })
        : HttpResponse.json({ ...testMe, ...initial, twoFactorEnabled }),
    ),
    http.post(endpointUrl(endpoints.auth.twoFactorSetup), () => {
      setupCalls += 1;
      return HttpResponse.json({ otpauthUrl, secret });
    }),
    recording('enable', endpoints.auth.twoFactorEnable, true),
    recording('disable', endpoints.auth.twoFactorDisable, true),
  );
  renderWithProviders(<AppRouter />, { route: '/account' });
  await screen.findByRole('heading', { level: 1, name: t('account:title') });
}

async function fillConfirmation(
  user: ReturnType<typeof userEvent.setup>,
  code: string,
  password: string,
) {
  await user.type(screen.getByLabelText(t('auth:totp.label')), code);
  await user.type(screen.getByLabelText(t('auth:totp.currentPassword')), password);
}

describe('two-factor card', () => {
  test('2fa enable flow', async () => {
    const user = userEvent.setup();
    await renderAccount();
    expect(screen.getByText(t('auth:totp.statusOff'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('auth:totp.start') }));
    const qr = await screen.findByRole('img', { name: t('auth:totp.qrAlt') });
    expect(qr.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(screen.getByText(secret)).toBeInTheDocument();
    expect(screen.getByText(t('auth:totp.manualKey'))).toBeInTheDocument();
    expect(screen.getByLabelText(t('auth:totp.currentPassword'))).toHaveAttribute(
      'autocomplete',
      'current-password',
    );
    await fillConfirmation(user, '123456', 'correct horse battery');
    await user.click(screen.getByRole('button', { name: t('auth:totp.enable') }));
    expect(await screen.findByText(t('auth:totp.statusOn'))).toBeInTheDocument();
    expect(requests.find((request) => request.path === 'enable')?.body).toEqual({
      code: '123456',
      password: 'correct horse battery',
    });
    expect(screen.queryByRole('img', { name: t('auth:totp.qrAlt') })).not.toBeInTheDocument();
    expect(screen.queryByText(secret)).not.toBeInTheDocument();
  });

  test('a wrong password keeps the code step and shows the error', async () => {
    const user = userEvent.setup();
    await renderAccount();
    await user.click(screen.getByRole('button', { name: t('auth:totp.start') }));
    await screen.findByRole('img', { name: t('auth:totp.qrAlt') });
    server.use(failEndpoint(endpoints.auth.twoFactorEnable, 401, 'INVALID_CREDENTIALS'));
    await fillConfirmation(user, '123456', 'wrong password');
    await user.click(screen.getByRole('button', { name: t('auth:totp.enable') }));
    expect(await screen.findByText(t('errors:INVALID_CREDENTIALS'))).toBeInTheDocument();
    expect(screen.getByLabelText(t('auth:totp.label'))).toBeInTheDocument();
    expect(screen.getByRole('img', { name: t('auth:totp.qrAlt') })).toBeInTheDocument();
  });

  test('a wrong code shows the translated error', async () => {
    const user = userEvent.setup();
    await renderAccount();
    await user.click(screen.getByRole('button', { name: t('auth:totp.start') }));
    await screen.findByRole('img', { name: t('auth:totp.qrAlt') });
    server.use(failEndpoint(endpoints.auth.twoFactorEnable, 401, 'TOTP_INVALID'));
    await fillConfirmation(user, '000000', 'pw');
    await user.click(screen.getByRole('button', { name: t('auth:totp.enable') }));
    expect(await screen.findByText(t('errors:TOTP_INVALID'))).toBeInTheDocument();
  });

  test('a malformed code is rejected before any request', async () => {
    const user = userEvent.setup();
    await renderAccount();
    await user.click(screen.getByRole('button', { name: t('auth:totp.start') }));
    await screen.findByRole('img', { name: t('auth:totp.qrAlt') });
    await fillConfirmation(user, '12', 'pw');
    await user.click(screen.getByRole('button', { name: t('auth:totp.enable') }));
    expect(await screen.findByText(t('auth:validation.totpFormat'))).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  test('cancel clears the secret and the QR code', async () => {
    const user = userEvent.setup();
    await renderAccount();
    await user.click(screen.getByRole('button', { name: t('auth:totp.start') }));
    await screen.findByRole('img', { name: t('auth:totp.qrAlt') });
    await user.click(screen.getByRole('button', { name: t('common:cancel') }));
    expect(screen.queryByRole('img', { name: t('auth:totp.qrAlt') })).not.toBeInTheDocument();
    expect(screen.queryByText(secret)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('auth:totp.start') })).toBeInTheDocument();
  });

  test('an unverified email hides setup', async () => {
    await renderAccount({ emailVerified: false });
    expect(screen.getByText(t('auth:totp.verifyEmailFirst'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('auth:totp.start') })).not.toBeInTheDocument();
  });

  test('EMAIL_NOT_VERIFIED from the server is shown translated', async () => {
    const user = userEvent.setup();
    await renderAccount();
    server.use(failEndpoint(endpoints.auth.twoFactorSetup, 403, 'EMAIL_NOT_VERIFIED'));
    await user.click(screen.getByRole('button', { name: t('auth:totp.start') }));
    expect(await screen.findByText(t('errors:EMAIL_NOT_VERIFIED'))).toBeInTheDocument();
  });

  test('disable flow needs code and password', async () => {
    const user = userEvent.setup();
    await renderAccount({ twoFactorEnabled: true });
    expect(screen.getByText(t('auth:totp.statusOn'))).toBeInTheDocument();
    await fillConfirmation(user, '654321', 'pw-secret');
    await user.click(screen.getByRole('button', { name: t('auth:totp.disable') }));
    expect(await screen.findByText(t('auth:totp.statusOff'))).toBeInTheDocument();
    expect(requests.find((request) => request.path === 'disable')?.body).toEqual({
      code: '654321',
      password: 'pw-secret',
    });
  });

  test('disable errors stay on the form', async () => {
    const user = userEvent.setup();
    await renderAccount({ twoFactorEnabled: true });
    server.use(failEndpoint(endpoints.auth.twoFactorDisable, 429, 'RATE_LIMITED'));
    await fillConfirmation(user, '654321', 'pw');
    await user.click(screen.getByRole('button', { name: t('auth:totp.disable') }));
    expect(await screen.findByText(t('errors:RATE_LIMITED'))).toBeInTheDocument();
    expect(screen.getByText(t('auth:totp.statusOn'))).toBeInTheDocument();
  });

  test('the status follows a successful enable even when the refetch fails', async () => {
    const user = userEvent.setup();
    await renderAccount();
    await user.click(screen.getByRole('button', { name: t('auth:totp.start') }));
    await screen.findByRole('img', { name: t('auth:totp.qrAlt') });
    meFails = true;
    await fillConfirmation(user, '123456', 'pw');
    await user.click(screen.getByRole('button', { name: t('auth:totp.enable') }));
    expect(await screen.findByText(t('auth:totp.statusOn'))).toBeInTheDocument();
  });

  test('the status follows a successful disable even when the refetch fails', async () => {
    const user = userEvent.setup();
    await renderAccount({ twoFactorEnabled: true });
    meFails = true;
    await fillConfirmation(user, '654321', 'pw');
    await user.click(screen.getByRole('button', { name: t('auth:totp.disable') }));
    expect(await screen.findByText(t('auth:totp.statusOff'))).toBeInTheDocument();
  });

  test('a double click on setup calls the server once', async () => {
    const user = userEvent.setup();
    await renderAccount();
    await user.dblClick(screen.getByRole('button', { name: t('auth:totp.start') }));
    await screen.findByRole('img', { name: t('auth:totp.qrAlt') });
    expect(setupCalls).toBe(1);
  });
});
