import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import {
  businessId,
  memberPermissions,
  otherBusinessId,
  otherStoreId,
  secondStoreId,
  storeId,
  storePath,
  testMembership,
  defaultMemberships,
} from '@/test/fixtures';
import { location, renderWithProviders, type RenderOptions } from '@/test/render';
import { t } from '@/test/translate';
import { AppRouter } from '@/router';

const twoBusinesses = [
  ...defaultMemberships,
  testMembership({
    businessId: otherBusinessId,
    name: 'Weber Gastronomie',
    stores: [{ id: otherStoreId, name: 'Hafenstube', role: 'manager' }],
  }),
];

async function renderSwitcher(
  route = storePath(),
  options: Pick<RenderOptions, 'memberships' | 'permissions'> = {},
) {
  const user = userEvent.setup();
  renderWithProviders(<AppRouter />, { route, session: 'authenticated', ...options });
  const trigger = await screen.findByRole('button', {
    name: new RegExp(t('stores:switcher.label')),
  });
  return { user, trigger };
}

describe('context switcher', () => {
  test('shows the business and the store of the current page', async () => {
    const { trigger } = await renderSwitcher();
    expect(trigger).toHaveTextContent('Schneider Gastro');
    expect(trigger).toHaveTextContent('Stammhaus');
  });

  test('lists the stores grouped by business', async () => {
    const { user, trigger } = await renderSwitcher(storePath(), { memberships: twoBusinesses });
    await user.click(trigger);
    const menu = await screen.findByRole('menu');
    const groups = within(menu).getAllByRole('group');
    expect(groups).toHaveLength(2);
    const [first, second] = groups.map((group) => within(group));
    if (!first || !second) throw new Error('Expected two groups');
    expect(first.getByText('Schneider Gastro')).toBeInTheDocument();
    expect(first.getAllByRole('menuitemradio').map((item) => item.textContent)).toEqual([
      'Stammhaus',
      'Altstadt',
    ]);
    expect(second.getByRole('menuitemradio', { name: 'Hafenstube' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitemradio', { name: 'Stammhaus' })).toBeChecked();
  });

  test('archived stores are not offered', async () => {
    const { user, trigger } = await renderSwitcher(storePath(), {
      memberships: [
        testMembership({
          businessId,
          name: 'Schneider Gastro',
          owner: true,
          stores: [
            { id: storeId, name: 'Stammhaus' },
            { id: secondStoreId, name: 'Altstadt', status: 'archived' },
          ],
        }),
      ],
    });
    await user.click(trigger);
    expect(screen.queryByRole('menuitemradio', { name: 'Altstadt' })).not.toBeInTheDocument();
  });

  test('switching store keeps the section when allowed', async () => {
    const { user, trigger } = await renderSwitcher(storePath('workers'));
    await user.click(trigger);
    await user.click(await screen.findByRole('menuitemradio', { name: 'Altstadt' }));
    await waitFor(() => {
      expect(location()).toBe(storePath('workers', secondStoreId));
    });
  });

  test('switching to a store where the section is hidden opens the dashboard', async () => {
    const { user, trigger } = await renderSwitcher(storePath('workers'), {
      permissions: (id) =>
        id === storeId
          ? memberPermissions('manager', { workers: 'view' })
          : memberPermissions('manager', {}),
    });
    await user.click(trigger);
    await user.click(await screen.findByRole('menuitemradio', { name: 'Altstadt' }));
    await waitFor(() => {
      expect(location()).toBe(storePath('dashboard', secondStoreId));
    });
  });

  test('switching business opens that business store dashboard', async () => {
    const { user, trigger } = await renderSwitcher(storePath('workers'), {
      memberships: twoBusinesses,
    });
    await user.click(trigger);
    await user.click(await screen.findByRole('menuitemradio', { name: 'Hafenstube' }));
    await waitFor(() => {
      expect(location()).toBe(`/b/${otherBusinessId}/s/${otherStoreId}/workers`);
    });
  });

  test('the chosen store is remembered as the last context', async () => {
    const { user, trigger } = await renderSwitcher();
    await user.click(trigger);
    await user.click(await screen.findByRole('menuitemradio', { name: 'Altstadt' }));
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('gf.lastContext') ?? 'null')).toEqual({
        businessId,
        storeId: secondStoreId,
      });
    });
  });
});

describe('landing', () => {
  test.each(['/', '/dashboard'])('%s opens the last valid context', async (route) => {
    localStorage.setItem('gf.lastContext', JSON.stringify({ businessId, storeId: secondStoreId }));
    renderWithProviders(<AppRouter />, { route, session: 'authenticated' });
    await screen.findByRole('button', { name: new RegExp(t('stores:switcher.label')) });
    expect(location()).toBe(storePath('dashboard', secondStoreId));
  });

  test('a stored context the user lost falls back to the first membership without an error page', async () => {
    localStorage.setItem(
      'gf.lastContext',
      JSON.stringify({ businessId: otherBusinessId, storeId: otherStoreId }),
    );
    renderWithProviders(<AppRouter />, { route: '/dashboard', session: 'authenticated' });
    await screen.findByRole('button', { name: new RegExp(t('stores:switcher.label')) });
    expect(location()).toBe(storePath());
    expect(screen.queryByText(t('common:notFound.title'))).not.toBeInTheDocument();
  });

  test('a link to a store the user cannot reach opens the first valid context', async () => {
    renderWithProviders(<AppRouter />, {
      route: `/b/${otherBusinessId}/s/${otherStoreId}/dashboard`,
      session: 'authenticated',
    });
    await screen.findByRole('button', { name: new RegExp(t('stores:switcher.label')) });
    expect(location()).toBe(storePath());
  });

  test('without memberships the user lands on onboarding', async () => {
    renderWithProviders(<AppRouter />, {
      route: '/dashboard',
      session: 'authenticated',
      memberships: [],
    });
    expect(
      await screen.findByRole('heading', { name: t('business:onboarding.title') }),
    ).toBeInTheDocument();
    expect(location()).toBe('/onboarding');
  });
});
