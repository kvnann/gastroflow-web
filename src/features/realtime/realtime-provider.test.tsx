import { endpoints, realtimeEvents } from '@kvnann/gastroflow-contracts';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  defaultMemberships,
  okStoreGet,
  secondStoreId,
  storeId,
  storePath,
  testId,
  testStore,
} from '@/test/fixtures';
import { fakeSockets, lastSocket } from '@/test/fake-io';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { lena, testEntryList, testLiveBoard, testLiveMember } from '@/test/time-tracking';
import { okEmptyDashboard, testView } from '@/test/shifts';
import { t } from '@/test/translate';

const ctx = { businessId, storeId };

describe('realtime provider', () => {
  test('connects when signed in and subscribes the current store', async () => {
    server.use(
      okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
      ...okEmptyDashboard(),
    );
    renderWithProviders(<AppRouter />, { route: storePath('dashboard'), session: 'authenticated' });
    await waitFor(() => {
      expect(lastSocket().emitted(realtimeEvents.subscribeStore)).toEqual([ctx]);
    });
    expect(fakeSockets).toHaveLength(1);
    expect(lastSocket().lastHandshake.auth).toHaveProperty('token');
  });

  test('does not connect while anonymous', async () => {
    renderWithProviders(<AppRouter />, { route: '/login', session: 'anonymous' });
    await screen.findByRole('button', { name: /Anmelden/ });
    expect(fakeSockets).toHaveLength(0);
  });

  test('switching store unsubscribes the old one', async () => {
    server.use(
      okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
      ...okEmptyDashboard(),
    );
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: storePath('dashboard'), session: 'authenticated' });
    await waitFor(() => {
      expect(fakeSockets).toHaveLength(1);
    });
    await user.click(
      await screen.findByRole('button', { name: new RegExp(t('stores:switcher.label')) }),
    );
    await user.click(await screen.findByRole('menuitemradio', { name: 'Altstadt' }));
    await waitFor(() => {
      expect(lastSocket().emitted(realtimeEvents.subscribeStore)).toEqual([
        ctx,
        { businessId, storeId: secondStoreId },
      ]);
    });
    expect(lastSocket().emitted(realtimeEvents.unsubscribeStore)).toEqual([ctx]);
    expect(defaultMemberships[0]?.stores.map((store) => store.id)).toContain(secondStoreId);
  });

  test('shifts.changed refetches only plan queries that cover a changed date', async () => {
    let planRequests = 0;
    server.use(
      http.get(endpointUrl(endpoints.shifts.range), () => {
        planRequests += 1;
        return HttpResponse.json({
          shifts: [],
          plans: [],
          roster: [],
          externalShifts: [],
          storeRules: null,
        });
      }),
      okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
      ...okEmptyDashboard(),
    );
    const { queryClient } = renderWithProviders(<AppRouter />, {
      route: storePath('dashboard'),
      session: 'authenticated',
    });
    await waitFor(() => {
      expect(planRequests).toBeGreaterThan(0);
    });
    const today = queryClient
      .getQueryCache()
      .findAll({ queryKey: [businessId, storeId, 'shifts'] })[0];
    const range = today?.queryKey[3] as { from: string; to: string };
    const before = planRequests;
    act(() => {
      lastSocket().receive(realtimeEvents.shiftsChanged, {
        businessId,
        storeId,
        dates: ['1999-01-01'],
      });
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(planRequests).toBe(before);
    act(() => {
      lastSocket().receive(realtimeEvents.shiftsChanged, {
        businessId,
        storeId,
        dates: [range.from],
      });
    });
    await waitFor(() => {
      expect(planRequests).toBe(before + 1);
    });
  });

  test('a reconnect refetches the store queries and the notifications', async () => {
    let planRequests = 0;
    let countRequests = 0;
    server.use(
      http.get(endpointUrl(endpoints.shifts.range), () => {
        planRequests += 1;
        return HttpResponse.json({
          shifts: [],
          plans: [],
          roster: [],
          externalShifts: [],
          storeRules: null,
        });
      }),
      http.get(endpointUrl(endpoints.notifications.unreadCount), () => {
        countRequests += 1;
        return HttpResponse.json({ count: 0 });
      }),
      okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
      ...okEmptyDashboard(),
    );
    renderWithProviders(<AppRouter />, {
      route: storePath('dashboard'),
      session: 'authenticated',
    });
    await waitFor(() => {
      expect(planRequests).toBeGreaterThan(0);
      expect(countRequests).toBeGreaterThan(0);
    });
    const [plans, counts] = [planRequests, countRequests];
    act(() => {
      lastSocket().dropConnection();
    });
    await waitFor(() => {
      expect(planRequests).toBe(plans + 1);
      expect(countRequests).toBe(counts + 1);
    });
  });

  test('closes the connection on sign-out', async () => {
    server.use(
      okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
      ...okEmptyDashboard(),
      http.post(endpointUrl(endpoints.auth.logout), () => HttpResponse.json({})),
    );
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: storePath('dashboard'), session: 'authenticated' });
    await waitFor(() => {
      expect(fakeSockets).toHaveLength(1);
    });
    await user.click(await screen.findByRole('button', { name: new RegExp(t('nav:userMenu')) }));
    await user.click(await screen.findByRole('menuitem', { name: t('nav:logout') }));
    await waitFor(() => {
      expect(lastSocket().connected).toBe(false);
    });
  });

  test('schedule.run moves the progress, and a finished run refetches the plan and the unread count', async () => {
    let planRequests = 0;
    let unreadRequests = 0;
    server.use(
      http.get(endpointUrl(endpoints.shifts.range), () => {
        planRequests += 1;
        return HttpResponse.json(testView());
      }),
      http.get(endpointUrl(endpoints.notifications.unreadCount), () => {
        unreadRequests += 1;
        return HttpResponse.json({ count: 0 });
      }),
      okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
      ...okEmptyDashboard(),
    );
    const { queryClient } = renderWithProviders(<AppRouter />, {
      route: storePath('dashboard'),
      session: 'authenticated',
    });
    await waitFor(() => {
      expect(lastSocket().emitted(realtimeEvents.subscribeStore)).toEqual([ctx]);
    });
    await waitFor(() => {
      expect(planRequests).toBeGreaterThan(0);
      expect(unreadRequests).toBeGreaterThan(0);
    });
    const run = { id: testId(900), from: '2026-12-21', to: '2027-01-03', errorCode: null };
    const runKey = [businessId, storeId, 'schedule-runs', run.id];
    queryClient.setQueryData(runKey, { ...run, status: 'queued', progress: null });
    act(() => {
      lastSocket().receive(realtimeEvents.scheduleRunUpdated, {
        businessId,
        storeId,
        run: { ...run, status: 'running', progress: { phase: 'solving', percent: 55 } },
      });
    });
    expect(queryClient.getQueryData(runKey)).toMatchObject({
      status: 'running',
      progress: { percent: 55 },
    });
    const before = { plan: planRequests, unread: unreadRequests };
    act(() => {
      lastSocket().receive(realtimeEvents.scheduleRunUpdated, {
        businessId,
        storeId,
        run: { ...run, status: 'succeeded', progress: null },
      });
    });
    await waitFor(() => {
      expect(planRequests).toBeGreaterThan(before.plan);
      expect(unreadRequests).toBeGreaterThan(before.unread);
    });
  });

  test('time.status patches the cached live board and a reconnect refetches board and entries', async () => {
    let boardReads = 0;
    server.use(
      http.get(endpointUrl(endpoints.timeTracking.live), () => {
        boardReads += 1;
        return HttpResponse.json(testLiveBoard([testLiveMember({ memberId: lena })]));
      }),
      okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
      ...okEmptyDashboard(),
    );
    const { queryClient } = renderWithProviders(<AppRouter />, {
      route: storePath('dashboard'),
      session: 'authenticated',
    });
    await waitFor(() => {
      expect(boardReads).toBe(1);
      expect(lastSocket().emitted(realtimeEvents.subscribeStore)).toEqual([ctx]);
    });
    const entriesKey = [
      businessId,
      storeId,
      'time-entries',
      { from: '2026-12-15', to: '2026-12-15' },
    ];
    queryClient.setQueryData(entriesKey, testEntryList());
    act(() => {
      lastSocket().receive(realtimeEvents.timeStatus, {
        businessId,
        storeId,
        date: '2026-12-15',
        members: [{ memberId: lena, state: 'working', since: '2026-12-15T08:02:00.000Z' }],
      });
    });
    const board = queryClient.getQueryData<{ members: { status: string }[] }>([
      businessId,
      storeId,
      'time-tracking',
      'live',
    ]);
    expect(board?.members[0]?.status).toBe('working');
    expect(boardReads).toBe(1);
    act(() => {
      lastSocket().dropConnection();
    });
    await waitFor(() => {
      expect(boardReads).toBe(2);
    });
    expect(queryClient.getQueryState(entriesKey)?.isInvalidated).toBe(true);
  });
});
