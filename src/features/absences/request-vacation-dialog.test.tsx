import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { testAbsence } from '@/test/absences';
import { businessId, okStoreGet, storeId, testStore } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

describe('request vacation dialog', () => {
  test("the server's count replaces the preview after saving", async () => {
    server.use(
      okStoreGet([testStore({ id: storeId })]),
      http.get(endpointUrl(endpoints.me.absences), () => HttpResponse.json([])),
      http.get(endpointUrl(endpoints.contracts.list), () => HttpResponse.json([])),
      http.get(endpointUrl(endpoints.publicHolidays.list), () => HttpResponse.json([])),
      http.get(endpointUrl(endpoints.me.vacationBalance), () =>
        HttpResponse.json({
          memberId: testAbsence().memberId,
          year: 2026,
          allowance: 24,
          carriedOver: 0,
          carryOverUsed: 0,
          carryOverExpired: 0,
          carryOverExpiresOn: null,
          adjustments: 0,
          taken: 0,
          planned: 0,
          requested: 0,
          remaining: 24,
        }),
      ),
      // The client previews 5 days (Monday to Friday); the server counts 4.5.
      http.post(endpointUrl(endpoints.me.requestAbsence), () =>
        HttpResponse.json(testAbsence({ vacationDays: 4.5, from: '2026-06-01', to: '2026-06-05' })),
      ),
    );
    renderWithProviders(<AppRouter />, {
      route: `/b/${businessId}/me/vacation`,
      session: 'authenticated',
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: t('absences:dialog.request') }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText(t('absences:dialog.from')), '2026-06-01');
    await user.type(dialog.getByLabelText(t('absences:dialog.to')), '2026-06-05');
    expect(
      await dialog.findByText(t('app:absences.previewDays', { days: '5 Tage' })),
    ).toBeVisible();
    await user.click(dialog.getByRole('button', { name: t('absences:dialog.request') }));
    expect(await screen.findByText(t('app:absences.counted', { days: '4,5 Tage' }))).toBeVisible();
  });
});
