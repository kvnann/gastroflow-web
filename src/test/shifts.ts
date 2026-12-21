import {
  endpoints,
  type ExternalShift,
  type PlanView,
  type RosterEntry,
  type Shift,
  type ShiftClaim,
  type ShiftPlan,
} from '@kvnann/gastroflow-contracts';
import { shiftInterval } from '@kvnann/gastroflow-domain';
import { http, HttpResponse } from 'msw';
import { storeId, testId } from './fixtures';
import { endpointUrl } from './msw';

const timezone = 'Europe/Berlin';

/** A shift as the plan view returns it; start and end instants follow the times in Berlin. */
export function testShift(spec: Partial<Shift> & { id: string; date: string }): Shift {
  const base = {
    storeId,
    planId: testId(300),
    startTime: '09:00',
    endTime: '17:00',
    plannedBreakMinutes: 30,
    description: null,
    assigneeMemberId: null,
    version: 1,
    published: false,
    pendingClaimCount: 0,
    violations: [],
    ...spec,
  };
  const interval = shiftInterval(base, timezone);
  return {
    startsAt: interval?.start.toISOString() ?? `${base.date}T00:00:00.000Z`,
    endsAt: interval?.end.toISOString() ?? `${base.date}T00:00:00.000Z`,
    ...base,
  };
}

export function testRoster(spec: Partial<RosterEntry> & { memberId: string }): RosterEntry {
  return {
    firstName: 'Lena',
    lastName: 'Hoffmann',
    role: 'worker',
    active: true,
    birthDate: null,
    ...spec,
  };
}

export function testPlan(spec: Partial<ShiftPlan> & { weekStart: string }): ShiftPlan {
  return {
    id: testId(300),
    storeId,
    status: 'draft',
    version: 1,
    publishedAt: null,
    ...spec,
  };
}

/** A plan view; defaults to a four-week range starting on Monday 2026-12-14 with the editor flag set. */
export function testView(spec: Partial<PlanView> = {}): PlanView {
  return {
    from: '2026-12-14',
    to: '2027-01-10',
    timezone,
    today: '2026-12-14',
    restMinutes: 660,
    canEdit: true,
    plans: [],
    shifts: [],
    roster: [],
    externalShifts: [],
    activeRun: null,
    ...spec,
  };
}

export function testExternalShift(
  spec: Partial<ExternalShift> & { id: string; memberId: string; date: string },
): ExternalShift {
  const base = {
    storeId: testId(12),
    startTime: '18:00',
    endTime: '02:00',
    plannedBreakMinutes: 30,
    timezone,
    restMinutes: 660,
    ...spec,
  };
  const interval = shiftInterval(base, timezone);
  return {
    startsAt: interval?.start.toISOString() ?? '',
    endsAt: interval?.end.toISOString() ?? '',
    ...base,
  };
}

/** Answers the plan view endpoint; `view` may be a function so a test can change it between requests. */
export function okPlanView(view: PlanView | (() => PlanView)) {
  return http.get(endpointUrl(endpoints.shifts.range), () =>
    HttpResponse.json(typeof view === 'function' ? view() : view),
  );
}

/** A shift claim as the claims list returns it. */
export function testClaim(
  spec: Partial<ShiftClaim> & { id: string; shift: Shift; claimant?: ShiftClaim['claimant'] },
): ShiftClaim {
  return {
    shiftId: spec.shift.id,
    storeId,
    claimant: { memberId: testId(401), firstName: 'Lena', lastName: 'Hoffmann' },
    status: 'pending',
    reason: null,
    createdAt: '2026-12-13T08:30:00.000Z',
    decidedAt: null,
    decidedBy: null,
    ...spec,
  };
}

/** Answers the three dashboard reads with nothing to show. */
export function okEmptyDashboard() {
  return [
    okPlanView(testView()),
    http.get(endpointUrl(endpoints.openShifts.list), () =>
      HttpResponse.json({ claimMode: 'approval', items: [] }),
    ),
    http.get(endpointUrl(endpoints.shiftClaims.list), () => HttpResponse.json([])),
    // Owners also see the clocked-in card.
    http.get(endpointUrl(endpoints.timeTracking.live), () =>
      HttpResponse.json({ date: '2026-12-15', members: [] }),
    ),
  ];
}
