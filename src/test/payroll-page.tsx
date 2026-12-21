import type { HttpHandler } from 'msw';
import { AppRouter } from '@/router';
import {
  businessId,
  memberPermissions,
  okStoreGet,
  storeId,
  storePath,
  testMembership,
  testStore,
} from './fixtures';
import { server } from './msw';
import { renderWithProviders } from './render';

interface Options {
  route?: string;
  /** Owner by default; a manager gets `payroll` at `level`. */
  manager?: 'view' | 'edit';
  handlers?: HttpHandler[];
}

/** Renders a payroll page for an owner or a manager; the store is in Berlin. */
export function renderPayroll(options: Options = {}) {
  server.use(
    ...(options.handlers ?? []),
    okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
  );
  const manager = options.manager;
  return renderWithProviders(<AppRouter />, {
    route: options.route ?? storePath('payroll?month=2026-11'),
    session: 'authenticated',
    ...(manager
      ? {
          memberships: [
            testMembership({
              businessId,
              name: 'Schneider Gastro',
              stores: [{ id: storeId, name: 'Stammhaus', role: 'manager' }],
            }),
          ],
          permissions: memberPermissions('manager', { payroll: manager }),
        }
      : {}),
  });
}
