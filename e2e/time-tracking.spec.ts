import { expect, test, type Browser, type Page } from '@playwright/test';
import { resources } from '@kvnann/gastroflow-i18n';
import { WEB_URL } from './support/urls';

// Needs the seeded demo business of the time tracking seed (a forgotten clock-out for Lena, a
// pending unplanned stay for Paul, a paired tablet) and the full stack.
const de = resources.de;
const PASSWORD = 'gastroflow-dev-1';
const manager = 'jonas@example.com';
const owner = 'mia@example.com';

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

const dayOf = (offset: number): string => {
  const date = new Date(Date.now() + offset * 86_400_000);
  return date.toISOString().slice(0, 10);
};

test('a manager corrects and approves time, pairs a tablet, and the owner sees it in the activities', async ({
  browser,
}) => {
  const page = await login(browser, manager);
  const base = page.url().replace(/\/dashboard.*$/, '/time-tracking');

  // 1. Lena forgot to clock out: find the flag in the review queue and correct the end.
  await page.goto(`${base}/flags?from=${dayOf(-30)}&to=${dayOf(0)}`);
  const lena = page
    .getByRole('row')
    .filter({ hasText: 'Lena Fischer' })
    .filter({ hasText: de.timeTracking.flags.missing_clock_out })
    .first();
  await expect(lena).toBeVisible();
  await lena.getByRole('button', { name: de.timeTracking.correction.kind.adjust }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/Ende Uhrzeit/).fill('23:59');
  await dialog.getByLabel(de.timeTracking.correction.reason).fill('Ausstempeln vergessen');
  const response = page.waitForResponse(
    (candidate) =>
      candidate.url().includes('/time-corrections') && candidate.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: de.common.save }).click();
  const { correction } = (await (await response).json()) as { correction: { workDate: string } };
  await page.goto(`${base}/day?date=${correction.workDate}`);
  await expect(
    page
      .getByRole('row')
      .filter({ hasText: 'Lena Fischer' })
      .getByText(de.timeTracking.entry.corrected),
  ).toBeVisible();

  // 2. Paul's pending unplanned minutes are approved from his month.
  const months = [dayOf(0).slice(0, 7), dayOf(-31).slice(0, 7)];
  let approved = false;
  for (const month of months) {
    await page.goto(`${base}/workers?month=${month}`);
    const link = page.getByRole('link', { name: 'Paul Wagner' });
    if (!(await link.isVisible().catch(() => false))) continue;
    await link.click();
    const approve = page.getByRole('button', { name: de.timeTracking.unplanned.approve }).first();
    if (!(await approve.isVisible().catch(() => false))) continue;
    await approve.click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: de.timeTracking.unplanned.approve })
      .click();
    await expect(page.getByText(de.timeTracking.unplanned.approved).first()).toBeVisible();
    approved = true;
    break;
  }
  expect(approved).toBe(true);

  // 3. A pairing code shows six digits.
  await page.goto(`${base}/devices`);
  await page.getByRole('button', { name: de.timeTracking.devices.add }).click();
  await page.getByLabel(de.timeTracking.devices.name).fill('E2E-Tablet');
  await page.getByRole('button', { name: 'Code erzeugen' }).click();
  await expect(page.getByLabel(de.timeTracking.devices.pairingCode)).toHaveText(/^\d{3} \d{3}$/);

  // 4. The owner finds the correction and the decision in the activities.
  const ownerPage = await login(browser, owner);
  await ownerPage.getByRole('link', { name: de.nav.activities, exact: true }).click();
  await expect(
    ownerPage.getByRole('cell', { name: de.audit.actions.time_correction.created }).first(),
  ).toBeVisible();
  await expect(
    ownerPage.getByRole('cell', { name: de.audit.actions.unplanned_time.approved }).first(),
  ).toBeVisible();
});
