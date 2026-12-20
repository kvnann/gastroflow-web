import type { Absence } from '@kvnann/gastroflow-contracts';
import { storeId, testId } from './fixtures';

/** A requested vacation of Lena Hoffmann in the default store. */
export function testAbsence(spec: Partial<Absence> = {}): Absence {
  return {
    id: testId(850),
    memberId: testId(401),
    member: { firstName: 'Lena', lastName: 'Hoffmann' },
    storeId,
    type: 'vacation',
    status: 'requested',
    source: 'worker_request',
    from: '2026-12-21',
    to: '2026-12-23',
    paid: true,
    vacationDays: 3,
    note: null,
    decisionReason: null,
    decidedAt: null,
    decidedBy: null,
    createdAt: '2026-12-10T08:00:00.000Z',
    version: 1,
    ...spec,
  };
}
