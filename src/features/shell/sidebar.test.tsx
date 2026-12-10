import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { endpointUrl, failEndpoint, okEndpoint, server, testMe } from '@/test/msw';
import { location, renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';
import { setViewport } from '@/test/viewport';

const nav = () => screen.getByRole('navigation', { name: t('nav:main') });

async function renderShell(route = '/dashboard') {
  const view = renderWithProviders(<AppRouter />, { route, session: 'authenticated' });
  await screen.findByRole('button', { name: t('nav:userMenu') });
  return view;
}

describe('sidebar', () => {
  test('collapse state survives a remount', async () => {
    const user = userEvent.setup();
    const { unmount } = await renderShell();
    expect(nav()).toHaveAttribute('data-collapsed', 'false');
    await user.click(screen.getByRole('button', { name: t('nav:collapse') }));
    unmount();
    await renderShell();
    expect(nav()).toHaveAttribute('data-collapsed', 'true');
    expect(screen.getByRole('button', { name: t('nav:expand') })).toBeInTheDocument();
  });

  test('collapsed links keep accessible names and a tooltip', async () => {
    localStorage.setItem('gf.sidebar.collapsed', 'true');
    const user = userEvent.setup();
    await renderShell();
    const link = within(nav()).getByRole('link', { name: t('nav:dashboard') });
    expect(link).toHaveAttribute('aria-label', t('nav:dashboard'));
    await user.hover(link);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(t('nav:dashboard'));
  });

  test('the active link is marked with aria-current', async () => {
    await renderShell();
    expect(within(nav()).getByRole('link', { name: t('nav:dashboard') })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('keyboard shortcut toggles', async () => {
    const user = userEvent.setup();
    await renderShell();
    await user.keyboard('{Control>}b{/Control}');
    expect(nav()).toHaveAttribute('data-collapsed', 'true');
    await user.keyboard('{Meta>}b{/Meta}');
    expect(nav()).toHaveAttribute('data-collapsed', 'false');
  });

  test('keyboard shortcut is ignored while typing in an input', async () => {
    const user = userEvent.setup();
    await renderShell('/account');
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    await user.keyboard('{Control>}b{/Control}');
    expect(nav()).toHaveAttribute('data-collapsed', 'false');
    input.remove();
  });

  test('small screens use a drawer instead of the sidebar', async () => {
    setViewport(600);
    await renderShell();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('nav:openMenu') })).toBeInTheDocument();
  });

  test('the drawer lists the nav, has a close label and closes on navigation', async () => {
    setViewport(600);
    const user = userEvent.setup();
    await renderShell();
    await user.click(screen.getByRole('button', { name: t('nav:openMenu') }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: t('common:close') })).toBeInTheDocument();
    expect(within(dialog).getByRole('navigation')).toHaveAttribute('data-collapsed', 'false');
    await user.click(within(dialog).getByRole('link', { name: t('nav:dashboard') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});

describe('user menu', () => {
  test('shows the name and links to account settings', async () => {
    const user = userEvent.setup();
    await renderShell();
    const trigger = screen.getByRole('button', { name: t('nav:userMenu') });
    expect(trigger).toHaveTextContent(testMe.firstName);
    await user.click(trigger);
    await user.click(await screen.findByRole('menuitem', { name: t('nav:account') }));
    await waitFor(() => {
      expect(location()).toBe('/account');
    });
    expect(await screen.findByRole('heading', { name: t('account:title') })).toBeInTheDocument();
  });

  test('switching the language patches the profile and turns the UI English', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.patch(endpointUrl(endpoints.me.update), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...testMe, locale: 'en' });
      }),
    );
    await renderShell();
    await user.click(screen.getByRole('button', { name: t('nav:userMenu') }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Englisch' }));
    await waitFor(() => {
      expect(nav()).toHaveAccessibleName('Main navigation');
    });
    expect(body).toEqual({ locale: 'en' });
  });

  test('a failed language switch keeps the language and shows an error toast', async () => {
    const user = userEvent.setup();
    server.use(failEndpoint(endpoints.me.update, 500, 'INTERNAL'));
    await renderShell();
    await user.click(screen.getByRole('button', { name: t('nav:userMenu') }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Englisch' }));
    expect(await screen.findByText(t('errors:INTERNAL'))).toBeInTheDocument();
    expect(nav()).toHaveAccessibleName(t('nav:main'));
  });

  test('logout signs out and lands on /login without a redirect', async () => {
    const user = userEvent.setup();
    server.use(okEndpoint(endpoints.auth.logout));
    await renderShell();
    await user.click(screen.getByRole('button', { name: t('nav:userMenu') }));
    await user.click(await screen.findByRole('menuitem', { name: t('nav:logout') }));
    await waitFor(() => {
      expect(location()).toBe('/login');
    });
  });
});
