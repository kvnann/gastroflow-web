import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { resources } from '@kvnann/gastroflow-i18n';
import { latestMailLink } from './support/mailpit';
import { WEB_URL } from './support/urls';

const de = resources.de;
const en = resources.en;

const PASSWORD = 'Correct-Horse-9!';
const NEW_PASSWORD = 'Another-Battery-7?';

// The API allows 10 registrations per IP and hour, so a run registers exactly one account:
// through the UI here, then both tests sign in with it.
let email = '';

test.beforeAll(async ({ browser }) => {
  email = uniqueEmail();
  const page = await browser.newPage({ baseURL: WEB_URL, locale: 'de-DE' });
  try {
    await page.goto('/register');
    await page.getByLabel(de.auth.register.firstName).fill('Mia');
    await page.getByLabel(de.auth.register.lastName).fill('Schneider');
    await page.getByLabel(de.auth.register.email).fill(email);
    await page.getByLabel(de.auth.register.password).fill(PASSWORD);
    await page.getByRole('button', { name: de.auth.register.submit }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(
      page.getByRole('heading', { name: de.home.greeting.replace('{{firstName}}', 'Mia') }),
    ).toBeVisible();
  } finally {
    await page.close();
  }
});

function uniqueEmail(): string {
  return `e2e-${String(Date.now())}-${randomBytes(3).toString('hex')}@example.com`;
}

async function login(page: Page, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(de.auth.login.email).fill(email);
  await page.getByLabel(de.auth.login.password).fill(password);
  await page.getByRole('button', { name: de.auth.login.submit }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test('log in, verify, use the shell, switch language and log out', async ({ page }) => {
  await login(page, PASSWORD);

  const verifyLink = await latestMailLink(email, '/verify-email');
  await page.goto(verifyLink);
  await expect(page.getByRole('heading', { name: de.auth.verify.success })).toBeVisible();
  await page.getByRole('link', { name: de.auth.verify.continue }).click();
  await expect(
    page.getByRole('heading', { name: de.home.greeting.replace('{{firstName}}', 'Mia') }),
  ).toBeVisible();

  await page.getByRole('button', { name: de.nav.collapse }).click();
  await expect(page.getByRole('button', { name: de.nav.expand })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: de.nav.expand })).toBeVisible();

  await page.getByRole('button', { name: de.nav.userMenu }).click();
  await page.getByRole('menuitemradio', { name: de.common.languages.en }).click();
  await expect(
    page.getByRole('heading', { name: en.home.greeting.replace('{{firstName}}', 'Mia') }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: en.home.greeting.replace('{{firstName}}', 'Mia') }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: en.nav.expand })).toBeVisible();

  await page.getByRole('button', { name: en.nav.userMenu }).click();
  await page.getByRole('menuitem', { name: en.nav.logout }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('reset a forgotten password and log in with the new one', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.getByLabel(de.auth.forgot.email).fill(email);
  await page.getByRole('button', { name: de.auth.forgot.submit }).click();
  await expect(page.getByText(de.auth.forgot.sent)).toBeVisible();

  await page.goto(await latestMailLink(email, '/reset-password'));
  await page.getByLabel(de.auth.reset.password, { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel(de.auth.reset.confirmPassword).fill(NEW_PASSWORD);
  await page.getByRole('button', { name: de.auth.reset.submit }).click();
  await expect(page.getByText(de.auth.reset.success)).toBeVisible();

  await login(page, NEW_PASSWORD);
  // The account language depends on whether the other test already switched it.
  await expect(page.getByRole('heading', { name: /^(Hallo|Hello), Mia$/ })).toBeVisible();
});
