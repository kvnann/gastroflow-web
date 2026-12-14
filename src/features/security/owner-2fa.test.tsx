import { endpoints } from '@kvnann/gastroflow-contracts';
import { useMutation } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { api } from '@/lib/api';
import { AppRouter } from '@/router';
import {
  businessId,
  defaultMemberships,
  okBusiness,
  okMemberships,
  okMyPermissions,
  ownerPermissions,
  daysAgo,
  memberPermissions,
  storePath,
  testMembership,
  storeId,
} from '@/test/fixtures';
import { endpointUrl, failEndpoint, okRefresh, server, testMe } from '@/test/msw';
import { location, renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function WriteProbe() {
  const write = useMutation({
    mutationFn: () => api.call(endpoints.me.update, { body: { firstName: 'Mia' } }),
  });
  return (
    <button
      type="button"
      onClick={() => {
        write.mutate();
      }}
    >
      write
    </button>
  );
}

/** Everything a signed-in owner loads, except `me`, which a test answers itself. */
function signedInHandlers() {
  return [
    okRefresh(),
    okMemberships(defaultMemberships),
    okMyPermissions(ownerPermissions),
    okBusiness(),
  ];
}

describe('owner two-factor handling', () => {
  test('OWNER_2FA_REQUIRED on a write opens the setup with the return path and explains why', async () => {
    const user = userEvent.setup();
    server.use(failEndpoint(endpoints.me.update, 403, 'OWNER_2FA_REQUIRED'));
    renderWithProviders(<AppRouter />, {
      route: storePath('workers'),
      session: 'authenticated',
      alongside: <WriteProbe />,
    });
    await screen.findByRole('heading', { level: 1, name: t('nav:workers') });
    await user.click(screen.getByRole('button', { name: 'write' }));
    await waitFor(() => {
      expect(location()).toBe(
        `/account?setup2fa=1&return=${encodeURIComponent(storePath('workers'))}`,
      );
    });
    expect(await screen.findByText(t('account:ownerTwoFactor.required'))).toBeInTheDocument();
  });

  test('a refused write on the account page opens the setup explanation in place', async () => {
    const user = userEvent.setup();
    server.use(
      ...signedInHandlers(),
      http.get(endpointUrl(endpoints.me.get), () =>
        HttpResponse.json({ ...testMe, twoFactorEnabled: false }),
      ),
      failEndpoint(endpoints.me.update, 403, 'OWNER_2FA_REQUIRED'),
    );
    renderWithProviders(<AppRouter />, { route: '/account', alongside: <WriteProbe /> });
    await user.click(await screen.findByRole('button', { name: 'write' }));
    await waitFor(() => {
      expect(location()).toBe('/account?setup2fa=1');
    });
    expect(await screen.findByText(t('account:ownerTwoFactor.required'))).toBeInTheDocument();
  });

  test('other write errors do not redirect', async () => {
    const user = userEvent.setup();
    server.use(failEndpoint(endpoints.me.update, 403, 'FORBIDDEN'));
    renderWithProviders(<AppRouter />, {
      route: storePath('workers'),
      session: 'authenticated',
      alongside: <WriteProbe />,
    });
    await screen.findByRole('heading', { level: 1, name: t('nav:workers') });
    await user.click(screen.getByRole('button', { name: 'write' }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(location()).toBe(storePath('workers'));
  });

  test('enabling two-factor returns to the page the write came from', async () => {
    const user = userEvent.setup();
    let enabled = false;
    server.use(
      ...signedInHandlers(),
      http.get(endpointUrl(endpoints.me.get), () =>
        HttpResponse.json({ ...testMe, twoFactorEnabled: enabled }),
      ),
      http.post(endpointUrl(endpoints.auth.twoFactorSetup), () =>
        HttpResponse.json({
          secret: 'JBSWY3DPEHPK3PXP',
          otpauthUrl: 'otpauth://totp/Gastroflow:x?secret=JBSWY3DPEHPK3PXP',
        }),
      ),
      http.post(endpointUrl(endpoints.auth.twoFactorEnable), () => {
        enabled = true;
        return HttpResponse.json({});
      }),
    );
    renderWithProviders(<AppRouter />, {
      route: `/account?setup2fa=1&return=${encodeURIComponent(storePath('workers'))}`,
    });
    await user.click(await screen.findByRole('button', { name: t('auth:totp.start') }));
    await user.type(await screen.findByLabelText(t('auth:totp.label')), '123456');
    await user.type(screen.getByLabelText(t('auth:totp.currentPassword')), 'correct horse battery');
    await user.click(screen.getByRole('button', { name: t('auth:totp.enable') }));
    await waitFor(() => {
      expect(location()).toBe(storePath('workers'));
    });
  });

  test('an unsafe return target falls back to the dashboard', async () => {
    const user = userEvent.setup();
    let enabled = false;
    server.use(
      ...signedInHandlers(),
      http.get(endpointUrl(endpoints.me.get), () =>
        HttpResponse.json({ ...testMe, twoFactorEnabled: enabled }),
      ),
      http.post(endpointUrl(endpoints.auth.twoFactorSetup), () =>
        HttpResponse.json({
          secret: 'JBSWY3DPEHPK3PXP',
          otpauthUrl: 'otpauth://totp/G:x?secret=J',
        }),
      ),
      http.post(endpointUrl(endpoints.auth.twoFactorEnable), () => {
        enabled = true;
        return HttpResponse.json({});
      }),
    );
    renderWithProviders(<AppRouter />, {
      route: `/account?setup2fa=1&return=${encodeURIComponent('//evil.example')}`,
    });
    await user.click(await screen.findByRole('button', { name: t('auth:totp.start') }));
    await user.type(await screen.findByLabelText(t('auth:totp.label')), '123456');
    await user.type(screen.getByLabelText(t('auth:totp.currentPassword')), 'pw');
    await user.click(screen.getByRole('button', { name: t('auth:totp.enable') }));
    await waitFor(() => {
      expect(location()).toBe(storePath('dashboard'));
    });
  });
});

describe('owner two-factor banner', () => {
  test('shows the days left for a 4-day-old business', async () => {
    renderWithProviders(<AppRouter />, {
      route: storePath('dashboard'),
      session: 'authenticated',
      businessCreatedAt: daysAgo(4),
    });
    expect(
      await screen.findByText(t('account:ownerTwoFactor.banner', { count: 3 })),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: t('account:ownerTwoFactor.action') }),
    ).toBeInTheDocument();
  });

  test('uses the singular on the last day', async () => {
    renderWithProviders(<AppRouter />, {
      route: storePath('dashboard'),
      session: 'authenticated',
      businessCreatedAt: daysAgo(6),
    });
    expect(
      await screen.findByText(t('account:ownerTwoFactor.banner', { count: 1 })),
    ).toBeInTheDocument();
  });

  test('after the deadline the banner says changes are blocked', async () => {
    renderWithProviders(<AppRouter />, {
      route: storePath('dashboard'),
      session: 'authenticated',
      businessCreatedAt: daysAgo(9),
    });
    expect(await screen.findByText(t('account:ownerTwoFactor.overdue'))).toBeInTheDocument();
  });

  test('is hidden once two-factor is on', async () => {
    renderWithProviders(<AppRouter />, {
      route: storePath('dashboard'),
      session: { twoFactorEnabled: true },
    });
    await screen.findByRole('heading', {
      level: 1,
      name: t('home:greeting', { firstName: 'Mia' }),
    });
    expect(screen.queryByText(/Zwei-Faktor-Authentifizierung ein/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: t('account:ownerTwoFactor.action') }),
    ).not.toBeInTheDocument();
  });

  test('is hidden for members who do not own a business', async () => {
    renderWithProviders(<AppRouter />, {
      route: storePath('dashboard'),
      session: 'authenticated',
      memberships: [
        testMembership({
          businessId,
          name: 'Schneider Gastro',
          stores: [{ id: storeId, name: 'Stammhaus' }],
        }),
      ],
      permissions: memberPermissions('worker', {}),
    });
    await screen.findByRole('heading', {
      level: 1,
      name: t('home:greeting', { firstName: 'Mia' }),
    });
    expect(
      screen.queryByRole('link', { name: t('account:ownerTwoFactor.action') }),
    ).not.toBeInTheDocument();
  });
});
