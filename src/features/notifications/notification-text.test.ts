import { describe, expect, test } from 'vitest';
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
});
