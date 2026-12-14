import { execFileSync } from 'node:child_process';
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { resources } from '@kvnann/gastroflow-i18n';
import { API_URL, WEB_URL } from './support/urls';

// Needs the seeded demo business (`pnpm db:seed` in gastroflow-back) and the local stack.
const de = resources.de;
const PASSWORD = 'gastroflow-dev-1';
const STORE = 'Hauptbahnhof';
const TIME_ZONE = 'Europe/Berlin';
const COMPOSE_FILE = new URL('../../gastroflow-infra/compose.yaml', import.meta.url).pathname;

const jonas = 'jonas@example.com';
const lena = 'lena@example.com';
const mia = 'mia@example.com';

function dayOf(date: Date): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE }).format(date);
}

function addDays(date: string, days: number): string {
  const shifted = new Date(`${date}T12:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function mondayOf(date: string): string {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

const today = dayOf(new Date());
const thisMonday = mondayOf(today);
const nextMonday = addDays(thisMonday, 7);

/**
 * Drops the planning state a previous run left behind (later weeks, claims, notifications), so the
 * spec can be repeated against the same seeded database. Uses the stack's superuser, which
 * bypasses row-level security.
 */
function resetPlanning(): void {
  const sql = `
    begin;
    delete from shift_claims where shift_id in (
      select s.id from shifts s join shift_plans p on p.id = s.plan_id
      join stores st on st.id = p.store_id
      where st.name = '${STORE}' and p.week_start > '${thisMonday}');
    delete from shifts where plan_id in (
      select p.id from shift_plans p join stores st on st.id = p.store_id
      where st.name = '${STORE}' and p.week_start > '${thisMonday}');
    delete from shift_plans where id in (
      select p.id from shift_plans p join stores st on st.id = p.store_id
      where st.name = '${STORE}' and p.week_start > '${thisMonday}');
    delete from notifications where business_id in (select business_id from stores where name = '${STORE}');
    commit;`;
  execFileSync(
    'docker',
    [
      'compose',
      '-f',
      COMPOSE_FILE,
      'exec',
      '-T',
      'postgres',
      'psql',
      '-U',
      'postgres',
      '-d',
      'gastroflow',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    { input: sql, stdio: ['pipe', 'pipe', 'inherit'] },
  );
}

async function login(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext({ baseURL: WEB_URL, locale: 'de-DE' });
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByLabel(de.auth.login.email).fill(email);
  await page.getByLabel(de.auth.login.password).fill(PASSWORD);
  await page.getByRole('button', { name: de.auth.login.submit }).click();
  await expect(page).toHaveURL(/\/b\/[^/]+\/s\/[^/]+\//);
  return page;
}

function ids(page: Page): { businessId: string; storeId: string } {
  const match = /\/b\/([^/]+)\/s\/([^/]+)\//.exec(page.url());
  if (!match?.[1] || !match[2]) throw new Error(`No store in ${page.url()}`);
  return { businessId: match[1], storeId: match[2] };
}

async function openPlan(page: Page, search = ''): Promise<void> {
  const { businessId, storeId } = ids(page);
  await page.goto(`/b/${businessId}/s/${storeId}/shifts${search}`);
  await expect(page.getByRole('heading', { name: de.nav.shifts, exact: true })).toBeVisible();
}

function week(page: Page, monday: string): Locator {
  return page.locator(`section[data-week-start="${monday}"]`);
}

/** The cell of a roster row (by name) on a day of the week (0 = Monday). */
function cell(section: Locator, row: string, dayIndex: number): Locator {
  return section
    .getByRole('rowheader', { name: row })
    .locator(`xpath=following-sibling::div[${String(dayIndex + 1)}]`);
}

interface ShiftInput {
  date: string;
  member: string | null;
  start: string;
  end: string;
  breakMinutes: number;
}

async function fillEditor(page: Page, shift: ShiftInput): Promise<Locator> {
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: de.shifts.editor.createTitle })).toBeVisible();
  await dialog.getByLabel(de.shifts.editor.date).fill(shift.date);
  await dialog
    .getByLabel(de.shifts.editor.member)
    .selectOption(shift.member ? { label: shift.member } : { value: '' });
  await dialog.getByRole('textbox', { name: de.shifts.editor.start }).fill(shift.start);
  await dialog.getByRole('textbox', { name: de.shifts.editor.end }).fill(shift.end);
  await dialog.getByLabel(de.shifts.editor.break).fill(String(shift.breakMinutes));
  return dialog;
}

async function openCreateDialog(page: Page): Promise<void> {
  // The toolbar button comes first; every editable cell has an invisible add button of the same name.
  await page.getByRole('button', { name: de.shifts.grid.addShift, exact: true }).first().click();
}

async function createShift(page: Page, shift: ShiftInput): Promise<void> {
  await openCreateDialog(page);
  const dialog = await fillEditor(page, shift);
  await dialog.getByRole('button', { name: de.common.save }).click();
  await expect(dialog).toBeHidden();
}

type ViolationCode = keyof typeof de.shifts.violations;

/** The fixed start of a violation text, before its first placeholder. */
function violationStart(code: ViolationCode): string {
  return (de.shifts.violations[code].split('{{')[0] ?? '').trim();
}

async function expectRefused(page: Page, shift: ShiftInput, code: ViolationCode): Promise<void> {
  await openCreateDialog(page);
  const dialog = await fillEditor(page, shift);
  const refusal = page.waitForResponse(
    (response) => response.request().method() === 'POST' && response.status() === 422,
  );
  await dialog.getByRole('button', { name: de.common.save }).click();
  expect((await refusal).url()).toContain('/shifts');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('region', { name: de.shifts.editor.conflicts })).toContainText(
    violationStart(code),
  );
  await dialog.getByRole('button', { name: de.common.cancel }).click();
  await expect(dialog).toBeHidden();
}

async function dragTo(page: Page, from: Locator, to: Locator): Promise<void> {
  await from.scrollIntoViewIfNeeded();
  const start = await from.boundingBox();
  if (!start) throw new Error('The shift chip has no box');
  const startX = start.x + start.width / 2;
  const startY = start.y + start.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  // The pointer sensor only starts after a few pixels of movement.
  await page.mouse.move(startX + 12, startY + 4, { steps: 4 });
  const end = await to.boundingBox();
  if (!end) throw new Error('The target cell has no box');
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 20 });
  await page.mouse.up();
}

async function apiToken(browser: Browser, email: string): Promise<string> {
  const context = await browser.newContext();
  try {
    const response = await context.request.post(`${API_URL}/v1/auth/login`, {
      data: { email, password: PASSWORD },
    });
    expect(response.ok()).toBe(true);
    return ((await response.json()) as { accessToken: string }).accessToken;
  } finally {
    await context.close();
  }
}

function bell(page: Page): Locator {
  return page.getByRole('button', { name: /Benachrichtigung/ });
}

test.describe.serial('shift planning', () => {
  let manager: Page;
  let worker: Page;
  let openShiftId = '';
  const next = (page: Page): Locator => week(page, nextMonday);

  test.beforeAll(async ({ browser }) => {
    resetPlanning();
    manager = await login(browser, jonas);
    worker = await login(browser, lena);
  });

  test.afterAll(async () => {
    await manager.context().close();
    await worker.context().close();
  });

  test('the current week is published and the next three weeks are empty', async () => {
    await openPlan(manager);
    const sections = manager.locator('section[data-week-start]');
    await expect(sections).toHaveCount(4);
    await expect(week(manager, thisMonday).locator('[data-plan-status="published"]')).toBeVisible();
    await expect(week(manager, thisMonday).locator('[data-shift-id]').first()).toBeVisible();
    for (const offset of [7, 14, 21]) {
      const section = week(manager, addDays(thisMonday, offset));
      await expect(section.locator('[data-shift-id]')).toHaveCount(0);
      await expect(section.locator('[data-plan-status]')).toHaveCount(0);
    }
  });

  test('shifts are created and refused by the labor rules', async () => {
    const day = (index: number): string => addDays(nextMonday, index);
    await createShift(manager, {
      date: day(0),
      member: 'Lena Fischer',
      start: '09:00',
      end: '15:00',
      breakMinutes: 30,
    });
    await createShift(manager, {
      date: day(1),
      member: 'Tom Becker',
      start: '14:00',
      end: '18:00',
      breakMinutes: 0,
    });
    await createShift(manager, {
      date: day(0),
      member: 'Sara Yilmaz',
      start: '18:00',
      end: '02:00',
      breakMinutes: 30,
    });
    await expect(next(manager).locator('[data-shift-id]')).toHaveCount(3);

    await expectRefused(
      manager,
      { date: day(3), member: 'Lena Fischer', start: '08:00', end: '19:45', breakMinutes: 30 },
      'MAX_DAILY_MINUTES',
    );
    await expectRefused(
      manager,
      { date: day(2), member: 'Tom Becker', start: '14:00', end: '22:30', breakMinutes: 60 },
      'MINOR_NIGHT',
    );
    await expectRefused(
      manager,
      { date: day(1), member: 'Sara Yilmaz', start: '09:00', end: '13:00', breakMinutes: 0 },
      'REST_PERIOD',
    );
    await expect(next(manager).locator('[data-shift-id]')).toHaveCount(3);
  });

  test('a shift moves with a real pointer drag and the move is saved', async () => {
    const section = next(manager);
    const source = cell(section, 'Lena Fischer', 0);
    const target = cell(section, 'Lena Fischer', 2);
    await expect(source.locator('[data-shift-id]')).toHaveCount(1);
    const moved = manager.waitForResponse(
      (response) => response.request().method() === 'PATCH' && response.ok(),
    );
    await dragTo(manager, source.locator('[data-shift-id]'), target);
    await moved;
    await expect(target.locator('[data-shift-id]')).toHaveCount(1);
    await expect(source.locator('[data-shift-id]')).toHaveCount(0);

    await manager.reload();
    await expect(cell(next(manager), 'Lena Fischer', 2).locator('[data-shift-id]')).toHaveCount(1);
    await expect(cell(next(manager), 'Lena Fischer', 0).locator('[data-shift-id]')).toHaveCount(0);
  });

  test('an open shift is created and the plan is published', async () => {
    await createShift(manager, {
      date: addDays(nextMonday, 4),
      member: null,
      start: '11:00',
      end: '17:00',
      breakMinutes: 30,
    });
    await manager.getByRole('button', { name: de.shifts.publish.action }).click();
    const dialog = manager.getByRole('dialog', { name: de.shifts.publish.title });
    await expect(dialog).toContainText('4 Schichten, davon 1 offen');
    await dialog.getByRole('button', { name: de.shifts.publish.confirm }).click();
    await expect(dialog).toBeHidden();
    await expect(next(manager).locator('[data-plan-status="published"]')).toBeVisible();
    openShiftId =
      (await cell(next(manager), 'Offene Schichten', 4)
        .locator('[data-shift-id]')
        .getAttribute('data-shift-id')) ?? '';
    expect(openShiftId).not.toBe('');
  });

  test('the worker is notified live and sees the published plan', async () => {
    await expect(bell(worker)).toHaveAccessibleName(/ungelesene Benachrichtigung/);
    await bell(worker).click();
    await expect(
      worker.getByRole('link', { name: /Neuer Dienstplan in Hauptbahnhof/ }),
    ).toBeVisible();
    await worker.keyboard.press('Escape');

    await worker.getByRole('link', { name: de.nav.shifts, exact: true }).click();
    const section = next(worker);
    await expect(section).toBeVisible();
    await expect(section.locator('[data-shift-id]').first()).toBeVisible();
    await expect(section.locator('[data-plan-status="published"]')).toBeVisible();
    // Workers get no edit controls.
    await expect(worker.getByRole('button', { name: de.shifts.publish.action })).toHaveCount(0);
  });

  test('a claim shows up live, is approved and the worker is notified', async ({ browser }) => {
    await manager.getByRole('link', { name: de.shifts.claims.title }).click();
    await expect(manager.getByText(de.shifts.claims.empty)).toBeVisible();

    const { businessId, storeId } = ids(manager);
    const token = await apiToken(browser, lena);
    const context = await browser.newContext();
    try {
      const claim = await context.request.post(
        `${API_URL}/v1/businesses/${businessId}/stores/${storeId}/shifts/${openShiftId}/claims`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(claim.status()).toBe(201);
    } finally {
      await context.close();
    }

    const approve = manager.getByRole('button', {
      name: `${de.shifts.claims.approve}: Lena Fischer`,
    });
    await expect(approve).toBeVisible();
    await approve.click();
    await expect(approve).toBeHidden();

    await bell(worker).click();
    await expect(
      worker.getByRole('link', {
        name: new RegExp(de.notifications.types.shift_claim.approved.title),
      }),
    ).toBeVisible();
    await worker.keyboard.press('Escape');
  });

  test('a day that is over is locked', async () => {
    // The week before also shows on Mondays, when the current week has no past day yet.
    await openPlan(manager, `?from=${addDays(thisMonday, -7)}&to=${addDays(thisMonday, 20)}`);
    const locked = manager.locator('[role="gridcell"][data-locked]');
    await expect(locked.first()).toBeVisible();
    await expect(locked.first().getByRole('button', { name: de.shifts.grid.addShift })).toHaveCount(
      0,
    );
    await expect(
      manager.getByRole('img', { name: de.shifts.grid.dayLocked }).first(),
    ).toBeVisible();

    const chips = locked.locator('[data-shift-id]');
    for (const chip of await chips.all()) {
      await expect(chip).not.toHaveAttribute('aria-roledescription', 'draggable');
      await chip.click();
      await expect(manager.getByRole('dialog')).toHaveCount(0);
    }
  });

  test('a second manager saving an outdated shift sees the conflict', async ({ browser }) => {
    const owner = await login(browser, mia);
    try {
      const { businessId, storeId } = ids(manager);
      await owner.goto(`/b/${businessId}/s/${storeId}/shifts`);
      await openPlan(manager);

      const chip = (page: Page): Locator =>
        cell(next(page), 'Tom Becker', 1).locator('[data-shift-id]');
      await chip(manager).click();
      await chip(owner).click();
      const own = owner.getByRole('dialog');
      const other = manager.getByRole('dialog');
      await expect(own.getByRole('heading', { name: de.shifts.editor.editTitle })).toBeVisible();
      await expect(other.getByRole('heading', { name: de.shifts.editor.editTitle })).toBeVisible();

      // Keep the owner's page from refetching, so it still holds the version Jonas replaces.
      await owner.route(
        (url) => url.pathname.endsWith('/shifts'),
        (route) => (route.request().method() === 'GET' ? route.abort() : route.continue()),
      );
      await other.getByLabel(de.shifts.editor.note).fill('Jonas');
      await other.getByRole('button', { name: de.common.save }).click();
      await expect(other).toBeHidden();

      await own.getByLabel(de.shifts.editor.note).fill('Mia');
      await own.getByRole('button', { name: de.common.save }).click();
      await expect(own.getByText(de.shifts.editor.conflict)).toBeVisible();
    } finally {
      await owner.context().close();
    }
  });
});
