import type { PlanView, Shift } from '@kvnann/gastroflow-contracts';
import { addDays } from '@kvnann/gastroflow-domain';
import { tokens } from '@kvnann/gastroflow-ui-tokens';

interface DatedShift {
  date: string;
  startTime: string;
  endTime: string;
}

const DAYS = 7;

function minuteOfDay(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function lengthMinutes(shift: DatedShift): number {
  const start = minuteOfDay(shift.startTime);
  const end = minuteOfDay(shift.endTime);
  return end <= start ? end + 1440 - start : end - start;
}

/** The seven days from `weekStart`, each with its shifts by start time, longer ones first on ties. */
export function shiftsByDay<S extends DatedShift>(
  weekStart: string,
  shifts: readonly S[],
): { date: string; shifts: S[] }[] {
  return Array.from({ length: DAYS }, (_, i) => {
    const date = addDays(weekStart, i);
    return {
      date,
      shifts: shifts
        .filter((shift) => shift.date === date)
        .sort(
          (a, b) =>
            minuteOfDay(a.startTime) - minuteOfDay(b.startTime) ||
            lengthMinutes(b) - lengthMinutes(a),
        ),
    };
  });
}

/**
 * Index into a palette of `size` colours for a person, derived from their id so the same person
 * has the same colour on every day and every screen.
 */
export function personColorIndex(id: string, size: number): number {
  // FNV-1a: cheap, stable and spreads similar ids well.
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % size;
}

const palette: readonly string[] = Object.values(tokens.person);

/** The accent colour of a person's cards. */
export function personColor(id: string): string {
  return palette[personColorIndex(id, palette.length)] ?? tokens.person[1];
}

/** Whether the week starting at `weekStart` has a published plan. */
export function isWeekPublished(
  plans: readonly { weekStart: string; status: 'draft' | 'published' }[],
  weekStart: string,
): boolean {
  return plans.some((plan) => plan.weekStart === weekStart && plan.status === 'published');
}

/** What a day without shifts says: still to be planned, or a free day. */
export function emptyDayLabel(
  date: string,
  today: string,
  weekPublished: boolean,
): 'notPublished' | 'noWork' {
  return !weekPublished && date >= today ? 'notPublished' : 'noWork';
}

export type ShiftTone = 'own' | 'open' | 'other';

/** How a card is drawn: the signed-in member's own shift, an unassigned one, or someone else's. */
export function shiftTone(
  shift: { assigneeMemberId: string | null },
  memberId: string | null,
): ShiftTone {
  if (shift.assigneeMemberId === null) return 'open';
  return memberId !== null && shift.assigneeMemberId === memberId ? 'own' : 'other';
}

/** A card of the calendar: one shift, already resolved to the lines and the tone it is drawn with. */
export interface CalendarItem {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  description: string | null;
  published: boolean;
  tone: ShiftTone;
  /** Accent bar colour, the person's own. */
  color: string;
  /** First line: the person, "You", "Open shift" or the store. */
  title: string;
  /** The shift behind the card; editors see its violations, break and pending claims. */
  shift?: Shift;
}

/** The cards of a plan view, with the person's name, tone and colour resolved. */
export function calendarItems(
  view: PlanView,
  memberId: string | null,
  openLabel: string,
  youLabel: string,
): CalendarItem[] {
  const names = new Map(view.roster.map((entry) => [entry.memberId, entry.firstName]));
  return view.shifts.map((shift) => {
    const tone = shiftTone(shift, memberId);
    const title =
      tone === 'open'
        ? openLabel
        : tone === 'own'
          ? youLabel
          : (names.get(shift.assigneeMemberId ?? '') ?? '');
    return {
      id: shift.id,
      date: shift.date,
      startTime: shift.startTime,
      endTime: shift.endTime,
      description: shift.description,
      published: shift.published,
      tone,
      color: personColor(shift.assigneeMemberId ?? shift.id),
      title,
      shift,
    };
  });
}
