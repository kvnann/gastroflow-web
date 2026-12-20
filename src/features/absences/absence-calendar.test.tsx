import { endpoints, type Absence } from '@kvnann/gastroflow-contracts';
import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { testAbsence } from '@/test/absences';
import { memberPermissions, okStoreGet, storeId, storePath, testStore } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { testRoster, testView } from '@/test/shifts';
import { t } from '@/test/translate';

function setup(absences: Absence[], level: 'view' | 'edit' = 'view') {
  server.use(
    okStoreGet([testStore({ id: storeId })]),
    http.get(endpointUrl(endpoints.absences.list), () => HttpResponse.json(absences)),
    http.get(endpointUrl(endpoints.shifts.range), () =>
      HttpResponse.json(
        testView({ roster: [testRoster({ memberId: absences[0]?.memberId ?? '' })] }),
      ),
    ),
    http.get(endpointUrl(endpoints.publicHolidays.list), () =>
      HttpResponse.json([{ date: '2026-12-25', key: 'christmas_day', region: 'DE-BE' }]),
    ),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath('absences?month=2026-12'),
    session: 'authenticated',
    permissions: memberPermissions('manager', { absences: level }),
  });
}

describe('absence calendar', () => {
  test('shows an absence without a type as "Abwesend"', async () => {
    setup([testAbsence({ type: null, status: 'approved' })]);
    expect(
      (await screen.findAllByRole('button', { name: new RegExp(t('absences:type.hidden')) }))
        .length,
    ).toBe(3);
  });

  test('a viewer gets no approve buttons in the detail', async () => {
    setup([testAbsence()]);
    const [cell] = await screen.findAllByRole('button', {
      name: new RegExp(t('absences:type.vacation')),
    });
    cell?.click();
    expect(await screen.findByText(t('absences:status.requested'), { exact: false })).toBeVisible();
    expect(
      screen.queryByRole('button', { name: new RegExp(t('absences:queue.approve')) }),
    ).toBeNull();
  });

  test('names a public holiday in the day header', async () => {
    setup([testAbsence()]);
    await screen.findAllByRole('button', { name: new RegExp(t('absences:type.vacation')) });
    expect(await screen.findByTitle(t('holidays:christmas_day'))).toBeVisible();
  });
});
