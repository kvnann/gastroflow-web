import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { resources } from '@kvnann/gastroflow-i18n';
import { latestMailLink } from './support/mailpit';
import { WEB_URL } from './support/urls';

const de = resources.de;
// The app namespace lives in this repository and is read as text because Node needs an import attribute for JSON.
const deApp = JSON.parse(
  readFileSync(new URL('../src/locales/de/app.json', import.meta.url), 'utf8'),
) as {
  workers: { invite: { role: string } };
  permissions: { title: string; cell: string; canGrantFor: string };
};
const STORE = 'Trattoria Mitte';
const PASSWORD = 'Correct-Horse-9!';
const run = `${String(Date.now())}-${randomBytes(3).toString('hex')}`;

const owner = { first: 'Mia', last: 'Schneider', email: `owner-${run}@example.com` };
const manager = { first: 'Jonas', last: 'Weber', email: `manager-${run}@example.com` };
const worker = { first: 'Lena', last: 'Fischer', email: `worker-${run}@example.com` };

type Person = typeof owner;

async function newPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ baseURL: WEB_URL, locale: 'de-DE' });
  return context.newPage();
}

async function fillRegistration(page: Page, person: Person): Promise<void> {
  await page.getByLabel(de.auth.register.firstName).fill(person.first);
  await page.getByLabel(de.auth.register.lastName).fill(person.last);
  await page.getByLabel(de.auth.register.email).fill(person.email);
  await page.getByLabel(de.auth.register.password).fill(PASSWORD);
  await page.getByRole('button', { name: de.auth.register.submit }).click();
}

async function openWorkers(page: Page): Promise<void> {
  await page.getByRole('link', { name: de.nav.workers, exact: true }).click();
  await expect(page.getByRole('heading', { name: de.workers.title })).toBeVisible();
}

async function invite(page: Page, person: Person, role: 'manager' | 'worker'): Promise<void> {
  await openWorkers(page);
  await page.getByRole('button', { name: de.workers.actions.invite }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(de.invitations.fields.email).fill(person.email);
  await dialog.getByLabel(de.invitations.fields.firstName).fill(person.first);
  await dialog.getByLabel(de.invitations.fields.lastName).fill(person.last);
  await dialog.getByLabel(deApp.workers.invite.role).selectOption(role);
  await dialog.getByRole('button', { name: de.invitations.actions.create }).click();
  await expect(dialog).toBeHidden();
}

/** Registers through the invitation mail and accepts the invitation as the new account. */
async function join(browser: Browser, person: Person): Promise<Page> {
  const page = await newPage(browser);
  await page.goto(await latestMailLink(person.email, '/invite'));
  await page.getByRole('link', { name: de.invitations.accept.register }).click();
  await fillRegistration(page, person);
  await page.getByRole('button', { name: de.invitations.accept.action }).click();
  await expect(page).toHaveURL(/\/b\/[^/]+\/s\/[^/]+\/dashboard$/);
  return page;
}

async function openMember(page: Page, person: Person): Promise<void> {
  await openWorkers(page);
  // Other browsers changed the team since this page last loaded it.
  await page.reload();
  await page.getByRole('link', { name: `${person.first} ${person.last}` }).click();
  await expect(page.getByText(deApp.permissions.title.replace('{{store}}', STORE))).toBeVisible();
}

function level(
  page: Page,
  section: keyof typeof de.permissions.sections,
  value: 'none' | 'view' | 'edit',
) {
  const name = deApp.permissions.cell
    .replace('{{section}}', de.permissions.sections[section].name)
    .replace('{{level}}', de.permissions.levels[value]);
  return page.getByRole('radio', { name, exact: true });
}

function canGrant(page: Page, section: keyof typeof de.permissions.sections) {
  const name = deApp.permissions.canGrantFor.replace(
    '{{section}}',
    de.permissions.sections[section].name,
  );
  return page.getByRole('switch', { name, exact: true });
}

async function savePermissions(page: Page): Promise<void> {
  await page.getByRole('button', { name: de.common.save, exact: true }).click();
  await expect(page.getByText(de.permissions.saved)).toBeVisible();
}

test('owner, manager and worker: invitations, delegated permissions, audit and review', async ({
  browser,
}) => {
  test.setTimeout(120_000);

  // 1. The owner registers, verifies the address and creates the business with its first store.
  const ownerPage = await newPage(browser);
  await ownerPage.goto('/register');
  await fillRegistration(ownerPage, owner);
  await expect(ownerPage).toHaveURL(/\/onboarding$/);
  await ownerPage.goto(await latestMailLink(owner.email, '/verify-email'));
  await expect(ownerPage.getByRole('heading', { name: de.auth.verify.success })).toBeVisible();
  await ownerPage.goto('/onboarding');
  await ownerPage.getByLabel(de.business.fields.displayName).fill('Trattoria Beispiel');
  await ownerPage.getByLabel(de.business.fields.legalName).fill('Trattoria Beispiel GmbH');
  await ownerPage.getByLabel(de.stores.fields.street).fill('Musterstraße 1');
  await ownerPage.getByLabel(de.stores.fields.postalCode).fill('10115');
  await ownerPage.getByLabel(de.stores.fields.city).fill('Berlin');
  await ownerPage.getByRole('button', { name: de.business.onboarding.next }).click();
  await ownerPage.getByLabel(de.stores.fields.name).fill(STORE);
  await ownerPage.getByLabel(de.stores.fields.region).selectOption('DE-BE');
  await ownerPage.getByRole('button', { name: de.business.create.submit }).click();
  await expect(ownerPage).toHaveURL(/\/b\/[^/]+\/s\/[^/]+\/dashboard$/);

  // 2. The owner invites a manager, who registers through the invitation and joins.
  await invite(ownerPage, manager, 'manager');
  const managerPage = await join(browser, manager);

  // 3. The owner lets the manager manage people and hand out shift access.
  await openMember(ownerPage, manager);
  await level(ownerPage, 'workers', 'edit').check();
  await canGrant(ownerPage, 'workers').check();
  await level(ownerPage, 'shifts', 'view').check();
  await canGrant(ownerPage, 'shifts').check();
  await savePermissions(ownerPage);

  // 4. The manager invites a worker, who joins; the manager can only hand out what they hold.
  await managerPage.reload();
  await invite(managerPage, worker, 'worker');
  const workerPage = await join(browser, worker);
  await openMember(managerPage, worker);
  await expect(level(managerPage, 'shifts', 'edit')).toBeDisabled();
  await expect(level(managerPage, 'payroll', 'view')).toBeDisabled();
  await expect(level(managerPage, 'payroll', 'edit')).toBeDisabled();
  await level(managerPage, 'shifts', 'view').check();
  await savePermissions(managerPage);

  // 5. The owner sees both events in the activities.
  await ownerPage.getByRole('link', { name: de.nav.activities, exact: true }).click();
  const actions = de.audit.actions;
  await expect(
    ownerPage.getByRole('cell', { name: actions.invitation.accepted }).first(),
  ).toBeVisible();
  await expect(
    ownerPage.getByRole('cell', { name: actions.permissions.changed }).first(),
  ).toBeVisible();

  // 6. Taking shift access away from the manager leaves the worker's grant for review.
  await openMember(ownerPage, manager);
  await level(ownerPage, 'shifts', 'none').check();
  await savePermissions(ownerPage);
  await ownerPage.getByRole('link', { name: de.nav.permissionReview, exact: true }).click();
  const row = ownerPage.getByRole('row').filter({ hasText: `${worker.first} ${worker.last}` });
  await expect(row).toBeVisible();
  await expect(row).toContainText(de.permissions.sections.shifts.name);
  await expect(row).toContainText(de.permissions.levels.view);

  await workerPage.close();
});
