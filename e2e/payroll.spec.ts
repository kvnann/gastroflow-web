import { readFile } from 'node:fs/promises';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { resources } from '@kvnann/gastroflow-i18n';
import { WEB_URL } from './support/urls';

// Needs the seeded demo business of the payroll seed (plan 5.2: Jonas with `payroll: edit` in the
// main store, surcharge presets, confirmed payroll settings, personnel numbers 101 to 106) with
// time entries in the month before the current one, and the full stack including MinIO.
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

test('a manager calculates, finalizes and exports a payroll run; the owner exports DATEV and sees the summary', async ({
  browser,
}) => {
  const page = await login(browser, manager);
  const base = page.url().replace(/\/dashboard.*$/, '');

  // 1. Payroll opens on the month before the current one; calculate it.
  await page.getByRole('link', { name: de.nav.payroll, exact: true }).click();
  // A re-run finds the month already calculated or finalized: only do what is still open.
  const calculate = page.getByRole('button', { name: de.payroll.actions.calculate, exact: true });
  if (await calculate.isVisible().catch(() => false)) await calculate.click();

  // 2. Lena's row expands into her items.
  const lena = page.getByRole('row').filter({ hasText: 'Lena Fischer' }).first();
  await expect(lena).toBeVisible();
  await lena.getByRole('button', { name: /Details/ }).click();
  await expect(page.getByText(de.payroll.components.base).first()).toBeVisible();

  // 3. Finalize; the warnings box only exists when the run has warnings.
  const finalize = page.getByRole('button', { name: de.payroll.actions.finalize, exact: true });
  if (await finalize.isVisible().catch(() => false)) {
    await finalize.click();
    const dialog = page.getByRole('dialog');
    const checkbox = dialog.getByRole('checkbox');
    if (await checkbox.isVisible()) await checkbox.check();
    await dialog.getByRole('button', { name: 'Abschließen', exact: true }).click();
    await expect(dialog).toBeHidden();
  }
  await expect(page.getByText(de.payroll.status.finalized).first()).toBeVisible();

  // 4. The CSV download has the canonical name and header.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /CSV/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^lohnlauf-\d{4}-\d{2}-.+\.csv$/);
  const path = await file.path();
  const firstLine = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '').split(/\r?\n/)[0];
  expect(firstLine).toMatch(/^month;store;run_id/);

  // 5. The surcharge rules show the nine preset rows.
  await page.goto(`${base}/payroll/surcharges`);
  await expect(page.getByLabel(/^Prozent \d+$/)).toHaveCount(9);

  // 6. The owner sees the seeded settings, downloads the DATEV file and opens the summary.
  const ownerPage = await login(browser, owner);
  const ownerBase = ownerPage.url().replace(/\/dashboard.*$/, '');
  await ownerPage.getByRole('button', { name: /Benutzermenü/ }).click();
  await ownerPage.getByRole('menuitem', { name: 'Lohnabrechnung – Einstellungen' }).click();
  await expect(ownerPage.getByLabel('Beraternummer')).toHaveValue(/\d+/);
  await ownerPage.goto(`${ownerBase}/payroll`);
  await expect(ownerPage.getByText(de.payroll.datev.notice)).toBeVisible();
  const datev = ownerPage.waitForEvent('download');
  await ownerPage.getByRole('button', { name: /DATEV/ }).click();
  const datevFile = await datev;
  expect(await readFile(await datevFile.path(), 'latin1')).toMatch(/^\[Allgemein\]/);
  await ownerPage.goto(`${ownerBase}/payroll/summary`);
  await expect(ownerPage.getByRole('row').filter({ hasText: 'Paul Wagner' })).toBeVisible();

  // 7. Both actions are in the activities.
  await ownerPage.getByRole('link', { name: de.nav.activities, exact: true }).click();
  await expect(
    ownerPage.getByRole('cell', { name: de.audit.actions.payroll_run.finalized }).first(),
  ).toBeVisible();
  await expect(
    ownerPage.getByRole('cell', { name: de.audit.actions.payroll_export.downloaded }).first(),
  ).toBeVisible();
});
