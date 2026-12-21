import { endpoints, type Absence } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { AppRouter } from '@/router';
import { testAbsence } from '@/test/absences';
import { memberPermissions, okStoreGet, storeId, storePath, testStore } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

// The queue reads windows relative to today; the fixture sits in the first one.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-20T10:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

function setup(level: 'view' | 'edit', approve?: (body: unknown) => Response) {
  const bodies: unknown[] = [];
  const absence = testAbsence();
  server.use(
    okStoreGet([testStore({ id: storeId })]),
    http.get(endpointUrl(endpoints.absences.list), ({ request }) =>
      HttpResponse.json(
        new URL(request.url).searchParams.get('from') === '2026-11-20' ? [absence] : [],
      ),
    ),
    http.post(endpointUrl(endpoints.absences.approve), async ({ request }) => {
      const body: unknown = await request.json();
      bodies.push(body);
      return approve
        ? approve(body)
        : HttpResponse.json({
            absence: { ...absence, status: 'approved' } satisfies Absence,
            warnings: [],
          });
    }),
    http.get(endpointUrl(endpoints.vacationBalances.get), () =>
      HttpResponse.json({
        memberId: absence.memberId,
        year: 2026,
        allowance: 24,
        carriedOver: 0,
        carryOverUsed: 0,
        carryOverExpired: 0,
        carryOverExpiresOn: null,
        adjustments: 0,
        taken: 0,
        planned: 3,
        requested: 0,
        remaining: 21,
      }),
    ),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath('absences/requests'),
    session: 'authenticated',
    permissions: memberPermissions('manager', { absences: level }),
  });
  return { bodies, user: userEvent.setup() };
}

const approveButton = () =>
  screen.findByRole('button', { name: new RegExp(t('absences:queue.approve')) });

describe('approval queue', () => {
  test('lists the request with the counted days', async () => {
    setup('edit');
    const row = (await screen.findByText(/Lena Hoffmann/)).closest('tr');
    expect(within(row as HTMLElement).getByText('3 Tage')).toBeVisible();
  });

  test('approve is absent without edit permission', async () => {
    setup('view');
    await screen.findByText(/Lena Hoffmann/);
    expect(
      screen.queryByRole('button', { name: new RegExp(t('absences:queue.approve')) }),
    ).toBeNull();
  });

  test('approving sends the version', async () => {
    const { user, bodies } = setup('edit');
    await user.click(await approveButton());
    await waitFor(() => {
      expect(bodies).toEqual([{ version: 1 }]);
    });
  });

  test('a balance that would be exceeded is approved only after the confirmation', async () => {
    let calls = 0;
    const { user, bodies } = setup('edit', () => {
      calls += 1;
      return calls === 1
        ? HttpResponse.json({ code: 'VACATION_BALANCE_EXCEEDED', message: 'x' }, { status: 409 })
        : HttpResponse.json({ absence: testAbsence({ status: 'approved' }), warnings: [] });
    });
    await user.click(await approveButton());
    const dialog = await screen.findByRole('alertdialog');
    expect(bodies).toEqual([{ version: 1 }]);
    await user.click(within(dialog).getByRole('button', { name: t('app:absences.approveAnyway') }));
    await waitFor(() => {
      expect(bodies).toEqual([{ version: 1 }, { version: 1, allowNegative: true }]);
    });
  });
});
