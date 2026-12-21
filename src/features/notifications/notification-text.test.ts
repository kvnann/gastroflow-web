import { describe, expect, test } from 'vitest';
import { storeId, testId } from '@/test/fixtures';
import { testNotification } from '@/test/notifications';
import { i18n } from '@/lib/i18n';
import { notificationText } from './notification-text';

const t = i18n.t.bind(i18n);

describe('notificationText', () => {
  test('changed shift text shows old and new time', () => {
    const { title, body } = notificationText(
      t,
      testNotification({
        n: 1,
        type: 'shift.changed',
        payload: {
          startTime: '10:00',
          endTime: '18:00',
          previous: { date: '2026-12-14', startTime: '09:00', endTime: '17:00' },
        },
      }),
      'de',
      'Europe/Berlin',
    );
    expect(title).toBe('Schicht in Stammhaus geändert');
    expect(body).toContain('10:00–18:00');
    expect(body).toContain('09:00–17:00');
    expect(body).toContain('Di');
    expect(body).toContain('Mo');
  });

  test('a changed shift without a previous slot uses the short text', () => {
    const { body } = notificationText(
      t,
      testNotification({ n: 1, type: 'shift.changed' }),
      'de',
      'Europe/Berlin',
    );
    expect(body).toContain('10:00–18:00');
    expect(body).not.toContain('zuvor');
  });

  test('the published plan lists the week range and counts the shifts', () => {
    const { body } = notificationText(
      t,
      testNotification({ n: 2, type: 'shift_plan.published', payload: { shiftCount: 1 } }),
      'de',
      'Europe/Berlin',
    );
    expect(body).toContain('14.12. – 20.12.');
    expect(body).toContain('1 Schicht');
  });

  test('a manager rejection shows the reason', () => {
    const { body } = notificationText(
      t,
      testNotification({
        n: 3,
        type: 'shift_claim.rejected',
        payload: { reason: 'Team ist voll' },
      }),
      'de',
      'Europe/Berlin',
    );
    expect(body).toContain('Team ist voll');
  });

  test('a claim names the claimant', () => {
    const { body } = notificationText(
      t,
      testNotification({ n: 4, type: 'shift_claim.created' }),
      'de',
      'Europe/Berlin',
    );
    expect(body).toContain('Lena Hoffmann');
  });

  test('an availability request names the period and the deadline', () => {
    const { title, body } = notificationText(
      t,
      {
        ...testNotification({ n: 1 }),
        type: 'availability_request.opened',
        payload: {
          storeId,
          storeName: 'Stammhaus',
          requestId: testId(9),
          from: '2026-12-21',
          to: '2026-12-27',
          deadline: '2026-12-15T17:30:00.000Z',
        },
      },
      'de',
      'Europe/Berlin',
    );
    expect(title).toBe('Neue Verfügbarkeitsabfrage in Stammhaus');
    expect(body).toContain('21.12.');
    expect(body).toContain('15.12.2026');
  });

  test('a rejected absence carries the reason', () => {
    const { body } = notificationText(
      t,
      {
        ...testNotification({ n: 1 }),
        type: 'absence.rejected',
        payload: {
          storeId,
          storeName: 'Stammhaus',
          absenceId: testId(9),
          type: 'vacation',
          from: '2026-12-21',
          to: '2026-12-23',
          reason: 'Zu viele Anfragen',
        },
      },
      'de',
      'Europe/Berlin',
    );
    expect(body).toContain('Urlaub');
    expect(body).toContain('Zu viele Anfragen');
  });

  test('a finished run shows the coverage with one decimal', () => {
    const { body } = notificationText(
      t,
      {
        ...testNotification({ n: 1 }),
        type: 'schedule_run.finished',
        payload: {
          storeId,
          storeName: 'Stammhaus',
          runId: testId(9),
          status: 'succeeded',
          from: '2026-12-21',
          to: '2026-12-27',
          coveragePermille: 987,
          openShiftCount: 2,
        },
      },
      'de',
      'Europe/Berlin',
    );
    expect(body).toContain('98,7');
  });

  test('a post-lock correction says so and carries the reason', () => {
    const base = {
      ...testNotification({ n: 1 }),
      type: 'time_correction.created' as const,
    };
    const payload = {
      storeId,
      storeName: 'Stammhaus',
      correctionId: testId(9),
      memberName: 'Lena Hoffmann',
      workDate: '2026-12-15',
      reason: 'Ausstempeln vergessen',
    };
    const open = notificationText(
      t,
      { ...base, payload: { ...payload, postLock: false } },
      'de',
      'Europe/Berlin',
    );
    const locked = notificationText(
      t,
      { ...base, payload: { ...payload, postLock: true } },
      'de',
      'Europe/Berlin',
    );
    expect(open.title).toBe('Zeitkorrektur in Stammhaus');
    expect(open.body).toContain('Lena Hoffmann');
    expect(open.body).toContain('Ausstempeln vergessen');
    expect(locked.body).toContain('Monatsabschluss');
  });
});
