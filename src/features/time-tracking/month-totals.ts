import type { TimeEntry } from '@kvnann/gastroflow-contracts';

export interface MonthTotals {
  workedMinutes: number;
  plannedOverlapMinutes: number;
  approvedMinutes: number;
  pendingMinutes: number;
  rejectedMinutes: number;
  /** Worked minutes per work date. */
  days: Map<string, number>;
}

export function monthTotals(entries: readonly TimeEntry[]): MonthTotals {
  const totals: MonthTotals = {
    workedMinutes: 0,
    plannedOverlapMinutes: 0,
    approvedMinutes: 0,
    pendingMinutes: 0,
    rejectedMinutes: 0,
    days: new Map(),
  };
  for (const entry of entries) {
    totals.workedMinutes += entry.workedMinutes;
    totals.plannedOverlapMinutes += entry.plannedOverlapMinutes;
    totals.approvedMinutes += entry.unplanned.approvedMinutes;
    totals.pendingMinutes += entry.unplanned.pendingMinutes;
    totals.rejectedMinutes += entry.unplanned.rejectedMinutes;
    totals.days.set(entry.workDate, (totals.days.get(entry.workDate) ?? 0) + entry.workedMinutes);
  }
  return totals;
}
