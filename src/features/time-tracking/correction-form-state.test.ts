import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { testEntry } from '@/test/time-tracking';
import { empty, fromEntry, toRequest, type CorrectionFormState } from './correction-form-state';

const timeZone = 'Europe/Berlin';
const target = { timeZone, entryKey: testId(800), version: 3, memberId: testId(401) };
const reason = 'Ausstempeln vergessen';

function adjust(spec: Partial<CorrectionFormState>): CorrectionFormState {
  return { ...fromEntry(testEntry(), timeZone), reason, ...spec };
}

describe('correction form state', () => {
  test('a night entry: 20:00 to 01:30 on the next day is sent in UTC', () => {
    const state = adjust({
      startDate: '2027-01-31',
      startTime: '20:00',
      endDate: '2027-02-01',
      endTime: '01:30',
    });
    const result = toRequest(state, target);
    expect(result).toMatchObject({
      ok: true,
      request: {
        kind: 'adjust',
        entryKey: target.entryKey,
        version: 3,
        startAt: '2027-01-31T19:00:00.000Z',
        endAt: '2027-02-01T00:30:00.000Z',
      },
    });
  });

  test('an end before the start is refused before sending', () => {
    const result = toRequest(adjust({ endDate: '2026-12-15', endTime: '07:00' }), target);
    expect(result).toEqual({ ok: false, issues: [{ field: 'end', code: 'endBeforeStart' }] });
  });

  test('a pause outside the session is reported on the pause row', () => {
    const state = adjust({
      breaks: [
        { startDate: '2026-12-15', startTime: '12:00', endDate: '2026-12-15', endTime: '12:30' },
        { startDate: '2026-12-15', startTime: '18:00', endDate: '2026-12-15', endTime: '18:15' },
      ],
    });
    const result = toRequest(state, target);
    expect(result).toEqual({ ok: false, issues: [{ field: 'breaks.1', code: 'breakOutside' }] });
  });

  test('overlapping pauses are reported on the later pause', () => {
    const state = adjust({
      breaks: [
        { startDate: '2026-12-15', startTime: '12:00', endDate: '2026-12-15', endTime: '12:30' },
        { startDate: '2026-12-15', startTime: '12:15', endDate: '2026-12-15', endTime: '12:45' },
      ],
    });
    expect(toRequest(state, target)).toEqual({
      ok: false,
      issues: [{ field: 'breaks.1', code: 'breakOverlap' }],
    });
  });

  test('a void sends only the entry key, the version and the reason', () => {
    expect(toRequest({ ...adjust({}), kind: 'void' }, target)).toEqual({
      ok: true,
      request: { kind: 'void', entryKey: target.entryKey, version: 3, reason },
    });
  });

  test('the reason needs three characters, trimmed', () => {
    expect(toRequest(adjust({ reason: ' ab ' }), target)).toEqual({
      ok: false,
      issues: [{ field: 'reason', code: 'reasonShort' }],
    });
  });

  test('add sends the member and no entry key', () => {
    const state = {
      ...empty('2026-12-15'),
      startTime: '09:00',
      endTime: '17:00',
      reason,
    };
    expect(toRequest(state, target)).toMatchObject({
      ok: true,
      request: { kind: 'add', memberId: target.memberId, startAt: '2026-12-15T08:00:00.000Z' },
    });
  });

  test('an open entry needs an end time', () => {
    const state = fromEntry(testEntry({ endAt: null, state: 'working' }), timeZone);
    expect(state.endTime).toBe('');
    expect(toRequest({ ...state, reason }, target)).toEqual({
      ok: false,
      issues: [{ field: 'end', code: 'timeInvalid' }],
    });
  });
});
