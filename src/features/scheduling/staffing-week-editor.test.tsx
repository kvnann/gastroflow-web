import {
  endpoints,
  type StaffingException,
  type StaffingRequirement,
} from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  memberPermissions,
  okStoreGet,
  ownerPermissions,
  storeId,
  storePath,
  testId,
  testMembership,
  testStore,
} from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

const monday: StaffingRequirement = {
  id: testId(700),
  weekday: 1,
  startTime: '09:00',
  endTime: '17:00',
  headcount: 2,
  description: 'Service',
};

function renderStaffing(
  options: { manager?: 'view' | 'edit'; exceptions?: StaffingException[] } = {},
) {
  const puts: { items: unknown[] }[] = [];
  const exceptionPuts: { date: string; body: unknown }[] = [];
  const removed: string[] = [];
  server.use(
    okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
    http.get(endpointUrl(endpoints.staffingRequirements.list), () => HttpResponse.json([monday])),
    http.put(endpointUrl(endpoints.staffingRequirements.replace), async ({ request }) => {
      const body = (await request.json()) as { items: { weekday: number }[] };
      puts.push(body);
      return HttpResponse.json(body.items.map((item, i) => ({ ...item, id: testId(800 + i) })));
    }),
    http.get(endpointUrl(endpoints.staffingExceptions.list), () =>
      HttpResponse.json(options.exceptions ?? []),
    ),
    http.put(endpointUrl(endpoints.staffingExceptions.put), async ({ request, params }) => {
      const body = (await request.json()) as Record<string, unknown>;
      exceptionPuts.push({ date: String(params.date), body });
      return HttpResponse.json({ id: testId(900), date: params.date, ...body });
    }),
    http.delete(endpointUrl(endpoints.staffingExceptions.remove), ({ params }) => {
      removed.push(String(params.date));
      return HttpResponse.json({});
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath('store-settings/staffing'),
    session: 'authenticated',
    ...(options.manager
      ? {
          memberships: [
            testMembership({
              businessId,
              name: 'Schneider Gastro',
              stores: [{ id: storeId, name: 'Stammhaus', role: 'manager' }],
            }),
          ],
          permissions: memberPermissions('manager', { store_settings: options.manager }),
        }
      : { permissions: ownerPermissions }),
  });
  return { puts, exceptionPuts, removed, user: userEvent.setup() };
}

const row = (weekday: number) =>
  screen.findByRole('group', { name: t(`scheduling:weekdays.${String(weekday)}`) });

async function fillWindow(
  user: ReturnType<typeof userEvent.setup>,
  popover: HTMLElement,
  values: { start: string; end: string; headcount: string; description?: string },
) {
  const set = async (label: string, value: string) => {
    const input = within(popover).getByLabelText(label);
    await user.clear(input);
    await user.type(input, value);
  };
  await set(t('app:staffing.start'), values.start);
  await set(t('app:staffing.end'), values.end);
  await set(t('scheduling:staffing.headcount'), values.headcount);
  if (values.description) await set(t('scheduling:staffing.description'), values.description);
}

describe('staffing week editor', () => {
  test('shows each window as a bar with its headcount and description', async () => {
    renderStaffing();
    const monday = await row(1);
    expect(
      await within(monday).findByRole('button', { name: '09:00–17:00, 2× Service' }),
    ).toBeInTheDocument();
  });

  test('adds a window and saves the whole week', async () => {
    const { user, puts } = renderStaffing();
    const tuesday = await row(2);
    await user.click(
      await within(tuesday).findByRole('button', {
        name: new RegExp(t('scheduling:staffing.addWindow')),
      }),
    );
    const popover = await screen.findByRole('dialog');
    await fillWindow(user, popover, {
      start: '1000',
      end: '1800',
      headcount: '3',
      description: 'Küche',
    });
    await user.click(within(popover).getByRole('button', { name: t('app:staffing.apply') }));
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect(puts[0]?.items).toEqual([
      { weekday: 1, startTime: '09:00', endTime: '17:00', headcount: 2, description: 'Service' },
      { weekday: 2, startTime: '10:00', endTime: '18:00', headcount: 3, description: 'Küche' },
    ]);
  });

  test('overlapping staffing windows cannot be saved', async () => {
    const { user, puts } = renderStaffing();
    const mondayRow = await row(1);
    await user.click(
      await within(mondayRow).findByRole('button', {
        name: new RegExp(t('scheduling:staffing.addWindow')),
      }),
    );
    const popover = await screen.findByRole('dialog');
    await fillWindow(user, popover, { start: '1600', end: '2000', headcount: '1' });
    await user.click(within(popover).getByRole('button', { name: t('app:staffing.apply') }));
    expect(await within(popover).findByRole('alert')).toHaveTextContent(t('app:staffing.overlap'));
    expect(screen.getByRole('button', { name: t('common:save') })).toBeDisabled();
    expect(puts).toEqual([]);
  });

  test('a window touching another end to start is accepted', async () => {
    const { user } = renderStaffing();
    const mondayRow = await row(1);
    await user.click(
      await within(mondayRow).findByRole('button', {
        name: new RegExp(t('scheduling:staffing.addWindow')),
      }),
    );
    const popover = await screen.findByRole('dialog');
    await fillWindow(user, popover, { start: '1700', end: '2100', headcount: '1' });
    await user.click(within(popover).getByRole('button', { name: t('app:staffing.apply') }));
    expect(
      await within(mondayRow).findByRole('button', { name: '17:00–21:00, 1×' }),
    ).toBeInTheDocument();
  });

  test('deleting a window removes it from the saved week', async () => {
    const { user, puts } = renderStaffing();
    const mondayRow = await row(1);
    await user.click(await within(mondayRow).findByRole('button', { name: /09:00–17:00/ }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('app:staffing.delete'),
      }),
    );
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(puts).toEqual([{ items: [] }]);
    });
  });

  test('view-only user sees no save button', async () => {
    renderStaffing({ manager: 'view' });
    const mondayRow = await row(1);
    await within(mondayRow).findByRole('button', { name: /09:00–17:00/ });
    expect(screen.queryByRole('button', { name: t('common:save') })).toBeNull();
    expect(
      screen.queryByRole('button', { name: new RegExp(t('scheduling:staffing.addWindow')) }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: t('scheduling:staffing.addException') }),
    ).toBeNull();
  });
});

describe('staffing exceptions', () => {
  const closedDay: StaffingException = {
    id: testId(901),
    date: '2099-12-24',
    mode: 'closed',
    items: [],
    note: 'Heiligabend',
  };

  test('lists the exceptions of the next year', async () => {
    renderStaffing({ exceptions: [closedDay] });
    expect(await screen.findByText('Heiligabend')).toBeInTheDocument();
    expect(screen.getByText(t('app:staffing.closedDay'))).toBeInTheDocument();
  });

  test('adds an exception with a replacement window', async () => {
    const { user, exceptionPuts } = renderStaffing();
    await user.click(
      await screen.findByRole('button', { name: t('scheduling:staffing.addException') }),
    );
    const dialog = await screen.findByRole('dialog');
    const date = within(dialog).getByLabelText(t('scheduling:staffing.exceptionDate'));
    await user.type(date, '2030-05-01');
    await user.click(
      within(dialog).getByRole('button', { name: t('scheduling:staffing.addWindow') }),
    );
    await fillWindow(user, dialog, { start: '1100', end: '1500', headcount: '2' });
    await user.type(within(dialog).getByLabelText(t('app:staffing.note')), 'Feiertag');
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(exceptionPuts).toHaveLength(1);
    });
    expect(exceptionPuts[0]).toEqual({
      date: '2030-05-01',
      body: {
        mode: 'replace',
        items: [{ startTime: '11:00', endTime: '15:00', headcount: 2, description: null }],
        note: 'Feiertag',
      },
    });
  });

  test('deletes an exception', async () => {
    const { user, removed } = renderStaffing({ exceptions: [closedDay] });
    await user.click(
      await screen.findByRole('button', { name: new RegExp(t('app:staffing.exceptionDelete')) }),
    );
    await waitFor(() => {
      expect(removed).toEqual(['2099-12-24']);
    });
  });
});
