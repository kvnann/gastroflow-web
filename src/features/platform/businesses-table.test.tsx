import { endpoints, type PlatformBusiness } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  defaultMemberships,
  okMemberships,
  okStoreGet,
  storeId,
  storePath,
  testId,
  testStore,
} from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function testBusinessRow(overrides: Partial<PlatformBusiness> = {}): PlatformBusiness {
  return {
    id: testId(300),
    displayName: 'Schneider Gastro',
    legalName: 'Schneider Gastro GmbH',
    status: 'active',
    createdAt: '2026-03-04T10:00:00.000Z',
    storeCount: 2,
    memberCount: 14,
    owners: [{ name: 'Mia Schneider', email: 'mia.schneider@example.com' }],
    ...overrides,
  };
}

function renderPlatform(options: { admin?: boolean; rows?: PlatformBusiness[] } = {}) {
  let rows = options.rows ?? [
    testBusinessRow(),
    testBusinessRow({ id: testId(301), displayName: 'Altstadt Bistro', status: 'suspended' }),
  ];
  const queries: (string | null)[] = [];
  const suspended: { id: string; body: unknown }[] = [];
  const lifted: string[] = [];
  server.use(
    http.get(endpointUrl(endpoints.platform.businesses), ({ request }) => {
      queries.push(new URL(request.url).searchParams.get('query'));
      return HttpResponse.json({ items: rows, nextCursor: null });
    }),
    http.post(endpointUrl(endpoints.platform.suspend), async ({ params, request }) => {
      suspended.push({ id: String(params.businessId), body: await request.json() });
      rows = rows.map((r) => (r.id === params.businessId ? { ...r, status: 'suspended' } : r));
      return HttpResponse.json(rows.find((r) => r.id === params.businessId));
    }),
    http.post(endpointUrl(endpoints.platform.unsuspend), ({ params }) => {
      lifted.push(String(params.businessId));
      rows = rows.map((r) => (r.id === params.businessId ? { ...r, status: 'active' } : r));
      return HttpResponse.json(rows.find((r) => r.id === params.businessId));
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: '/platform',
    session: { isPlatformAdmin: options.admin ?? true },
  });
  return { queries, suspended, lifted, user: userEvent.setup() };
}

function suspendedMemberships() {
  return defaultMemberships.map((membership) => ({
    ...membership,
    business: { ...membership.business, status: 'suspended' as const },
  }));
}

describe('platform businesses', () => {
  test('lists businesses with status, counts, owners and creation date', async () => {
    renderPlatform();
    const table = await screen.findByRole('table');
    const row = within(table).getByText('Schneider Gastro').closest('tr');
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByText(t('business:status.active'))).toBeInTheDocument();
    expect(cells.getByText('14')).toBeInTheDocument();
    expect(cells.getByText(/Mia Schneider/)).toBeInTheDocument();
    expect(
      cells.getByText(
        new Intl.DateTimeFormat('de', { dateStyle: 'medium' }).format(
          new Date('2026-03-04T10:00:00.000Z'),
        ),
      ),
    ).toBeInTheDocument();
  });

  test('is not found for users who are not platform admins and sends no platform request', async () => {
    let called = false;
    server.use(
      http.get(endpointUrl(endpoints.platform.businesses), () => {
        called = true;
        return HttpResponse.json({ items: [], nextCursor: null });
      }),
    );
    renderWithProviders(<AppRouter />, { route: '/platform', session: 'authenticated' });
    expect(await screen.findByText(t('common:notFound.title'))).toBeInTheDocument();
    expect(called).toBe(false);
  });

  test('the menu offers the platform link to admins only', async () => {
    renderWithProviders(<AppRouter />, {
      route: storePath(),
      session: { isPlatformAdmin: true },
    });
    expect(await screen.findByRole('link', { name: t('nav:platform') })).toBeInTheDocument();
  });

  test('the menu hides the platform link from other users', async () => {
    renderWithProviders(<AppRouter />, { route: storePath(), session: 'authenticated' });
    await screen.findByRole('link', { name: t('nav:dashboard') });
    expect(screen.queryByRole('link', { name: t('nav:platform') })).not.toBeInTheDocument();
  });

  test('searching sends the query', async () => {
    const { user, queries } = renderPlatform();
    await screen.findByRole('table');
    await user.type(
      screen.getByRole('searchbox', { name: t('platform:businesses.search') }),
      'alt',
    );
    await waitFor(() => {
      expect(queries).toContain('alt');
    });
  });

  test('suspending requires a reason', async () => {
    const { user, suspended } = renderPlatform();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: t('platform:suspend.action') }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: t('platform:suspend.action') }));
    expect(await within(dialog).findByText(t('app:platform.reasonRequired'))).toBeInTheDocument();
    expect(suspended).toEqual([]);
  });

  test('suspending sends the reason and shows the new status', async () => {
    const { user, suspended } = renderPlatform();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: t('platform:suspend.action') }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(t('platform:suspend.reason')), 'Unpaid invoices');
    await user.click(within(dialog).getByRole('button', { name: t('platform:suspend.action') }));
    await waitFor(() => {
      expect(suspended).toEqual([{ id: testId(300), body: { reason: 'Unpaid invoices' } }]);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: t('platform:suspend.action') }),
    ).not.toBeInTheDocument();
  });

  test('a suspended business can be unsuspended', async () => {
    const { user, lifted } = renderPlatform();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: t('platform:unsuspend.action') }));
    await waitFor(() => {
      expect(lifted).toEqual([testId(301)]);
    });
  });
});

describe('suspended business in the normal app', () => {
  test('shows the notice banner while the current business is suspended', async () => {
    renderWithProviders(<AppRouter />, {
      route: storePath(),
      session: 'authenticated',
      memberships: suspendedMemberships(),
    });
    expect(await screen.findByText(t('business:suspendedNotice'))).toBeInTheDocument();
  });

  test('shows no banner for an active business', async () => {
    renderWithProviders(<AppRouter />, { route: storePath(), session: 'authenticated' });
    await screen.findByRole('link', { name: t('nav:dashboard') });
    expect(screen.queryByText(t('business:suspendedNotice'))).not.toBeInTheDocument();
  });
});

describe('suspension errors', () => {
  test('a write refused as BUSINESS_SUSPENDED shows the banner and the translated error', async () => {
    const user = userEvent.setup();
    const stores = [testStore({ id: storeId, name: 'Stammhaus' })];
    server.use(
      okStoreGet(stores),
      http.get(endpointUrl(endpoints.stores.list), () => HttpResponse.json(stores)),
      http.post(endpointUrl(endpoints.stores.archive), () => {
        // Once the write is refused the server reports the business as suspended.
        server.use(okMemberships(suspendedMemberships()));
        return HttpResponse.json(
          { code: 'BUSINESS_SUSPENDED', message: 'BUSINESS_SUSPENDED' },
          { status: 403 },
        );
      }),
    );
    renderWithProviders(<AppRouter />, {
      route: `/b/${businessId}/stores`,
      session: 'authenticated',
    });
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: t('stores:archive.action') }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: t('stores:archive.action') }));
    expect(await within(dialog).findByText(t('errors:BUSINESS_SUSPENDED'))).toBeInTheDocument();
    expect(await screen.findByText(t('business:suspendedNotice'))).toBeInTheDocument();
  });
});
