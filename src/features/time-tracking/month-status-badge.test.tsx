import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { testMonth } from '@/test/time-tracking';
import { MonthStatusBadge } from './month-status-badge';

describe('MonthStatusBadge', () => {
  test('an open month shows when it closes, at 24:00 of its last day', () => {
    render(
      <MonthStatusBadge
        status={testMonth('2027-01', { lockDueAt: '2027-01-31T23:00:00.000Z' })}
        locale="de"
        timeZone="Europe/Berlin"
      />,
    );
    expect(screen.getByText(/Offen · schließt am 31\.01\.2027, 24:00/)).toBeVisible();
  });

  test('a locked month shows when it was locked and the post-lock corrections', () => {
    render(
      <MonthStatusBadge
        status={testMonth('2026-11', {
          status: 'locked',
          lockedAt: '2026-11-30T23:00:00.000Z',
          postLockCorrectionCount: 2,
        })}
        locale="de"
        timeZone="Europe/Berlin"
      />,
    );
    expect(screen.getByText(/Abgeschlossen am 30\.11\.2026, 24:00/)).toBeVisible();
    expect(screen.getByText('2 nachträgliche Korrekturen')).toBeVisible();
  });
});
