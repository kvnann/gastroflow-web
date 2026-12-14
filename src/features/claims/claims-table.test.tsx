import { endpoints, type ShiftClaim } from '@kvnann/gastroflow-contracts';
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
import { testClaim, testShift } from '@/test/shifts';
import { t } from '@/test/translate';

const claim = testClaim({
  id: testId(700),
  shift: testShift({ id: testId(1), date: '2026-12-15', startTime: '10:00', endTime: '18:00' }),
});

function setup(options: { claims?: ShiftClaim[]; manager?: 'view' | 'edit' } = {}) {
  let pending = options.claims ?? [claim];
  const calls: { approve: string[]; reject: { id: string; body: unknown }[] } = {
    approve: [],
    reject: [],
  };
  server.use(
    okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
    http.get(endpointUrl(endpoints.shiftClaims.list), ({ request }) =>
      HttpResponse.json(
        new URL(request.url).searchParams.get('status') === 'pending' ? pending : [],
      ),
    ),
    http.post(endpointUrl(endpoints.shiftClaims.approve), ({ params }) => {
      calls.approve.push(String(params.claimId));
      pending = pending.filter((item) => item.id !== params.claimId);
      return HttpResponse.json({ ...claim, status: 'approved' });
    }),
    http.post(endpointUrl(endpoints.shiftClaims.reject), async ({ params, request }) => {
      calls.reject.push({ id: String(params.claimId), body: await request.json() });
      pending = pending.filter((item) => item.id !== params.claimId);
      return HttpResponse.json({ ...claim, status: 'rejected' });
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath('shifts/claims'),
    session: 'authenticated',
    memberships: [
      testMembership({
        businessId,
        name: 'Schneider Gastro',
        stores: [{ id: storeId, name: 'Stammhaus', role: 'manager' }],
      }),
    ],
    permissions: memberPermissions('manager', { shifts: options.manager ?? 'edit' }),
  });
  return { calls, user: userEvent.setup() };
}

describe('claims table', () => {
  test('lists the pending claims with shift, claimant and request time', async () => {
    setup();
    const row = (await screen.findByText(/Lena Hoffmann/)).closest('tr');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText(/10:00–18:00/)).toBeVisible();
    expect(
      within(row as HTMLElement).getByText(/13\.12\.26, 09:30|13\.12\.2026, 09:30/),
    ).toBeVisible();
  });

  test('approving calls the endpoint and removes the row', async () => {
    const { user, calls } = setup();
    await user.click(
      await screen.findByRole('button', { name: new RegExp(t('shifts:claims.approve')) }),
    );
    await waitFor(() => {
      expect(calls.approve).toEqual([claim.id]);
    });
    expect(await screen.findByText(t('shifts:claims.empty'))).toBeVisible();
    expect(screen.queryByText(/Lena Hoffmann/)).toBeNull();
  });

  test('rejecting without a reason sends null', async () => {
    const { user, calls } = setup();
    await user.click(
      await screen.findByRole('button', { name: new RegExp(t('shifts:claims.reject')) }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: t('shifts:claims.reject') }));
    await waitFor(() => {
      expect(calls.reject).toEqual([{ id: claim.id, body: { reason: null } }]);
    });
  });

  test('a reason is sent as typed', async () => {
    const { user, calls } = setup();
    await user.click(
      await screen.findByRole('button', { name: new RegExp(t('shifts:claims.reject')) }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(t('shifts:claims.reason')), 'Team is full');
    await user.click(within(dialog).getByRole('button', { name: t('shifts:claims.reject') }));
    await waitFor(() => {
      expect(calls.reject).toEqual([{ id: claim.id, body: { reason: 'Team is full' } }]);
    });
  });

  test('SHIFT_ALREADY_TAKEN is shown translated and the list is refreshed', async () => {
    const { user } = setup();
    let lists = 0;
    server.use(
      http.get(endpointUrl(endpoints.shiftClaims.list), () => {
        lists += 1;
        return HttpResponse.json(lists === 1 ? [claim] : []);
      }),
      http.post(endpointUrl(endpoints.shiftClaims.approve), () =>
        HttpResponse.json({ code: 'SHIFT_ALREADY_TAKEN', message: '' }, { status: 409 }),
      ),
    );
    await user.click(
      await screen.findByRole('button', { name: new RegExp(t('shifts:claims.approve')) }),
    );
    expect(await screen.findByText(t('errors:SHIFT_ALREADY_TAKEN'))).toBeVisible();
    expect(await screen.findByText(t('shifts:claims.empty'))).toBeVisible();
  });

  test('a viewer sees the claims without decision buttons', async () => {
    setup({ manager: 'view' });
    await screen.findByText(/Lena Hoffmann/);
    expect(
      screen.queryByRole('button', { name: new RegExp(t('shifts:claims.approve')) }),
    ).toBeNull();
  });
});
