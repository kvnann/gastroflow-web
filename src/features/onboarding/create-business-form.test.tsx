import {
  createBusinessRequestSchema,
  endpoints,
  type Membership,
} from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { testBusiness, testId, testMembership } from '@/test/fixtures';
import { endpointUrl, failEndpoint, okEndpoint, server } from '@/test/msw';
import { location, renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

const newBusinessId = testId(300);
const newStoreId = testId(301);

function renderOnboarding(session: 'authenticated' | { emailVerified: boolean } = 'authenticated') {
  const user = userEvent.setup();
  let created = false;
  const created_ = testMembership({
    businessId: newBusinessId,
    name: 'Schneider Gastro',
    owner: true,
    stores: [{ id: newStoreId, name: 'Stammhaus' }],
  });
  const bodies: unknown[] = [];
  renderWithProviders(<AppRouter />, { route: '/onboarding', session, memberships: [] });
  server.use(
    http.get(endpointUrl(endpoints.me.memberships), () =>
      HttpResponse.json<Membership[]>(created ? [created_] : []),
    ),
    http.post(endpointUrl(endpoints.businesses.create), async ({ request }) => {
      bodies.push(await request.json());
      created = true;
      return HttpResponse.json(testBusiness(newBusinessId), { status: 201 });
    }),
  );
  return { user, bodies };
}

async function fillBusiness(user: ReturnType<typeof userEvent.setup>, taxNumber?: string) {
  await user.type(
    await screen.findByLabelText(t('business:fields.displayName')),
    'Schneider Gastro',
  );
  await user.type(screen.getByLabelText(t('business:fields.legalName')), 'Schneider Gastro GmbH');
  await user.type(screen.getByLabelText(t('stores:fields.street')), 'Hauptstraße 1');
  await user.type(screen.getByLabelText(t('stores:fields.postalCode')), '10115');
  await user.type(screen.getByLabelText(t('stores:fields.city')), 'Berlin');
  if (taxNumber) await user.type(screen.getByLabelText(t('business:fields.taxNumber')), taxNumber);
}

describe('create business form', () => {
  test('an unverified user sees the notice with a resend button instead of the form', async () => {
    server.use(okEndpoint(endpoints.auth.resendVerification));
    const { user } = renderOnboarding({ emailVerified: false });
    expect(await screen.findByText(t('business:onboarding.verifyEmail'))).toBeInTheDocument();
    expect(screen.queryByLabelText(t('business:fields.displayName'))).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('auth:verify.resend') }));
    expect(await screen.findByText(t('auth:verify.resent'))).toBeInTheDocument();
  });

  test('step one validates before moving on', async () => {
    const { user } = renderOnboarding();
    await user.click(await screen.findByRole('button', { name: t('business:onboarding.next') }));
    expect(await screen.findAllByText(t('app:validation.required'))).not.toHaveLength(0);
    expect(screen.queryByLabelText(t('stores:fields.name'))).not.toBeInTheDocument();
  });

  test('sends a valid body with the store address prefilled and opens the new store', async () => {
    const { user, bodies } = renderOnboarding();
    await fillBusiness(user, '12/345/67890');
    await user.click(screen.getByRole('button', { name: t('business:onboarding.next') }));

    expect(await screen.findByLabelText(t('stores:fields.street'))).toHaveValue('Hauptstraße 1');
    expect(screen.getByLabelText(t('stores:fields.timezone'))).toHaveValue('Europe/Berlin');
    await user.type(screen.getByLabelText(t('stores:fields.name')), 'Stammhaus');
    await user.selectOptions(screen.getByLabelText(t('stores:fields.region')), 'DE-BE');
    await user.type(screen.getByLabelText(t('stores:fields.phone')), '+49 30 123456');
    await user.click(screen.getByRole('button', { name: t('business:create.submit') }));

    await waitFor(() => {
      expect(location()).toBe(`/b/${newBusinessId}/s/${newStoreId}/dashboard`);
    });
    expect(bodies).toHaveLength(1);
    const body = createBusinessRequestSchema.parse(bodies[0]);
    expect(body).toEqual({
      displayName: 'Schneider Gastro',
      legalName: 'Schneider Gastro GmbH',
      address: { street: 'Hauptstraße 1', postalCode: '10115', city: 'Berlin' },
      taxNumber: '12/345/67890',
      store: {
        name: 'Stammhaus',
        address: { street: 'Hauptstraße 1', postalCode: '10115', city: 'Berlin' },
        region: 'DE-BE',
        timezone: 'Europe/Berlin',
        phone: '+49 30 123456',
      },
    });
  });

  test('optional tax number and phone are left out when empty', async () => {
    const { user, bodies } = renderOnboarding();
    await fillBusiness(user);
    await user.click(screen.getByRole('button', { name: t('business:onboarding.next') }));
    await user.type(await screen.findByLabelText(t('stores:fields.name')), 'Stammhaus');
    await user.selectOptions(screen.getByLabelText(t('stores:fields.region')), 'DE-BY');
    await user.click(screen.getByRole('button', { name: t('business:create.submit') }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).not.toHaveProperty('taxNumber');
    expect(bodies[0]).not.toHaveProperty('store.phone');
  });

  test('an API error is shown translated and the form stays', async () => {
    const { user } = renderOnboarding();
    server.use(failEndpoint(endpoints.businesses.create, 403, 'EMAIL_NOT_VERIFIED'));
    await fillBusiness(user);
    await user.click(screen.getByRole('button', { name: t('business:onboarding.next') }));
    await user.type(await screen.findByLabelText(t('stores:fields.name')), 'Stammhaus');
    await user.selectOptions(screen.getByLabelText(t('stores:fields.region')), 'DE-BY');
    await user.click(screen.getByRole('button', { name: t('business:create.submit') }));
    expect(await screen.findByText(t('errors:EMAIL_NOT_VERIFIED'))).toBeInTheDocument();
    expect(location()).toBe('/onboarding');
  });

  test('step one rejects empty names even when the address is valid', async () => {
    const { user } = renderOnboarding();
    await user.type(await screen.findByLabelText(t('stores:fields.street')), 'Hauptstraße 1');
    await user.type(screen.getByLabelText(t('stores:fields.postalCode')), '10115');
    await user.type(screen.getByLabelText(t('stores:fields.city')), 'Berlin');
    await user.click(screen.getByRole('button', { name: t('business:onboarding.next') }));
    expect(await screen.findAllByText(t('app:validation.required'))).toHaveLength(2);
    expect(screen.queryByLabelText(t('stores:fields.name'))).not.toBeInTheDocument();
  });

  test('a failing memberships refetch never allows a second business', async () => {
    const { user, bodies } = renderOnboarding();
    await fillBusiness(user);
    await user.click(screen.getByRole('button', { name: t('business:onboarding.next') }));
    await user.type(await screen.findByLabelText(t('stores:fields.name')), 'Stammhaus');
    await user.selectOptions(screen.getByLabelText(t('stores:fields.region')), 'DE-BY');
    server.use(
      http.post(endpointUrl(endpoints.businesses.create), async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(testBusiness(newBusinessId), { status: 201 });
      }),
      failEndpoint(endpoints.me.memberships, 500, 'INTERNAL'),
    );
    await user.click(screen.getByRole('button', { name: t('business:create.submit') }));
    expect(await screen.findByText(t('errors:INTERNAL'))).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: t('business:create.submit') }),
    ).not.toBeInTheDocument();
    server.use(
      http.get(endpointUrl(endpoints.me.memberships), () =>
        HttpResponse.json([
          testMembership({
            businessId: newBusinessId,
            name: 'Schneider Gastro',
            owner: true,
            stores: [{ id: newStoreId, name: 'Stammhaus' }],
          }),
        ]),
      ),
    );
    await user.click(screen.getByRole('button', { name: t('common:retry') }));
    await waitFor(() => {
      expect(location()).toBe(`/b/${newBusinessId}/s/${newStoreId}/dashboard`);
    });
    expect(bodies).toHaveLength(1);
  });
});
