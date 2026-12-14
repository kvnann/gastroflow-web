import type { ExternalShift, PlanView, Shift } from '@kvnann/gastroflow-contracts';
import {
  checkShift,
  laborRulesFor,
  type LaborShift,
  type LaborViolation,
} from '@kvnann/gastroflow-domain';

type PreviewShift = Pick<Shift, 'id' | 'storeId' | 'startTime' | 'endTime' | 'plannedBreakMinutes'>;

/** A loaded shift in the form the labor rules take; `restMinutes` is the store's setting. */
export function toLaborShift(
  shift: PreviewShift & { date: string },
  timeZone: string,
  restMinutes: number,
): LaborShift {
  return {
    id: shift.id,
    storeId: shift.storeId,
    date: shift.date,
    startTime: shift.startTime,
    endTime: shift.endTime,
    plannedBreakMinutes: shift.plannedBreakMinutes,
    timeZone,
    restMinutes,
  };
}

function toExternalLaborShift(shift: ExternalShift): LaborShift {
  return toLaborShift(shift, shift.timezone, shift.restMinutes);
}

/**
 * Checks a shift against the loaded plan as if it sat on `date` with the given assignee, using the
 * same domain rules as the server. Shifts outside the loaded range are unknown here, so the result
 * can miss violations the server reports. Open shifts have no person and no violations.
 */
export function previewViolations(
  view: PlanView,
  moved: { shift: PreviewShift; date: string; assigneeMemberId: string | null },
  country: string,
): LaborViolation[] {
  if (moved.assigneeMemberId === null) return [];
  const memberId = moved.assigneeMemberId;
  let rules;
  try {
    rules = laborRulesFor(country, moved.date);
  } catch (error) {
    if (error instanceof RangeError) return [];
    throw error;
  }
  const others = [
    ...view.shifts
      .filter((shift) => shift.assigneeMemberId === memberId && shift.id !== moved.shift.id)
      .map((shift) => toLaborShift(shift, view.timezone, view.restMinutes)),
    ...view.externalShifts.filter((shift) => shift.memberId === memberId).map(toExternalLaborShift),
  ];
  const birthDate = view.roster.find((entry) => entry.memberId === memberId)?.birthDate ?? null;
  return (
    checkShift(
      toLaborShift({ ...moved.shift, date: moved.date }, view.timezone, view.restMinutes),
      { rules, birthDate, others },
    ) ?? []
  );
}
