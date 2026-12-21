import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, test, vi } from 'vitest';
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
import { testClaim, testRoster, testShift, testView } from '@/test/shifts';
import { t } from '@/test/translate';
import { testLiveBoard, testLiveMember } from '@/test/time-tracking';

const lena = testId(401);
const openShift = testShift({
  id: testId(2),
  date: '2026-12-15',
  startTime: '18:00',
  endTime: '22:00',
});
const lenaShift = testShift({
  id: testId(1),
  date: '2026-12-15',
  assigneeMemberId: lena,
  startTime: '09:00',
  endTime: '17:00',
});
const claim = testClaim({ id: testId(700), shift: openShift });

afterEach(() => {
  vi.useRealTimers();
});

function setup(role: 'manager' | 'worker', now = '2026-12-14T23:30:00Z', clockedIn = false) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(now));
  const ranges: { from: string | null; to: string | null }[] = [];
  const approved: string[] = [];
  server.use(
    okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
    http.get(endpointUrl(endpoints.shifts.range), ({ request }) => {
      const query = new URL(request.url).searchParams;
      const from = query.get('from');
      ranges.push({ from, to: query.get('to') });
      return HttpResponse.json(
        testView({
          from: from ?? '',
          to: query.get('to') ?? '',
          roster: [testRoster({ memberId: lena, firstName: 'Lena', lastName: 'Hoffmann' })],
          shifts: from === '2026-12-15' ? [lenaShift, openShift] : [],
        }),
      );
    }),
    http.get(endpointUrl(endpoints.openShifts.list), () =>
      HttpResponse.json({
        claimMode: 'approval',
        items: [{ shift: openShift, claimable: true, blockers: [], myClaim: null }],
      }),
    ),
    http.get(endpointUrl(endpoints.shiftClaims.list), () => HttpResponse.json([claim])),
    http.get(endpointUrl(endpoints.timeTracking.live), () =>
      HttpResponse.json(
        testLiveBoard([
          testLiveMember({ memberId: lena, state: 'working', status: 'working' }),
          testLiveMember({ memberId: testId(402), firstName: 'Paul', state: 'out' }),
        ]),
      ),
    ),
    http.post(endpointUrl(endpoints.shiftClaims.approve), ({ params }) => {
      approved.push(String(params.claimId));
      return HttpResponse.json({ ...claim, status: 'approved' });
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath('dashboard'),
    session: 'authenticated',
    memberships: [
      testMembership({
        businessId,
        name: 'Schneider Gastro',
        stores: [{ id: storeId, name: 'Stammhaus', role }],
      }),
    ],
    permissions: memberPermissions(
      role,
      role === 'manager' ? { shifts: 'edit', ...(clockedIn ? { time_tracking: 'view' } : {}) } : {},
    ),
  });
  return { ranges, approved, user: userEvent.setup() };
}

describe('dashboard', () => {
  test('today uses the store zone: 23:30 UTC is already the next day in Berlin', async () => {
    const { ranges } = setup('manager');
    const card = (await screen.findByText(t('home:dashboard.todayShifts'))).closest(
      'div[aria-labelledby]',
    );
    expect(await within(card as HTMLElement).findByText(/Lena Hoffmann/)).toBeVisible();
    expect(within(card as HTMLElement).getByText(/09:00–17:00/)).toBeVisible();
    expect(ranges).toContainEqual({ from: '2026-12-15', to: '2026-12-15' });
  });

  test('open shifts of today are highlighted', async () => {
    setup('manager');
    const card = (await screen.findByText(t('home:dashboard.todayShifts'))).closest(
      'div[aria-labelledby]',
    );
    const open = await within(card as HTMLElement).findByText(/18:00–22:00/);
    expect(open.closest('li')).toHaveAttribute('data-open', 'true');
  });

  test('open shifts card lists the next seven days with a link to the plan', async () => {
    setup('manager');
    const card = (await screen.findByText(t('home:dashboard.openShifts'))).closest(
      'div[aria-labelledby]',
    );
    expect(await within(card as HTMLElement).findByText(/18:00–22:00/)).toBeVisible();
    expect(
      within(card as HTMLElement).getByRole('link', { name: t('app:dashboard.toPlan') }),
    ).toBeVisible();
  });

  test('a manager approves a claim from the dashboard', async () => {
    const { user, approved } = setup('manager');
    await user.click(
      await screen.findByRole('button', { name: new RegExp(t('shifts:claims.approve')) }),
    );
    await vi.waitFor(() => {
      expect(approved).toEqual([claim.id]);
    });
  });

  test('a worker does not see pending claims', async () => {
    setup('worker');
    await screen.findByText(t('home:dashboard.todayShifts'));
    await screen.findByText(t('home:dashboard.openShifts'));
    expect(screen.queryByText(t('home:dashboard.pendingClaims'))).toBeNull();
  });

  test('the clocked-in card lists who is in and needs the time tracking grant', async () => {
    setup('manager', '2026-12-14T23:30:00Z', true);
    const card = (await screen.findByText(/1 Person eingestempelt/)).closest(
      'div[aria-labelledby]',
    );
    expect(within(card as HTMLElement).getByText(/Lena Hoffmann/)).toBeVisible();
    expect(within(card as HTMLElement).queryByText(/Paul/)).toBeNull();
  });

  test('the clocked-in card is absent without the grant', async () => {
    setup('manager');
    await screen.findByText(t('home:dashboard.todayShifts'));
    expect(screen.queryByText(/eingestempelt/)).toBeNull();
  });

  test('empty states are translated', async () => {
    setup('manager', '2026-12-20T10:00:00Z');
    expect(await screen.findByText(t('home:dashboard.noShiftsToday'))).toBeVisible();
  });

  test('unpublished shifts of today carry a draft marker', async () => {
    setup('manager');
    const card = (await screen.findByText(t('home:dashboard.todayShifts'))).closest(
      'div[aria-labelledby]',
    );
    expect(
      (await within(card as HTMLElement).findAllByText(t('app:scheduler.draftMarker'))).length,
    ).toBe(2);
  });

  test('the absence and availability cards need their permissions', async () => {
    setup('manager');
    await screen.findByText(t('home:dashboard.todayShifts'));
    expect(screen.queryByText(t('app:scheduler.pendingAbsences'))).toBeNull();
    expect(screen.queryByText(t('app:scheduler.openRequest'))).toBeNull();
  });
});
