import { endpoints, type MyAvailabilityRequest } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { okStoreGet, storeId, storePath, testId, testStore } from '@/test/fixtures';
import { testMyRequest, testResponse } from '@/test/availability';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function setup(request: MyAvailabilityRequest, put?: () => Response) {
  const bodies: unknown[] = [];
  server.use(
    okStoreGet([testStore({ id: storeId })]),
    http.get(endpointUrl(endpoints.me.availabilityRequests), () => HttpResponse.json([request])),
    http.put(endpointUrl(endpoints.me.submitAvailability), async ({ request: incoming }) => {
      bodies.push(await incoming.json());
      return put ? put() : HttpResponse.json(testResponse({ days: [] }));
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath(`availability/${request.id}/my-response`),
    session: 'authenticated',
  });
  return { bodies, user: userEvent.setup() };
}

const day = (label: RegExp) => screen.findByRole('group', { name: label });

describe('availability form', () => {
  test('a closed request is read-only', async () => {
    setup(testMyRequest({ status: 'closed' }));
    expect(await screen.findByText(t('availability:form.readOnly'))).toBeVisible();
    expect(screen.queryByRole('button', { name: t('availability:form.submit') })).toBeNull();
    const monday = await day(/21\.12\./);
    expect(
      within(monday).getByRole('button', { name: t('availability:form.kind.available') }),
    ).toBeDisabled();
  });

  test('sends every date of the period with the chosen kinds', async () => {
    const { user, bodies } = setup(testMyRequest());
    const monday = await day(/21\.12\./);
    await user.click(
      within(monday).getByRole('button', { name: t('availability:form.kind.available') }),
    );
    await user.click(screen.getByRole('button', { name: t('availability:form.submit') }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    const body = bodies[0] as { days: { kind: string; date: string }[]; note: null };
    expect(body.days).toHaveLength(14);
    expect(body.days[0]).toEqual({ kind: 'available', date: '2026-12-21', ranges: [] });
    expect(body.days[1]).toEqual({ kind: 'unavailable', date: '2026-12-22' });
  });

  test('refuses a fourth range', async () => {
    const { user } = setup(testMyRequest());
    const monday = await day(/21\.12\./);
    await user.click(
      within(monday).getByRole('button', { name: t('availability:form.kind.available') }),
    );
    for (let count = 0; count < 3; count += 1) {
      await user.click(
        within(monday).getByRole('button', { name: t('availability:form.addRange') }),
      );
    }
    expect(
      within(monday).queryByRole('button', { name: t('availability:form.addRange') }),
    ).toBeNull();
    expect(within(monday).getAllByLabelText(t('availability:form.from'))).toHaveLength(3);
  });

  test('a submission that loses against the deadline keeps the input and shows the message', async () => {
    const { user } = setup(testMyRequest(), () =>
      HttpResponse.json({ code: 'AVAILABILITY_REQUEST_CLOSED', message: 'x' }, { status: 409 }),
    );
    const monday = await day(/21\.12\./);
    await user.click(
      within(monday).getByRole('button', { name: t('availability:form.kind.vacation') }),
    );
    await user.click(screen.getByRole('button', { name: t('availability:form.submit') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('errors:AVAILABILITY_REQUEST_CLOSED'),
    );
    expect(
      within(await day(/21\.12\./)).getByRole('button', {
        name: t('availability:form.kind.vacation'),
      }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('shows the stored answer', async () => {
    setup(
      testMyRequest({
        myResponse: testResponse({
          requestId: testId(800),
          days: [{ kind: 'vacation', date: '2026-12-21' }],
        }),
      }),
    );
    const monday = await day(/21\.12\./);
    expect(
      within(monday).getByRole('button', { name: t('availability:form.kind.vacation') }),
    ).toHaveAttribute('aria-pressed', 'true');
  });
});
