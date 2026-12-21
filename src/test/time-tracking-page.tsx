import { endpoints, type TimeEntryList } from '@kvnann/gastroflow-contracts';
import type { HttpHandler } from 'msw';
import { http, HttpResponse } from 'msw';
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
import { endpointUrl, server } from './msw';
import { renderWithProviders } from './render';
import { testEntryList, testLiveBoard, testYear } from './time-tracking';

interface Options {
  route?: string;
  /** Owner by default; a manager gets `time_tracking` at `level`. */
  manager?: 'view' | 'edit';
  list?: TimeEntryList | (() => TimeEntryList);
  lockedMonths?: string[];
  handlers?: HttpHandler[];
}

/** Renders a time tracking page for an owner or a manager, with the section's reads answered. */
export function renderTimeTracking(options: Options = {}) {
  const list = options.list ?? testEntryList();
  server.use(
    ...(options.handlers ?? []),
    okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
    http.get(endpointUrl(endpoints.timeEntries.list), () =>
      HttpResponse.json(typeof list === 'function' ? list() : list),
    ),
    http.get(endpointUrl(endpoints.timeTracking.live), () => HttpResponse.json(testLiveBoard([]))),
    http.get(endpointUrl(endpoints.monthCloses.list), ({ request }) =>
      HttpResponse.json(
        testYear(Number(new URL(request.url).searchParams.get('year')), options.lockedMonths),
      ),
    ),
    http.get(endpointUrl(endpoints.timeCorrections.list), () => HttpResponse.json([])),
  );
  const manager = options.manager;
  return renderWithProviders(<AppRouter />, {
    route: options.route ?? storePath('time-tracking/day?date=2026-12-15'),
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
          permissions: memberPermissions('manager', { time_tracking: manager }),
        }
      : {}),
  });
}
