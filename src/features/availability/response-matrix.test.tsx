import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { testOverview, testRequest, testResponse } from '@/test/availability';
import {
  memberPermissions,
  okStoreGet,
  storeId,
  storePath,
  testId,
  testStore,
} from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

const request = testRequest();

function setup() {
  server.use(
    okStoreGet([testStore({ id: storeId })]),
    http.get(endpointUrl(endpoints.availabilityRequests.get), () =>
      HttpResponse.json(
        testOverview(request, [
          {
            memberId: testId(501),
            firstName: 'Lena',
            lastName: 'Hoffmann',
            role: 'worker',
            responded: true,
            response: testResponse({
              memberId: testId(501),
              days: [
                { kind: 'vacation', date: '2026-12-21' },
                { kind: 'unavailable', date: '2026-12-22' },
                {
                  kind: 'available',
                  date: '2026-12-23',
                  ranges: [{ startTime: '10:00', endTime: '14:00' }],
                },
              ],
            }),
          },
          {
            memberId: testId(502),
            firstName: 'Paul',
            lastName: 'Becker',
            role: 'worker',
            responded: false,
            response: null,
          },
        ]),
      ),
    ),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath(`availability/${request.id}`),
    session: 'authenticated',
    permissions: memberPermissions('manager', { availability: 'view' }),
  });
  return userEvent.setup();
}

describe('response matrix', () => {
  test('shows ranges, unavailable and vacation per day', async () => {
    setup();
    const row = (await screen.findByRole('rowheader', { name: /Lena Hoffmann/ })).closest('tr');
    expect(row).not.toBeNull();
    const view = within(row as HTMLElement);
    expect(view.getByLabelText(t('availability:form.kind.vacation'))).toHaveTextContent('U');
    expect(view.getByLabelText(t('availability:form.kind.unavailable'))).toHaveTextContent('–');
    expect(view.getByText('10:00–14:00')).toBeVisible();
    expect(
      screen.getByText(t('availability:overview.responded', { count: 1, total: 2 })),
    ).toBeVisible();
  });

  test('filters the members who have not responded', async () => {
    const user = setup();
    await screen.findByRole('rowheader', { name: /Lena Hoffmann/ });
    await user.click(
      screen.getByRole('checkbox', { name: t('availability:overview.nonResponders') }),
    );
    expect(screen.queryByRole('rowheader', { name: /Lena Hoffmann/ })).toBeNull();
    expect(screen.getByRole('rowheader', { name: /Paul Becker/ })).toBeVisible();
  });
});
