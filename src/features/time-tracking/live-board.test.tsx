import { endpoints, realtimeEvents } from '@kvnann/gastroflow-contracts';
import { act, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  defined,
  memberPermissions,
  okStoreGet,
  storeId,
  storePath,
  testMembership,
  testStore,
} from '@/test/fixtures';
import { lastSocket } from '@/test/fake-io';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';
import { lena, okTimeTrackingBasics, testLiveBoard, testLiveMember } from '@/test/time-tracking';

afterEach(() => {
  vi.useRealTimers();
});

function setup(boards: ReturnType<typeof testLiveBoard>[]) {
  let requests = 0;
  server.use(
    http.get(endpointUrl(endpoints.timeTracking.live), () => {
      const board = boards[Math.min(requests, boards.length - 1)];
      requests += 1;
      return HttpResponse.json(board);
    }),
    okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
    ...okTimeTrackingBasics(),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath('time-tracking'),
    session: 'authenticated',
    memberships: [
      testMembership({
        businessId,
        name: 'Schneider Gastro',
        stores: [{ id: storeId, name: 'Stammhaus', role: 'manager' }],
      }),
    ],
    permissions: memberPermissions('manager', { time_tracking: 'view' }),
  });
  return { requests: () => requests };
}

const notArrived = testLiveBoard([testLiveMember({ memberId: lena })]);
const working = testLiveBoard([
  testLiveMember({
    memberId: lena,
    state: 'working',
    status: 'working',
    since: '2026-12-15T08:02:00.000Z',
  }),
]);

const group = (status: string) =>
  screen
    .getByRole('heading', { name: new RegExp(t(`timeTracking:liveStatus.${status}`)) })
    .closest('section') ?? undefined;

describe('live board', () => {
  test('a time.status event moves Lena to Working without a refetch', async () => {
    const { requests } = setup([notArrived]);
    await vi.waitFor(() => {
      expect(group('not_arrived')).toBeDefined();
    });
    expect(within(defined(group('not_arrived'))).getByText(/Lena Hoffmann/)).toBeVisible();
    act(() => {
      lastSocket().receive(realtimeEvents.timeStatus, {
        businessId,
        storeId,
        date: '2026-12-15',
        members: [{ memberId: lena, state: 'working', since: '2026-12-15T08:02:00.000Z' }],
      });
    });
    await vi.waitFor(() => {
      expect(group('working')).toBeDefined();
    });
    expect(within(defined(group('working'))).getByText(/seit 09:02/)).toBeVisible();
    expect(requests()).toBe(1);
  });

  test('with the socket silent the 60 second refetch still updates the row', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    setup([notArrived, working]);
    await vi.waitFor(() => {
      expect(group('not_arrived')).toBeDefined();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    await vi.waitFor(() => {
      expect(group('working')).toBeDefined();
    });
  });
});
