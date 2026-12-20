import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { testRequest } from '@/test/availability';
import { okStoreGet, storeId, storePath, testStore } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { okEmptyDashboard, okPlanView, testView } from '@/test/shifts';
import { t } from '@/test/translate';

function setup(createResponse: () => Response) {
  const bodies: unknown[] = [];
  server.use(
    okStoreGet([testStore({ id: storeId })]),
    okPlanView(testView()),
    ...okEmptyDashboard(),
    http.get(endpointUrl(endpoints.scheduleRuns.list), () => HttpResponse.json([])),
    http.get(endpointUrl(endpoints.availabilityRequests.list), () =>
      HttpResponse.json([testRequest({ status: 'closed' })]),
    ),
    http.post(endpointUrl(endpoints.scheduleRuns.create), async ({ request }) => {
      bodies.push(await request.json());
      return createResponse();
    }),
  );
  renderWithProviders(<AppRouter />, { route: storePath('shifts'), session: 'authenticated' });
  return { bodies, user: userEvent.setup() };
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: t('scheduler:generate.title') }));
  return within(await screen.findByRole('dialog'));
}

describe('generate dialog', () => {
  test('sends the chosen options', async () => {
    const { user, bodies } = setup(() =>
      HttpResponse.json({ code: 'SCHEDULER_UNAVAILABLE', message: 'x' }, { status: 503 }),
    );
    const dialog = await openDialog(user);
    await user.click(
      await dialog.findByRole('checkbox', { name: t('scheduler:generate.replaceDrafts') }),
    );
    await user.selectOptions(dialog.getByLabelText(t('app:scheduler.overtime')), '120');
    await user.click(dialog.getByRole('button', { name: t('scheduler:generate.submit') }));
    await waitFor(() => {
      expect(bodies).toEqual([
        {
          availabilityRequestId: testRequest().id,
          replaceDraftShifts: true,
          overtimeMinutesPerWeek: 120,
        },
      ]);
    });
  });

  test('PLAN_ALREADY_PUBLISHED is shown inside the dialog', async () => {
    const { user } = setup(() =>
      HttpResponse.json({ code: 'PLAN_ALREADY_PUBLISHED', message: 'x' }, { status: 409 }),
    );
    const dialog = await openDialog(user);
    await user.click(await dialog.findByRole('button', { name: t('scheduler:generate.submit') }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(t('errors:PLAN_ALREADY_PUBLISHED'));
  });
});
