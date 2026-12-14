import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { AppRouter } from '@/router';
import {
  memberPermissions,
  okStoreGet,
  storeId,
  storePath,
  testId,
  testMember,
  testStore,
} from '@/test/fixtures';
import { endpointUrl, failEndpoint, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
}

function renderDetail(
  options: {
    owner?: boolean;
    permissions?: 'owner' | 'worker';
    timezone?: string;
    storeDelayMs?: number;
  } = {},
) {
  const bodies: unknown[] = [];
  const member = testMember({ isOwner: options.owner ?? false, stores: [] });
  server.use(
    ...(options.storeDelayMs
      ? [
          http.get(endpointUrl(endpoints.stores.get), async () => {
            await delay(options.storeDelayMs);
            return HttpResponse.json(
              testStore({ id: storeId, timezone: options.timezone ?? 'Europe/Berlin' }),
            );
          }),
        ]
      : [okStoreGet([testStore({ id: storeId, timezone: options.timezone ?? 'Europe/Berlin' })])]),
    http.get(endpointUrl(endpoints.members.get), () => HttpResponse.json(member)),
    http.get(endpointUrl(endpoints.permissions.getForMember), () =>
      HttpResponse.json({ memberId: member.id, storeId: testId(11), role: 'worker', grants: [] }),
    ),
    http.post(endpointUrl(endpoints.members.leave), async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ ...member, status: 'left', leftOn: today() });
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath(`workers/${member.id}`),
    session: 'authenticated',
    ...(options.permissions === 'worker'
      ? { permissions: memberPermissions('worker', { workers: 'view' }) }
      : {}),
  });
  return { bodies, user: userEvent.setup() };
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: t('workers:leave.title') }));
  return screen.findByRole('dialog');
}

afterEach(() => {
  vi.useRealTimers();
});

describe('leave dialog', () => {
  test.each([
    ['Pacific/Auckland', '2027-03-02'],
    ['Pacific/Pago_Pago', '2027-03-01'],
  ])('proposes the day in the store time zone (%s)', async (timezone, expected) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-01T23:30:00Z') });
    const { user } = renderDetail({ timezone });
    const dialog = await openDialog(user);
    expect(within(dialog).getByLabelText(t('workers:leave.date'))).toHaveValue(expected);
  });

  test('the proposed day waits for the store instead of using the browser time zone', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-01T23:30:00Z') });
    const { user } = renderDetail({ timezone: 'Pacific/Auckland', storeDelayMs: 1500 });
    const dialog = await openDialog(user);
    expect(within(dialog).getByLabelText(t('workers:leave.date'))).toHaveValue('');
    await waitFor(
      () => {
        expect(within(dialog).getByLabelText(t('workers:leave.date'))).toHaveValue('2027-03-02');
      },
      { timeout: 4000 },
    );
  });

  test('proposes today and says what ends: access, the current contract, future contracts', async () => {
    const { user } = renderDetail();
    const dialog = await openDialog(user);
    expect(within(dialog).getByLabelText(t('workers:leave.date'))).toHaveValue(today());
    expect(dialog).toHaveTextContent(t('workers:leave.warning'));
    expect(dialog).toHaveTextContent(t('app:workers.detail.leave.contracts'));
  });

  test('records the departure for the chosen date', async () => {
    const { user, bodies } = renderDetail();
    const dialog = await openDialog(user);
    const date = within(dialog).getByLabelText(t('workers:leave.date'));
    await user.clear(date);
    await user.type(date, '2027-02-15');
    await user.click(within(dialog).getByRole('button', { name: t('workers:leave.submit') }));
    await waitFor(() => {
      expect(bodies).toEqual([{ leftOn: '2027-02-15' }]);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  test('LAST_OWNER is shown translated and the dialog stays open', async () => {
    const { user } = renderDetail({ owner: true });
    server.use(failEndpoint(endpoints.members.leave, 409, 'LAST_OWNER'));
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: t('workers:leave.submit') }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(t('errors:LAST_OWNER'));
  });

  test('is not offered without permission to edit workers', async () => {
    renderDetail({ permissions: 'worker' });
    await screen.findByRole('heading', { name: 'Jonas Weber' });
    expect(screen.queryByRole('button', { name: t('workers:leave.title') })).toBeNull();
  });
});
