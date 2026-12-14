import type { PlanView, Shift } from '@kvnann/gastroflow-contracts';
import { addDays, isoWeekStart } from '@kvnann/gastroflow-domain';

/** Cell key of the roster row (`memberId`, or `open` for unassigned shifts) and the day. */
export function cellKey(memberId: string | null, date: string): string {
  return `${memberId ?? 'open'}|${date}`;
}

export interface GroupedShifts {
  cells: Map<string, Shift[]>;
  /** Seven dates per ISO week, Monday first, covering the range of the view. */
  weeks: string[][];
}

/** The cells of the previous grouping; one per grid, so grids never share or retain each other's shifts. */
export interface GroupCache {
  previous: Map<string, Shift[]>;
}

export function createGroupCache(): GroupCache {
  return { previous: new Map() };
}

const sharedCache = createGroupCache();

function violationSignature(shift: Shift): string {
  return shift.violations
    .map((v) => [v.code, v.severity, v.limit, v.actual, v.conflictingShiftId].join(':'))
    .join(',');
}

function sameShift(a: Shift, b: Shift): boolean {
  return (
    a === b ||
    (a.id === b.id &&
      a.version === b.version &&
      a.published === b.published &&
      a.pendingClaimCount === b.pendingClaimCount &&
      a.startTime === b.startTime &&
      a.endTime === b.endTime &&
      a.plannedBreakMinutes === b.plannedBreakMinutes &&
      a.description === b.description &&
      violationSignature(a) === violationSignature(b))
  );
}

function sameCell(a: Shift[], b: Shift[]): boolean {
  return (
    a.length === b.length &&
    a.every((shift, i) => {
      const other = b[i];
      return other !== undefined && sameShift(shift, other);
    })
  );
}

function weeksOf(from: string, to: string): string[][] {
  const weeks: string[][] = [];
  for (let start = isoWeekStart(from); start <= to; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  }
  return weeks;
}

/**
 * Groups the shifts of a plan view into cells keyed by member and day. A cell whose shifts did
 * not change since the previous call keeps its array, so memoised cells skip re-rendering after
 * a refetch. Changes are detected by shift id and version plus the fields a refetch can alter
 * without a version bump (violations, pending claims).
 */
export function groupShifts(view: PlanView, cache: GroupCache = sharedCache): GroupedShifts {
  const cells = new Map<string, Shift[]>();
  for (const shift of view.shifts) {
    const key = cellKey(shift.assigneeMemberId, shift.date);
    const cell = cells.get(key);
    if (cell) cell.push(shift);
    else cells.set(key, [shift]);
  }
  for (const [key, cell] of cells) {
    cell.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const before = cache.previous.get(key);
    if (before && sameCell(before, cell)) cells.set(key, before);
  }
  cache.previous = cells;
  return { cells, weeks: weeksOf(view.from, view.to) };
}

/** A row of the grid: the open-shifts row (`memberId` null) or one person of the roster. */
export interface GridRow {
  memberId: string | null;
  name: string;
  active: boolean;
}

/**
 * Open-shifts row first, then the roster by name. Inactive members stay only while they still
 * hold a shift in the range.
 */
export function gridRows(view: PlanView, openLabel: string): GridRow[] {
  const holders = new Set(view.shifts.map((shift) => shift.assigneeMemberId));
  const people = view.roster
    .filter((entry) => entry.active || holders.has(entry.memberId))
    .map((entry) => ({
      memberId: entry.memberId,
      name: `${entry.firstName} ${entry.lastName}`,
      active: entry.active,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return [{ memberId: null, name: openLabel, active: true }, ...people];
}
