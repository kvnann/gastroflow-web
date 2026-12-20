import { endpoints, type AvailabilityRequest } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { testMyRequest, testRequest } from '@/test/availability';
import { memberPermissions, okStoreGet, storeId, storePath, testStore } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function setup(options: { edit: boolean; requests?: AvailabilityRequest[] }) {
  const requests = options.requests ?? [testRequest()];
  const calls: { create: unknown[]; close: unknown[] } = { create: [], close: [] };
  server.use(
    okStoreGet([testStore({ id: storeId })]),
    http.get(endpointUrl(endpoints.availabilityRequests.list), () => HttpResponse.json(requests)),
    http.get(endpointUrl(endpoints.me.availabilityRequests), () =>
      HttpResponse.json(requests.map((request) => testMyRequest(request))),
    ),
    http.post(endpointUrl(endpoints.availabilityRequests.create), async ({ request }) => {
      const body = (await request.json()) as Partial<AvailabilityRequest>;
      calls.create.push(body);
      return HttpResponse.json(testRequest(body));
    }),
    http.post(endpointUrl(endpoints.availabilityRequests.close), async ({ request }) => {
      calls.close.push(await request.json());
      return HttpResponse.json(testRequest({ status: 'closed' }));
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath('availability'),
    session: 'authenticated',
    permissions: memberPermissions('manager', options.edit ? { availability: 'edit' } : {}),
  });
  return { calls, user: userEvent.setup() };
}

describe('availability requests', () => {
  test('lists status, deadline and the response count', async () => {
    setup({ edit: true });
    const row = (await screen.findByText('1/3')).closest('tr');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText(t('availability:status.open'))).toBeVisible();
    expect(within(row as HTMLElement).getByText(/10\.12\.2026, 18:00/)).toBeVisible();
  });

  test('a member without availability edit sees neither create nor close', async () => {
    setup({ edit: false });
    await screen.findByRole('link', { name: t('app:availability.list.fill') });
    expect(screen.queryByRole('button', { name: t('availability:requests.create') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('availability:requests.close') })).toBeNull();
    expect(screen.queryByText('1/3')).toBeNull();
  });

  test('the dialog refuses a Wednesday start', async () => {
    const { user, calls } = setup({ edit: true, requests: [] });
    await user.click(
      await screen.findByRole('button', { name: t('availability:requests.create') }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(t('app:availability.dialog.startWeek')),
      '2026-12-23',
    );
    await user.type(
      within(dialog).getByLabelText(t('app:availability.dialog.deadlineDate')),
      '2026-12-15',
    );
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      t('app:availability.errors.monday'),
    );
    expect(calls.create).toEqual([]);
  });

  test('creates a request for whole weeks with the deadline in the store zone', async () => {
    const { user, calls } = setup({ edit: true, requests: [] });
    await user.click(
      await screen.findByRole('button', { name: t('availability:requests.create') }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(t('app:availability.dialog.startWeek')),
      '2026-12-21',
    );
    await user.type(
      within(dialog).getByLabelText(t('app:availability.dialog.deadlineDate')),
      '2026-12-15',
    );
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(calls.create).toEqual([
        {
          from: '2026-12-21',
          to: '2027-01-03',
          deadline: '2026-12-15T17:00:00.000Z',
          note: null,
        },
      ]);
    });
  });

  test('closing asks for confirmation and sends the version', async () => {
    const { user, calls } = setup({ edit: true });
    await user.click(await screen.findByRole('button', { name: t('availability:requests.close') }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(
      within(dialog).getByRole('button', { name: t('availability:requests.close') }),
    );
    await waitFor(() => {
      expect(calls.close).toEqual([{ version: 1 }]);
    });
  });
});
