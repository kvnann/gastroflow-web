import {
  createTimeCorrectionRequestSchema,
  type CreateTimeCorrectionRequest,
  type TimeEntry,
} from '@kvnann/gastroflow-contracts';
import { localDateTime, toInstant } from '@kvnann/gastroflow-domain';

export type CorrectionKind = 'adjust' | 'add' | 'void';

export interface BreakState {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
}

export interface CorrectionFormState {
  kind: CorrectionKind;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  breaks: BreakState[];
  reason: string;
}

/** Why a field is refused; `field` is `start`, `end`, `reason`, `breaks.<n>` or `form`. */
export interface FormIssue {
  field: string;
  code:
    | 'timeInvalid'
    | 'endBeforeStart'
    | 'tooLong'
    | 'breakInvalid'
    | 'breakOutside'
    | 'breakOverlap'
    | 'reasonShort'
    | 'reasonLong'
    | 'invalid';
}

export type RequestResult =
  { ok: true; request: CreateTimeCorrectionRequest } | { ok: false; issues: FormIssue[] };

export const maxBreaks = 10;
const dayMs = 86_400_000;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

function split(instant: string, timeZone: string): { date: string; time: string } {
  return localDateTime(new Date(instant), timeZone);
}

/** The form for correcting an existing entry; an open entry has an empty end the manager fills in. */
export function fromEntry(
  entry: TimeEntry,
  timeZone: string,
  kind: CorrectionKind = 'adjust',
): CorrectionFormState {
  const start = split(entry.startAt, timeZone);
  const end = entry.endAt ? split(entry.endAt, timeZone) : { date: start.date, time: '' };
  return {
    kind,
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
    breaks: entry.breaks.map((pause) => {
      const from = split(pause.startAt, timeZone);
      const to = pause.endAt ? split(pause.endAt, timeZone) : { date: from.date, time: '' };
      return { startDate: from.date, startTime: from.time, endDate: to.date, endTime: to.time };
    }),
    reason: '',
  };
}

/** An empty form for a session without events; the end date follows the start date. */
export function empty(date: string): CorrectionFormState {
  return {
    kind: 'add',
    startDate: date,
    startTime: '',
    endDate: date,
    endTime: '',
    breaks: [],
    reason: '',
  };
}

function instantOf(date: string, time: string, timeZone: string): number | null {
  if (!datePattern.test(date) || !timePattern.test(time)) return null;
  return toInstant(date, time, timeZone).getTime();
}

export interface RequestTarget {
  timeZone: string;
  entryKey?: string | undefined;
  version?: number | undefined;
  memberId?: string | undefined;
}

/** Turns the form into the API request, or lists what is wrong before anything is sent. */
export function toRequest(state: CorrectionFormState, target: RequestTarget): RequestResult {
  const issues: FormIssue[] = [];
  const reason = state.reason.trim();
  if (reason.length < 3) issues.push({ field: 'reason', code: 'reasonShort' });
  if (reason.length > 500) issues.push({ field: 'reason', code: 'reasonLong' });
  if (state.kind === 'void') {
    if (issues.length > 0) return { ok: false, issues };
    return validated({
      kind: 'void',
      entryKey: target.entryKey ?? '',
      version: target.version ?? 0,
      reason,
    });
  }

  const start = instantOf(state.startDate, state.startTime, target.timeZone);
  const end = instantOf(state.endDate, state.endTime, target.timeZone);
  if (start === null) issues.push({ field: 'start', code: 'timeInvalid' });
  if (end === null) issues.push({ field: 'end', code: 'timeInvalid' });
  if (start !== null && end !== null) {
    if (end <= start) issues.push({ field: 'end', code: 'endBeforeStart' });
    else if (end - start > dayMs) issues.push({ field: 'end', code: 'tooLong' });
  }

  const pauses: { startAt: string; endAt: string; from: number; to: number; index: number }[] = [];
  state.breaks.forEach((pause, index) => {
    const from = instantOf(pause.startDate, pause.startTime, target.timeZone);
    const to = instantOf(pause.endDate, pause.endTime, target.timeZone);
    const field = `breaks.${String(index)}`;
    if (from === null || to === null || to <= from) {
      issues.push({ field, code: 'breakInvalid' });
    } else if (start !== null && end !== null && (from < start || to > end)) {
      issues.push({ field, code: 'breakOutside' });
    } else {
      pauses.push({
        startAt: new Date(from).toISOString(),
        endAt: new Date(to).toISOString(),
        from,
        to,
        index,
      });
    }
  });
  const ordered = [...pauses].sort((a, b) => a.from - b.from);
  ordered.forEach((pause, position) => {
    const before = ordered[position - 1];
    if (before && pause.from < before.to)
      issues.push({ field: `breaks.${String(pause.index)}`, code: 'breakOverlap' });
  });
  if (issues.length > 0 || start === null || end === null) return { ok: false, issues };

  const times = {
    startAt: new Date(start).toISOString(),
    endAt: new Date(end).toISOString(),
    breaks: pauses.map(({ startAt, endAt }) => ({ startAt, endAt })),
  };
  return validated(
    state.kind === 'add'
      ? { kind: 'add', memberId: target.memberId ?? '', ...times, reason }
      : {
          kind: 'adjust',
          entryKey: target.entryKey ?? '',
          version: target.version ?? 0,
          ...times,
          reason,
        },
  );
}

/** The contract schema is the last word; its issues surface as a general error. */
function validated(request: CreateTimeCorrectionRequest): RequestResult {
  const parsed = createTimeCorrectionRequestSchema.safeParse(request);
  return parsed.success
    ? { ok: true, request }
    : { ok: false, issues: [{ field: 'form', code: 'invalid' }] };
}
