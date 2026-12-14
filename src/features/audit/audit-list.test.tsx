import { endpoints, type AuditEntry } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  memberPermissions,
  okStoreGet,
  storeId,
  storePath,
  testId,
  testMembership,
  testStore,
} from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function entry(n: number, overrides: Partial<AuditEntry> = {}): AuditEntry {
  return {
    id: testId(300 + n),
    storeId,
    actor: { userId: testId(400), name: 'Mia Schneider' },
    action: 'store.updated',
    entityType: 'store',
    entityId: storeId,
    before: { name: 'Alt' },
    after: { name: 'Neu' },
    reason: null,
    createdAt: '2026-03-02T11:30:00.000Z',
    redacted: false,
    ...overrides,
  };
}

function serve(entries: AuditEntry[]) {
  const requests: URL[] = [];
  server.use(
    okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
    http.get(endpointUrl(endpoints.audit.list), ({ request }) => {
      requests.push(new URL(request.url));
      return HttpResponse.json({ items: entries, nextCursor: null });
    }),
  );
  return requests;
}

function renderList(options: Parameters<typeof renderWithProviders>[1] = {}) {
  renderWithProviders(<AppRouter />, {
    route: storePath('activities'),
    session: 'authenticated',
    ...options,
  });
  return userEvent.setup();
}

describe('activities', () => {
  test('lists translated actions, the actor and the time in the store zone', async () => {
    const requests = serve([
      entry(1),
      entry(2, { actor: { userId: testId(401), name: 'Plattform Admin' } }),
    ]);
    renderList();
    expect(await screen.findByText('Plattform Admin')).toBeInTheDocument();
    const table = within(screen.getByRole('table'));
    expect(table.getAllByText(t('audit:actions.store.updated'))).toHaveLength(2);
    // 11:30 UTC is 12:30 in Berlin in March.
    expect(screen.getAllByText(/12:30:00/)).toHaveLength(2);
    expect(requests[0]?.searchParams.get('storeId')).toBe(storeId);
  });

  test('an unknown action falls back to its raw code', async () => {
    serve([entry(1, { action: 'shift.published' })]);
    renderList();
    expect(
      await within(await screen.findByRole('table')).findByText('shift.published'),
    ).toBeInTheDocument();
  });

  test('expanding an entry shows only the changed keys', async () => {
    serve([
      entry(1, { before: { name: 'Alt', city: 'Berlin' }, after: { name: 'Neu', city: 'Berlin' } }),
    ]);
    const user = renderList();
    await user.click(await screen.findByRole('button', { name: t('app:audit.showChanges') }));
    expect(screen.getByText('Neu')).toBeInTheDocument();
    expect(screen.queryByText('city')).not.toBeInTheDocument();
  });

  test('filters are sent to the API', async () => {
    const requests = serve([entry(1)]);
    const user = renderList();
    await screen.findByRole('table');
    await user.selectOptions(
      await screen.findByLabelText(t('audit:filters.action')),
      'member.left',
    );
    await user.type(screen.getByLabelText(t('audit:filters.from')), '2026-03-01');
    await waitFor(() => {
      const last = requests.at(-1);
      expect(last?.searchParams.get('action')).toBe('member.left');
      expect(last?.searchParams.get('from')).toBe('2026-03-01');
      expect(last?.searchParams.get('storeId')).toBe(storeId);
    });
  });

  test('pay figures blanked by the API read as hidden for a reader without payroll access', async () => {
    serve([
      entry(1, {
        action: 'contract.created',
        entityType: 'contract',
        before: null,
        after: { hourlyRateCents: null, weeklyMinutes: 1200 },
        redacted: true,
      }),
    ]);
    const user = renderList({
      memberships: [
        testMembership({
          businessId,
          name: 'Schneider Gastro',
          stores: [{ id: storeId, name: 'Stammhaus', role: 'manager' }],
        }),
      ],
      permissions: memberPermissions('manager', { activities: 'view', workers: 'view' }),
    });
    await user.click(await screen.findByRole('button', { name: t('app:audit.showChanges') }));
    const row = screen.getByText('hourlyRateCents').closest('tr');
    expect(within(row as HTMLElement).getAllByText(t('app:audit.hidden'))).toHaveLength(2);
  });
});
