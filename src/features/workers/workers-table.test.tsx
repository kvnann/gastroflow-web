import { endpoints, type Member } from '@kvnann/gastroflow-contracts';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  memberPermissions,
  storeId,
  storePath,
  testId,
  testMembership,
} from '@/test/fixtures';
import { scrollIntoView } from '@/test/intersection';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function testMember(n: number, overrides: Partial<Member> = {}): Member {
  return {
    id: testId(100 + n),
    userId: testId(200 + n),
    firstName: `Vorname${String(n)}`,
    lastName: `Nachname${String(n)}`,
    email: `person${String(n)}@example.com`,
    isOwner: false,
    clockCode: 1000 + n,
    status: 'active',
    birthDate: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
    leftOn: null,
    stores: [{ storeId, role: 'worker', active: true }],
    ...overrides,
  };
}

/** Serves `members` in pages of `pageSize`, filtered like the API does; records each request URL. */
function serveMembers(members: Member[], pageSize = 2) {
  const requests: URL[] = [];
  server.use(
    http.get(endpointUrl(endpoints.members.list), ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const search = url.searchParams.get('search')?.toLowerCase();
      const status = url.searchParams.get('status');
      const matching = members.filter(
        (member) =>
          (!search || `${member.firstName} ${member.lastName}`.toLowerCase().includes(search)) &&
          (!status || member.status === status),
      );
      const start = Number(url.searchParams.get('cursor') ?? 0);
      const items = matching.slice(start, start + pageSize);
      const next = start + pageSize < matching.length ? String(start + pageSize) : null;
      return HttpResponse.json({ items, nextCursor: next });
    }),
  );
  return requests;
}

function renderWorkers() {
  renderWithProviders(<AppRouter />, { route: storePath('workers'), session: 'authenticated' });
}

describe('workers list', () => {
  test('shows name, clock code, role in this store, owner badge and status', async () => {
    serveMembers([
      testMember(1, { isOwner: true, stores: [{ storeId, role: 'manager', active: true }] }),
      testMember(2, { status: 'left' }),
    ]);
    renderWorkers();
    const [, owner, left] = await screen.findAllByRole('row');
    expect(owner).toHaveTextContent('Vorname1 Nachname1');
    expect(owner).toHaveTextContent('1001');
    expect(owner).toHaveTextContent(t('workers:roles.manager'));
    expect(owner).toHaveTextContent(t('workers:roles.owner'));
    expect(owner).toHaveTextContent(t('workers:status.active'));
    expect(left).toHaveTextContent(t('workers:roles.worker'));
    expect(left).toHaveTextContent(t('workers:status.left'));
    expect(left).not.toHaveTextContent(t('workers:roles.owner'));
  });

  test('loads the next page when the end of the list scrolls into view', async () => {
    const requests = serveMembers([1, 2, 3, 4, 5].map((n) => testMember(n)));
    renderWorkers();
    await screen.findByText('Vorname2 Nachname2');
    expect(screen.queryByText('Vorname3 Nachname3')).not.toBeInTheDocument();
    act(() => {
      scrollIntoView();
    });
    await screen.findByText('Vorname4 Nachname4');
    expect(requests.map((url) => url.searchParams.get('cursor'))).toEqual([null, '2']);
    expect(requests[0]?.searchParams.get('storeId')).toBe(storeId);
    act(() => {
      scrollIntoView();
    });
    await screen.findByText('Vorname5 Nachname5');
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: t('app:workers.loadMore') })).toBeNull();
    });
  });

  test('searches after a 300 ms pause, sending one request with the trimmed term', async () => {
    const requests = serveMembers([testMember(1), testMember(2), testMember(3)], 10);
    renderWorkers();
    const user = userEvent.setup();
    await screen.findByText('Vorname3 Nachname3');
    await user.type(screen.getByRole('searchbox'), ' Vorname2 ');
    await waitFor(() => {
      const searches = requests.map((url) => url.searchParams.get('search')).filter(Boolean);
      expect(searches).toEqual(['Vorname2']);
    });
    await waitFor(() => {
      expect(screen.queryByText('Vorname3 Nachname3')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Vorname2 Nachname2')).toBeInTheDocument();
  });

  test('filters by status', async () => {
    const requests = serveMembers([testMember(1), testMember(2, { status: 'left' })], 10);
    renderWorkers();
    const user = userEvent.setup();
    await screen.findByText('Vorname2 Nachname2');
    await user.selectOptions(
      screen.getByRole('combobox', { name: t('app:workers.statusFilter') }),
      t('workers:status.left'),
    );
    await waitFor(() => {
      expect(screen.queryByText('Vorname1 Nachname1')).not.toBeInTheDocument();
    });
    expect(requests.at(-1)?.searchParams.get('status')).toBe('left');
  });

  test('says so when nothing matches, and when the store has no members', async () => {
    serveMembers([testMember(1)], 10);
    renderWorkers();
    const user = userEvent.setup();
    await screen.findByText('Vorname1 Nachname1');
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(await screen.findByText(t('workers:noMatches'))).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('shows the empty text for a store without members', async () => {
    serveMembers([]);
    renderWorkers();
    expect(await screen.findByText(t('workers:empty'))).toBeInTheDocument();
  });

  test('a user who may only view workers sees no invite button', async () => {
    serveMembers([testMember(1)]);
    renderWithProviders(<AppRouter />, {
      route: storePath('workers'),
      session: 'authenticated',
      memberships: [
        testMembership({
          businessId,
          name: 'Schneider Gastro',
          stores: [{ id: storeId, name: 'Stammhaus', role: 'manager' }],
        }),
      ],
      permissions: memberPermissions('manager', { workers: 'view' }),
    });
    await screen.findByText('Vorname1 Nachname1');
    expect(screen.queryByRole('button', { name: t('workers:actions.invite') })).toBeNull();
  });
});
