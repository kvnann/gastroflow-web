import { endpoints } from '@kvnann/gastroflow-contracts';
import { surchargePresets } from '@kvnann/gastroflow-domain';
import { http, HttpResponse, type HttpHandler } from 'msw';
import { AppRouter } from '@/router';
import {
  businessId,
  memberPermissions,
  okStoreGet,
  storeId,
  storePath,
  testId,
  testMembership,
  testStore,
} from './fixtures';
import { endpointUrl, server } from './msw';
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
    // Defaults the run page reads along; tests override them through `handlers`.
    http.get(endpointUrl(endpoints.surchargeRules.get), () =>
      HttpResponse.json({
        storeId,
        version: 1,
        rules: surchargePresets('DE', '2026-12-01').map((rule, index) => ({
          ...rule,
          id: testId(5000 + index),
        })),
      }),
    ),
    http.get(endpointUrl(endpoints.payrollExports.list), () => HttpResponse.json([])),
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
