import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { MonthLockNotice } from './month-lock-notice';

describe('MonthLockNotice', () => {
  test('December in Berlin is lockable from 31.12.2026, 24:00', () => {
    render(<MonthLockNotice month="2026-12" timeZone="Europe/Berlin" lockDueAt={null} />);
    expect(screen.getByRole('status')).toHaveTextContent('31.12.2026, 24:00');
  });
});
