import { endpoints } from '@kvnann/gastroflow-contracts';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { describe, expect, test } from 'vitest';
import { i18n } from '@/lib/i18n';
import { AppRouter } from '@/router';
import { useSession } from '@/features/session/use-session';
import {
  memberPermissions,
  secondStoreId,
  storePath,
  testMembership,
  businessId,
  storeId,
} from '@/test/fixtures';
import { endpointUrl, failEndpoint, okEndpoint, server, testMe } from '@/test/msw';
import { location, renderWithProviders, type RenderOptions } from '@/test/render';
import { t } from '@/test/translate';
import { setViewport } from '@/test/viewport';

// The visible user name is part of the accessible name (WCAG 2.5.3).
const userMenuName = () => new RegExp(t('nav:userMenu'));
const nav = () => screen.getByRole('navigation', { name: t('nav:main') });

async function renderShell(
  route = storePath(),
  alongside?: ReactNode,
  options: Pick<RenderOptions, 'memberships' | 'permissions'> = {},
) {
  const view = renderWithProviders(<AppRouter />, {
    route,
    session: 'authenticated',
    ...options,
    ...(alongside ? { alongside } : {}),
  });
  await screen.findByRole('button', { name: userMenuName() });
  // The links depend on the member's permissions, so a store page is ready once they are cached.
  const storePage = /^\/b\/([^/]+)\/s\/([^/]+)\//.exec(route);
  if (storePage) {
    await waitFor(() => {
      expect(
        view.queryClient.getQueryData([storePage[1], storePage[2], 'my-permissions']),
      ).toBeDefined();
    });
  }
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

  test('the owner finds the payroll settings in the user menu, a manager does not', async () => {
    const user = userEvent.setup();
    const { unmount } = await renderShell();
    await user.click(screen.getByRole('button', { name: userMenuName() }));
    expect(
      await screen.findByRole('menuitem', { name: t('app:payroll.settingsLink') }),
    ).toBeVisible();
    unmount();
    await renderShell(storePath(), undefined, {
      permissions: memberPermissions('manager', { payroll: 'edit' }),
    });
    await user.click(screen.getByRole('button', { name: userMenuName() }));
    await screen.findByRole('menuitem', { name: t('nav:account') });
    expect(screen.queryByRole('menuitem', { name: t('app:payroll.settingsLink') })).toBeNull();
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

const navLinks = () =>
  within(nav())
    .getAllByRole('link')
    .map((link) => link.textContent);

describe('access-aware navigation', () => {
  test('every member sees Shifts in the sidebar', async () => {
    await renderShell(storePath(), undefined, { permissions: memberPermissions('worker', {}) });
    expect(navLinks()).toContain(t('nav:shifts'));
  });

  test('worker without grants sees only dashboard and shifts', async () => {
    await renderShell(storePath(), undefined, { permissions: memberPermissions('worker', {}) });
    expect(navLinks()).toEqual([
      t('nav:dashboard'),
      t('nav:shifts'),
      t('nav:availability'),
      t('app:myShifts.nav'),
    ]);
  });

  test('manager with workers view sees Workers', async () => {
    await renderShell(storePath(), undefined, {
      permissions: memberPermissions('manager', { workers: 'view' }),
    });
    expect(navLinks()).toEqual([
      t('nav:dashboard'),
      t('nav:shifts'),
      t('nav:availability'),
      t('app:myShifts.nav'),
      t('nav:workers'),
    ]);
  });

  test('a grant of level none shows nothing', async () => {
    await renderShell(storePath(), undefined, {
      permissions: memberPermissions('manager', { workers: 'none', activities: 'view' }),
    });
    expect(navLinks()).toEqual([
      t('nav:dashboard'),
      t('nav:shifts'),
      t('nav:availability'),
      t('app:myShifts.nav'),
      t('nav:activities'),
    ]);
  });

  test('Absences needs a view grant, Availability does not', async () => {
    await renderShell(storePath(), undefined, {
      permissions: memberPermissions('manager', { absences: 'view' }),
    });
    expect(navLinks()).toContain(t('nav:availability'));
    expect(navLinks()).toContain(t('nav:absences'));
  });

  test('Time Tracking shows for time_tracking view and never for a worker', async () => {
    await renderShell(storePath(), undefined, {
      permissions: memberPermissions('manager', { time_tracking: 'view' }),
    });
    expect(navLinks()).toContain(t('nav:timeTracking'));
  });

  test('a worker has no Time Tracking item', async () => {
    await renderShell(storePath(), undefined, { permissions: memberPermissions('worker', {}) });
    expect(navLinks()).not.toContain(t('nav:timeTracking'));
  });

  test('Payroll shows for payroll view and never for a worker', async () => {
    await renderShell(storePath(), undefined, {
      permissions: memberPermissions('manager', { payroll: 'view' }),
    });
    expect(navLinks()).toContain(t('nav:payroll'));
  });

  test('a worker has no Payroll item', async () => {
    await renderShell(storePath(), undefined, { permissions: memberPermissions('worker', {}) });
    expect(navLinks()).not.toContain(t('nav:payroll'));
  });

  test('owner sees stores and permission review', async () => {
    await renderShell();
    expect(navLinks()).toEqual([
      t('nav:dashboard'),
      t('nav:shifts'),
      t('nav:availability'),
      t('nav:absences'),
      t('nav:timeTracking'),
      t('nav:payroll'),
      t('app:myShifts.nav'),
      t('nav:workers'),
      t('nav:storeSettings'),
      t('nav:activities'),
      t('nav:stores'),
      t('nav:permissionReview'),
    ]);
  });

  test('a manager never sees owner-only items', async () => {
    await renderShell(storePath(), undefined, {
      permissions: memberPermissions('manager', { workers: 'edit', store_settings: 'edit' }),
    });
    expect(navLinks()).not.toContain(t('nav:stores'));
    expect(navLinks()).not.toContain(t('nav:permissionReview'));
  });

  test('links point into the current store', async () => {
    const user = userEvent.setup();
    await renderShell();
    await user.click(within(nav()).getByRole('link', { name: t('nav:workers') }));
    await waitFor(() => {
      expect(location()).toBe(storePath('workers'));
    });
  });

  test('outside a store page the links use the last valid context', async () => {
    localStorage.setItem('gf.lastContext', JSON.stringify({ businessId, storeId: secondStoreId }));
    await renderShell('/account');
    expect(await within(nav()).findByRole('link', { name: t('nav:workers') })).toHaveAttribute(
      'href',
      storePath('workers', secondStoreId),
    );
  });

  test('a store the user cannot manage redirects a section page to the dashboard', async () => {
    await renderShell(storePath('workers'), undefined, {
      permissions: memberPermissions('worker', {}),
    });
    await waitFor(() => {
      expect(location()).toBe(storePath());
    });
  });

  test('a cold load never renders a section the member cannot open', async () => {
    let shown = false;
    const observer = new MutationObserver(() => {
      if (
        Array.from(document.querySelectorAll('h1')).some(
          (heading) => heading.textContent === t('nav:workers'),
        )
      ) {
        shown = true;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    try {
      renderWithProviders(<AppRouter />, {
        route: storePath('workers'),
        session: 'authenticated',
        permissions: memberPermissions('worker', {}),
      });
      await waitFor(() => {
        expect(location()).toBe(storePath());
      });
      await screen.findByRole('heading', { level: 1, name: /Mia/ });
      expect(shown).toBe(false);
    } finally {
      observer.disconnect();
    }
  });

  test('owner-only pages redirect managers to the dashboard', async () => {
    await renderShell(storePath('permissions-review'), undefined, {
      permissions: memberPermissions('manager', { workers: 'edit' }),
    });
    await waitFor(() => {
      expect(location()).toBe(storePath());
    });
  });

  test('the stores page is only open to owners of the business', async () => {
    await renderShell(`/b/${businessId}/stores`, undefined, {
      memberships: [
        testMembership({
          businessId,
          name: 'Schneider Gastro',
          stores: [{ id: storeId, name: 'Stammhaus', role: 'manager' }],
        }),
      ],
      permissions: memberPermissions('manager', { workers: 'edit' }),
    });
    await waitFor(() => {
      expect(location()).toBe(storePath());
    });
  });

  test('owners reach the stores page', async () => {
    await renderShell(`/b/${businessId}/stores`);
    expect(await screen.findByRole('heading', { name: t('stores:title') })).toBeInTheDocument();
    expect(location()).toBe(`/b/${businessId}/stores`);
  });
});

describe('drawer focus and keys', () => {
  test('Escape returns focus to the hamburger', async () => {
    setViewport(600);
    const user = userEvent.setup();
    await renderShell();
    const hamburger = screen.getByRole('button', { name: t('nav:openMenu') });
    await user.click(hamburger);
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(hamburger).toHaveFocus();
  });

  test('closing by navigation moves focus to the page heading', async () => {
    setViewport(600);
    const user = userEvent.setup();
    await renderShell('/account');
    await user.click(screen.getByRole('button', { name: t('nav:openMenu') }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('link', { name: t('nav:dashboard') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole('heading', { level: 1, name: t('home:greeting', { firstName: 'Mia' }) }),
    ).toHaveFocus();
  });

  test('growing to desktop closes the drawer so it does not return on shrink', async () => {
    setViewport(600);
    const user = userEvent.setup();
    await renderShell();
    await user.click(screen.getByRole('button', { name: t('nav:openMenu') }));
    await screen.findByRole('dialog');
    act(() => {
      setViewport(1200);
    });
    await screen.findByRole('navigation', { name: t('nav:main') });
    act(() => {
      setViewport(600);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test.each([['{Control>}{Shift>}b{/Shift}{/Control}'], ['{Control>}{Alt>}b{/Alt}{/Control}']])(
    'modified shortcut %s does not toggle',
    async (keys) => {
      const user = userEvent.setup();
      await renderShell();
      await user.keyboard(keys);
      expect(nav()).toHaveAttribute('data-collapsed', 'false');
    },
  );

  test('a textbox role is treated like an input', async () => {
    const user = userEvent.setup();
    await renderShell();
    const box = document.createElement('div');
    box.setAttribute('role', 'textbox');
    box.tabIndex = 0;
    document.body.append(box);
    box.focus();
    await user.keyboard('{Control>}b{/Control}');
    expect(nav()).toHaveAttribute('data-collapsed', 'false');
    box.remove();
  });
});

describe('profile updates racing the session', () => {
  function Probe() {
    const { signOut, refreshMe, applyMe } = useSession();
    return (
      <>
        <button type="button" onClick={() => void signOut()}>
          probe-sign-out
        </button>
        <button type="button" onClick={() => void refreshMe()}>
          probe-refresh
        </button>
        <button
          type="button"
          onClick={() => {
            applyMe({ ...testMe, firstName: 'Newer' });
          }}
        >
          probe-apply
        </button>
      </>
    );
  }

  test('signing out while the language PATCH is in flight keeps the language', async () => {
    const user = userEvent.setup();
    server.use(
      http.patch(endpointUrl(endpoints.me.update), async () => {
        await delay(100);
        return HttpResponse.json({ ...testMe, locale: 'en' });
      }),
      okEndpoint(endpoints.auth.logout),
    );
    await renderShell(storePath(), <Probe />);
    await user.click(screen.getByRole('button', { name: userMenuName() }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Englisch' }));
    await user.click(screen.getByRole('button', { name: 'probe-sign-out' }));
    await waitFor(() => {
      expect(location()).toBe('/login');
    });
    await delay(200);
    expect(i18n.language).toBe('de');
  });

  test('a profile request started earlier does not overwrite a newer applied profile', async () => {
    const user = userEvent.setup();
    await renderShell(storePath(), <Probe />);
    server.use(
      http.get(endpointUrl(endpoints.me.get), async () => {
        await delay(100);
        return HttpResponse.json({ ...testMe, firstName: 'Older' });
      }),
    );
    await user.click(screen.getByRole('button', { name: 'probe-refresh' }));
    await user.click(screen.getByRole('button', { name: 'probe-apply' }));
    await delay(250);
    expect(screen.getByRole('button', { name: userMenuName() })).toHaveTextContent('Newer');
  });
});

describe('user menu', () => {
  test('shows the name and links to account settings', async () => {
    const user = userEvent.setup();
    await renderShell();
    const trigger = screen.getByRole('button', { name: userMenuName() });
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
    await user.click(screen.getByRole('button', { name: userMenuName() }));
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
    await user.click(screen.getByRole('button', { name: userMenuName() }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'Englisch' }));
    expect(await screen.findByText(t('errors:INTERNAL'))).toBeInTheDocument();
    expect(nav()).toHaveAccessibleName(t('nav:main'));
  });

  test('logout signs out and lands on /login without a redirect', async () => {
    const user = userEvent.setup();
    server.use(okEndpoint(endpoints.auth.logout));
    await renderShell();
    await user.click(screen.getByRole('button', { name: userMenuName() }));
    await user.click(await screen.findByRole('menuitem', { name: t('nav:logout') }));
    await waitFor(() => {
      expect(location()).toBe('/login');
    });
  });
});
