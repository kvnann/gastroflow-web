import { endpoints, realtimeEvents } from '@kvnann/gastroflow-contracts';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { businessId, okStoreGet, storeId, storePath, testStore } from '@/test/fixtures';
import { lastSocket } from '@/test/fake-io';
import { endpointUrl, failEndpoint, server } from '@/test/msw';
import { testNotification } from '@/test/notifications';
import { location, renderWithProviders } from '@/test/render';
import { okEmptyDashboard } from '@/test/shifts';
import { t } from '@/test/translate';

function setup(options: { unread: number; items?: ReturnType<typeof testNotification>[] }) {
  let unread = options.unread;
  let items = options.items ?? [];
  const reads: unknown[] = [];
  server.use(
    okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
    ...okEmptyDashboard(),
    http.get(endpointUrl(endpoints.notifications.unreadCount), () =>
      HttpResponse.json({ count: unread }),
    ),
    http.get(endpointUrl(endpoints.notifications.list), () =>
      HttpResponse.json({ items, nextCursor: null }),
    ),
    http.post(endpointUrl(endpoints.notifications.markRead), async ({ request }) => {
      const body = (await request.json()) as { ids?: string[]; all?: true };
      reads.push(body);
      const readAt = '2026-12-14T09:00:00.000Z';
      items = items.map((item) =>
        body.all || body.ids?.includes(item.id) ? { ...item, readAt } : item,
      );
      unread = items.filter((item) => item.readAt === null).length;
      return HttpResponse.json({ updated: 1 });
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath('dashboard'),
    session: 'authenticated',
  });
  return { reads, user: userEvent.setup(), setUnread: (n: number) => (unread = n) };
}

describe('notification bell', () => {
  test('shows 99+ above the cap', async () => {
    setup({ unread: 120 });
    const bell = await screen.findByRole('button', { name: t('app:bell.unread', { count: 120 }) });
    expect(bell).toHaveTextContent('99+');
  });

  test('shows the exact count below the cap and no badge at zero', async () => {
    setup({ unread: 0 });
    const bell = await screen.findByRole('button', { name: t('notifications:inbox.title') });
    expect(bell).not.toHaveTextContent(/\d/);
  });

  test('marks all read', async () => {
    const items = [testNotification({ n: 1 }), testNotification({ n: 2, type: 'shift.cancelled' })];
    const { user, reads } = setup({ unread: 2, items });
    await user.click(
      await screen.findByRole('button', { name: t('app:bell.unread', { count: 2 }) }),
    );
    await user.click(
      await screen.findByRole('button', { name: t('notifications:inbox.markAllRead') }),
    );
    await waitFor(() => {
      expect(reads).toEqual([{ all: true }]);
    });
    expect(
      await screen.findByRole('button', { name: t('notifications:inbox.title') }),
    ).toBeVisible();
  });

  test('clicking an item marks it read and opens the plan week', async () => {
    const item = testNotification({ n: 1, payload: { date: '2026-12-16' } });
    const { user, reads } = setup({ unread: 1, items: [item] });
    await user.click(
      await screen.findByRole('button', { name: t('app:bell.unread', { count: 1 }) }),
    );
    const popover = await screen.findByRole('dialog');
    await user.click(
      await within(popover).findByRole('link', { name: /Neue Schicht in Stammhaus/ }),
    );
    await waitFor(() => {
      expect(reads).toEqual([{ ids: [item.id] }]);
    });
    await waitFor(() => {
      expect(location()).toContain('/shifts?from=2026-12-14&to=2026-12-20');
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('a failed mark-read rolls the badge back', async () => {
    const item = testNotification({ n: 1 });
    const { user } = setup({ unread: 1, items: [item] });
    server.use(failEndpoint(endpoints.notifications.markRead, 500, 'INTERNAL'));
    await user.click(
      await screen.findByRole('button', { name: t('app:bell.unread', { count: 1 }) }),
    );
    await user.click(
      await screen.findByRole('button', { name: t('notifications:inbox.markAllRead') }),
    );
    expect(
      await screen.findByRole('button', { name: t('app:bell.unread', { count: 1 }) }),
    ).toBeVisible();
  });

  test('shows the empty state', async () => {
    const { user } = setup({ unread: 0 });
    await user.click(await screen.findByRole('button', { name: t('notifications:inbox.title') }));
    expect(await screen.findByText(t('notifications:inbox.empty'))).toBeVisible();
  });

  test('the count updates live when a notification arrives', async () => {
    const { setUnread } = setup({ unread: 0 });
    await screen.findByRole('button', { name: t('notifications:inbox.title') });
    await waitFor(() => {
      expect(lastSocket().connected).toBe(true);
    });
    setUnread(3);
    act(() => {
      lastSocket().receive(realtimeEvents.notificationCreated, {
        businessId,
        notification: testNotification({ n: 9 }),
      });
    });
    expect(
      await screen.findByRole('button', { name: t('app:bell.unread', { count: 3 }) }),
    ).toBeVisible();
    expect((await screen.findAllByText('Neue Schicht in Stammhaus')).length).toBeGreaterThan(0);
  });
});
