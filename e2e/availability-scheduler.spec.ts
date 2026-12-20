import { expect, test, type Browser, type Page } from '@playwright/test';
import { resources } from '@kvnann/gastroflow-i18n';
import { WEB_URL } from './support/urls';

// Needs the seeded demo business with a closed availability request for the store and the full
// stack including the scheduler (`./scripts/smoke.sh --app` in gastroflow-infra).
const de = resources.de;
const PASSWORD = 'gastroflow-dev-1';
const manager = 'jonas@example.com';
const GENERATION_TIMEOUT_MS = 120_000;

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

test('a manager generates a draft plan, reads the summary and finds the drafts in the grid', async ({
  browser,
}) => {
  const page = await login(browser, manager);
  await page.goto(page.url().replace(/\/dashboard.*$/, '/shifts'));
  await expect(page.getByRole('heading', { name: de.nav.shifts, exact: true })).toBeVisible();

  await page.getByRole('button', { name: de.scheduler.generate.title }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel(de.scheduler.generate.availabilityRequest)).not.toBeEmpty();
  await dialog.getByRole('button', { name: de.scheduler.generate.submit }).click();

  const summary = page.getByRole('dialog', { name: de.scheduler.result.title });
  await expect(summary).toBeVisible({ timeout: GENERATION_TIMEOUT_MS });
  const coverage = await summary.getByText(/^Abdeckung: /).innerText();
  expect(Number.parseFloat(coverage.replace(/[^\d,]/g, '').replace(',', '.'))).toBeGreaterThan(0);
  await summary.getByRole('button', { name: de.common.close }).click();

  await expect(page.getByText(de.shifts.grid.draft).first()).toBeVisible();

  await page.getByRole('button', { name: de.shifts.publish.action }).click();
  const publish = page.getByRole('dialog', { name: de.shifts.publish.title });
  await expect(publish.getByRole('checkbox').first()).toBeVisible();
});
