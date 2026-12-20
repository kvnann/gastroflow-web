import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  memberPermissions,
  okStoreGet,
  ownerPermissions,
  storeId,
  storePath,
  testId,
  testMembership,
  businessId,
  testStore,
} from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { testRoster, testView } from '@/test/shifts';
import { t } from '@/test/translate';

async function open(owner: boolean) {
  server.use(
    okStoreGet([testStore({ id: storeId })]),
    http.get(endpointUrl(endpoints.absences.list), () => HttpResponse.json([])),
    http.get(endpointUrl(endpoints.shifts.range), () =>
      HttpResponse.json(
        testView({
          roster: [
            testRoster({ memberId: testId(900), firstName: 'Mia', lastName: 'Schneider' }),
            testRoster({ memberId: testId(401), firstName: 'Lena', lastName: 'Hoffmann' }),
          ],
        }),
      ),
    ),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath('absences'),
    session: 'authenticated',
    memberships: [
      testMembership({
        businessId,
        name: 'Schneider Gastro',
        owner,
        stores: [{ id: storeId, name: 'Stammhaus', role: owner ? 'owner' : 'manager' }],
      }),
    ],
    permissions: owner ? ownerPermissions : memberPermissions('manager', { absences: 'edit' }),
  });
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: t('absences:dialog.title') }));
  return within(await screen.findByRole('dialog'));
}

describe('record absence dialog', () => {
  test('a manager cannot pick themselves', async () => {
    const dialog = await open(false);
    expect(await dialog.findByRole('option', { name: 'Lena Hoffmann' })).toBeInTheDocument();
    expect(dialog.queryByRole('option', { name: 'Mia Schneider' })).toBeNull();
  });

  test('an owner can pick themselves', async () => {
    const dialog = await open(true);
    expect(await dialog.findByRole('option', { name: 'Mia Schneider' })).toBeInTheDocument();
  });
});
