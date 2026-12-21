import {
  endpoints,
  type KioskDevice,
  type LiveBoard,
  type MonthStatus,
  type TimeCorrection,
  type TimeEntry,
  type TimeEntryList,
} from '@kvnann/gastroflow-contracts';
import { http, HttpResponse } from 'msw';
import { storeId, testId } from './fixtures';
import { endpointUrl } from './msw';

export const lena = testId(401);
export const paul = testId(402);

type LiveMember = LiveBoard['members'][number];

export function testLiveMember(spec: Partial<LiveMember> & { memberId: string }): LiveMember {
  return {
    firstName: 'Lena',
    lastName: 'Hoffmann',
    state: 'out',
    since: null,
    status: 'not_arrived',
    shifts: [{ shiftId: testId(1), startTime: '09:00', endTime: '17:00' }],
    ...spec,
  };
}

export function testLiveBoard(members: LiveMember[], date = '2026-12-15'): LiveBoard {
  return { date, members };
}

export function testEntry(spec: Partial<TimeEntry> = {}): TimeEntry {
  return {
    key: testId(800),
    memberId: lena,
    storeId,
    workDate: '2026-12-15',
    startAt: '2026-12-15T08:00:00.000Z',
    endAt: '2026-12-15T16:00:00.000Z',
    breaks: [],
    state: 'out',
    workedMinutes: 480,
    breakMinutes: 0,
    plannedMinutes: 480,
    plannedOverlapMinutes: 480,
    unplannedMinutes: 0,
    unplanned: { status: 'none', approvedMinutes: 0, rejectedMinutes: 0, pendingMinutes: 0 },
    shiftIds: [testId(1)],
    flags: [],
    corrected: false,
    locked: false,
    version: 3,
    member: { firstName: 'Lena', lastName: 'Hoffmann' },
    ...spec,
  };
}

export function testEntryList(spec: Partial<TimeEntryList> = {}): TimeEntryList {
  return { entries: [], noShows: [], rejected: [], ignoredEventCount: 0, ...spec };
}

export function testMonth(month: string, spec: Partial<MonthStatus> = {}): MonthStatus {
  return {
    month,
    status: 'open',
    lockDueAt: '2027-01-31T23:00:00.000Z',
    lockedAt: null,
    postLockCorrectionCount: 0,
    ...spec,
  };
}

/** Twelve months of a year, all open unless `locked` lists months to lock. */
export function testYear(year: number, locked: string[] = []): MonthStatus[] {
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${String(year)}-${String(index + 1).padStart(2, '0')}`;
    return locked.includes(month)
      ? testMonth(month, { status: 'locked', lockedAt: '2026-12-01T23:00:00.000Z' })
      : testMonth(month);
  });
}

export function testCorrection(spec: Partial<TimeCorrection> = {}): TimeCorrection {
  return {
    id: testId(900),
    storeId,
    memberId: lena,
    member: { firstName: 'Lena', lastName: 'Hoffmann' },
    workDate: '2026-12-15',
    entryKey: testId(800),
    kind: 'adjust',
    before: { startAt: '2026-12-15T08:00:00.000Z', endAt: '2026-12-15T15:00:00.000Z', breaks: [] },
    after: { startAt: '2026-12-15T08:00:00.000Z', endAt: '2026-12-15T16:00:00.000Z', breaks: [] },
    reason: 'Ausstempeln vergessen',
    postLock: false,
    createdAt: '2026-12-16T08:00:00.000Z',
    createdBy: { userId: testId(950), name: 'Jonas Weber' },
    ...spec,
  };
}

export function testDevice(spec: Partial<KioskDevice> = {}): KioskDevice {
  return {
    id: testId(600),
    storeId,
    name: 'Tresen',
    platform: 'ios',
    status: 'active',
    pairedAt: '2026-12-01T09:00:00.000Z',
    lastSeenAt: '2026-12-15T08:00:00.000Z',
    revokedAt: null,
    createdAt: '2026-12-01T08:55:00.000Z',
    createdBy: { memberId: testId(900), name: 'Mia Schneider' },
    ...spec,
  };
}

/** Quiet answers for the endpoints the section loads, so a page test only overrides what it checks. */
export function okTimeTrackingBasics(board: LiveBoard = testLiveBoard([])) {
  return [
    http.get(endpointUrl(endpoints.timeTracking.live), () => HttpResponse.json(board)),
    http.get(endpointUrl(endpoints.monthCloses.list), ({ request }) =>
      HttpResponse.json(testYear(Number(new URL(request.url).searchParams.get('year')))),
    ),
  ];
}
