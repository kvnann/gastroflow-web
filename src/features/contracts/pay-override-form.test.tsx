import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  memberPermissions,
  okStoreGet,
  storeId,
  storePath,
  testMember,
  testStore,
} from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

test('saves a store rate in cents', async () => {
  const bodies: unknown[] = [];
  const member = testMember();
  server.use(
    okStoreGet([testStore({ id: storeId, name: 'Stammhaus' })]),
    http.get(endpointUrl(endpoints.members.get), () => HttpResponse.json(member)),
    http.get(endpointUrl(endpoints.permissions.getForMember), () =>
      HttpResponse.json({ memberId: member.id, storeId, role: 'worker', grants: [] }),
    ),
    http.get(endpointUrl(endpoints.contracts.list), () => HttpResponse.json([])),
    http.get(endpointUrl(endpoints.payOverrides.get), () =>
      HttpResponse.json({ payOverride: null }),
    ),
    http.put(endpointUrl(endpoints.payOverrides.put), async ({ request }) => {
      const body = (await request.json()) as { validFrom: string; hourlyRateCents: number | null };
      bodies.push(body);
      return HttpResponse.json({ memberId: member.id, storeId, ...body });
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath(`workers/${member.id}`),
    session: 'authenticated',
    permissions: memberPermissions('manager', { workers: 'edit', payroll: 'edit' }),
  });
  const user = userEvent.setup();
  await screen.findByText(t('contracts:payOverride.none'));
  const rate = document.querySelector<HTMLInputElement>('input[id^="override-rate"]');
  const from = document.querySelector<HTMLInputElement>('input[id^="override-from"]');
  if (!rate || !from) throw new Error('pay override form missing');
  await user.type(rate, '15,25');
  await user.type(from, '2027-04-01');
  await user.click(screen.getByRole('button', { name: t('app:contracts.payOverride.save') }));
  await waitFor(() => {
    expect(bodies).toEqual([{ validFrom: '2027-04-01', hourlyRateCents: 1525 }]);
  });
});
