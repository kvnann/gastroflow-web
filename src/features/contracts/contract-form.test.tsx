import { endpoints, type Contract } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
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
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function contract(spec: Partial<Contract> = {}): Contract {
  return {
    id: testId(700),
    memberId: testId(500),
    type: 'part_time',
    validFrom: '2026-01-01',
    validTo: null,
    weeklyMinutes: 1200,
    workingDaysPerWeek: 3,
    workingWeekdays: null,
    payType: 'hourly',
    hourlyRateCents: 1450,
    monthlySalaryCents: null,
    extraHourlyRateCents: null,
    extraHoursEnabled: false,
    vacationDaysPerYear: 12,
    warnings: [],
    ...spec,
  };
}

interface Setup {
  permissions?: ReturnType<typeof memberPermissions>;
  contracts?: Contract[];
  post?: (body: unknown) => Response | Promise<Response>;
}

function renderDetail(setup: Setup = {}) {
  const bodies: unknown[] = [];
  const member = testMember();
  server.use(
    okStoreGet([testStore({ id: storeId })]),
    http.get(endpointUrl(endpoints.members.get), () => HttpResponse.json(member)),
    http.get(endpointUrl(endpoints.permissions.getForMember), () =>
      HttpResponse.json({ memberId: member.id, storeId, role: 'worker', grants: [] }),
    ),
    http.get(endpointUrl(endpoints.contracts.list), () => HttpResponse.json(setup.contracts ?? [])),
    http.get(endpointUrl(endpoints.payOverrides.get), () =>
      HttpResponse.json({ payOverride: null }),
    ),
    http.post(endpointUrl(endpoints.contracts.create), async ({ request }) => {
      const body: unknown = await request.json();
      bodies.push(body);
      return setup.post
        ? setup.post(body)
        : HttpResponse.json(contract({ ...(body as Partial<Contract>) }));
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath(`workers/${member.id}`),
    session: 'authenticated',
    ...(setup.permissions ? { permissions: setup.permissions } : {}),
  });
  return { bodies, user: userEvent.setup() };
}

const payrollManager = memberPermissions('manager', {
  workers: 'edit',
  payroll: 'edit',
});

async function formCard() {
  const heading = await screen.findByText(t('contracts:create'), {
    selector: '[data-slot="card-title"]',
  });
  const card = heading.closest<HTMLElement>('[data-slot="card"]');
  if (!card) throw new Error('contract form card missing');
  return within(card);
}

async function fillBasics(
  user: ReturnType<typeof userEvent.setup>,
  form: Awaited<ReturnType<typeof formCard>>,
) {
  await user.type(form.getByLabelText(t('contracts:fields.validFrom')), '2027-03-01');
  await user.type(form.getByLabelText(t('contracts:fields.weeklyHours')), '38,5');
}

describe('contract form', () => {
  test('switching pay type shows the right fields', async () => {
    const { user } = renderDetail({ permissions: payrollManager });
    const form = await formCard();
    expect(form.getByLabelText(t('contracts:fields.hourlyRate'))).toBeInTheDocument();
    expect(form.queryByLabelText(t('contracts:fields.monthlySalary'))).not.toBeInTheDocument();

    await user.selectOptions(form.getByLabelText(t('contracts:fields.payType')), 'fixed');
    expect(form.getByLabelText(t('contracts:fields.monthlySalary'))).toBeInTheDocument();
    expect(form.queryByLabelText(t('contracts:fields.hourlyRate'))).not.toBeInTheDocument();
    expect(form.queryByLabelText(t('contracts:fields.extraHourlyRate'))).not.toBeInTheDocument();

    await user.selectOptions(
      form.getByLabelText(t('contracts:fields.payType')),
      'fixed_plus_hourly',
    );
    expect(form.getByLabelText(t('contracts:fields.monthlySalary'))).toBeInTheDocument();
    expect(form.queryByLabelText(t('contracts:fields.extraHourlyRate'))).not.toBeInTheDocument();
    await user.click(form.getByRole('switch', { name: t('contracts:fields.extraHoursEnabled') }));
    expect(form.getByLabelText(t('contracts:fields.extraHourlyRate'))).toBeInTheDocument();
  });

  test('vacation helper shows legal minimum for 5 days', async () => {
    renderDetail({ permissions: payrollManager });
    const form = await formCard();
    expect(form.getByText(/20/)).toBeInTheDocument();
  });

  test('the vacation minimum and default follow the working days', async () => {
    const { user } = renderDetail({ permissions: payrollManager });
    const form = await formCard();
    await user.selectOptions(form.getByLabelText(t('contracts:fields.workingDays')), '3');
    expect(form.getByText(t('contracts:vacationMinimum', { days: 12 }))).toBeInTheDocument();
    expect(form.getByLabelText(t('contracts:fields.vacationDays'))).toHaveValue('12');
  });

  test('sends cents and minutes parsed from German input', async () => {
    const { user, bodies } = renderDetail({ permissions: payrollManager });
    const form = await formCard();
    await fillBasics(user, form);
    await user.type(form.getByLabelText(t('contracts:fields.hourlyRate')), '14,50');
    await user.click(form.getByRole('button', { name: t('contracts:create') }));
    await waitFor(() => {
      expect(bodies).toEqual([
        {
          type: 'full_time',
          validFrom: '2027-03-01',
          weeklyMinutes: 2310,
          workingDaysPerWeek: 5,
          workingWeekdays: [1, 2, 3, 4, 5],
          payType: 'hourly',
          hourlyRateCents: 1450,
          monthlySalaryCents: null,
          extraHourlyRateCents: null,
          extraHoursEnabled: false,
          vacationDaysPerYear: 20,
        },
      ]);
    });
  });

  test('sends the chosen working weekdays and refuses a count that differs from the working days', async () => {
    const { user, bodies } = renderDetail({ permissions: payrollManager });
    const form = await formCard();
    await fillBasics(user, form);
    await user.type(form.getByLabelText(t('contracts:fields.hourlyRate')), '14,50');
    await user.selectOptions(form.getByLabelText(t('contracts:fields.workingDays')), '3');
    const day = (weekday: number) =>
      form.getByRole('checkbox', { name: t(`scheduling:weekdaysShort.${String(weekday)}`) });
    await user.click(day(3));
    await user.click(form.getByRole('button', { name: t('contracts:create') }));
    expect(await form.findByText(t('contracts:workingWeekdays.mismatch'))).toBeInTheDocument();
    expect(bodies).toEqual([]);

    await user.click(day(3));
    await user.click(day(1));
    await user.click(day(2));
    await user.click(day(3));
    await user.click(day(5));
    await user.click(day(6));
    await user.click(day(7));
    await user.click(form.getByRole('button', { name: t('contracts:create') }));
    await waitFor(() => {
      expect(bodies).toMatchObject([{ workingDaysPerWeek: 3, workingWeekdays: [5, 6, 7] }]);
    });
  });

  test('rejects a rate with three decimals without calling the API', async () => {
    const { user, bodies } = renderDetail({ permissions: payrollManager });
    const form = await formCard();
    await fillBasics(user, form);
    await user.type(form.getByLabelText(t('contracts:fields.hourlyRate')), '14,505');
    await user.click(form.getByRole('button', { name: t('contracts:create') }));
    expect(await form.findByText(t('app:contracts.errors.money'))).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  test('minijob warning is displayed after save', async () => {
    const { user } = renderDetail({
      permissions: payrollManager,
      post: (body) =>
        HttpResponse.json(
          contract({ ...(body as Partial<Contract>), warnings: ['MINIJOB_CAP_EXCEEDED'] }),
        ),
    });
    const form = await formCard();
    await fillBasics(user, form);
    await user.type(form.getByLabelText(t('contracts:fields.hourlyRate')), '14,50');
    await user.click(form.getByRole('button', { name: t('contracts:create') }));
    expect(await form.findByText(t('contracts:warnings.MINIJOB_CAP_EXCEEDED'))).toBeInTheDocument();
  });

  test('shows the legal minimum when the server refuses the vacation days', async () => {
    const { user } = renderDetail({
      permissions: payrollManager,
      post: () =>
        HttpResponse.json(
          { code: 'VACATION_BELOW_MINIMUM', message: 'x', details: { minimum: 22.5 } },
          { status: 422 },
        ),
    });
    const form = await formCard();
    await fillBasics(user, form);
    await user.type(form.getByLabelText(t('contracts:fields.hourlyRate')), '14,50');
    await user.clear(form.getByLabelText(t('contracts:fields.vacationDays')));
    await user.type(form.getByLabelText(t('contracts:fields.vacationDays')), '10');
    await user.click(form.getByRole('button', { name: t('contracts:create') }));
    const alert = await form.findByRole('alert');
    expect(alert).toHaveTextContent(t('errors:VACATION_BELOW_MINIMUM'));
    expect(alert).toHaveTextContent(t('contracts:vacationMinimum', { days: '22,5' }));
  });

  test('translates an overlapping contract', async () => {
    const { user } = renderDetail({
      permissions: payrollManager,
      post: () => HttpResponse.json({ code: 'CONTRACT_OVERLAP', message: 'x' }, { status: 409 }),
    });
    const form = await formCard();
    await fillBasics(user, form);
    await user.type(form.getByLabelText(t('contracts:fields.hourlyRate')), '14,50');
    await user.click(form.getByRole('button', { name: t('contracts:create') }));
    expect(await form.findByRole('alert')).toHaveTextContent(t('errors:CONTRACT_OVERLAP'));
  });

  test('is hidden without payroll edit, and history hides pay without payroll view', async () => {
    renderDetail({
      permissions: memberPermissions('manager', { workers: 'edit' }),
      contracts: [contract({ hourlyRateCents: null })],
    });
    expect(await screen.findByText(t('contracts:history'))).toBeInTheDocument();
    await screen.findByText(t('contracts:employmentTypes.part_time'));
    expect(
      screen.queryByText(t('contracts:create'), { selector: '[data-slot="card-title"]' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(t('contracts:fields.payType'))).not.toBeInTheDocument();
  });

  test('history lists validity ranges and pay', async () => {
    renderDetail({
      permissions: payrollManager,
      contracts: [
        contract({ id: testId(701), validFrom: '2026-06-01', validTo: null }),
        contract({
          id: testId(702),
          validFrom: '2026-01-01',
          validTo: '2026-05-31',
          hourlyRateCents: 1300,
        }),
      ],
    });
    expect(await screen.findByText(/14,50/)).toBeInTheDocument();
    expect(screen.getByText(/13,00/)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(t('app:contracts.history.open')))).toBeInTheDocument();
  });
});
