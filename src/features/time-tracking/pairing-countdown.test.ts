import { describe, expect, test } from 'vitest';
import { formatCountdown, formatPairingCode, remainingSeconds } from './pairing-countdown';

const expiresAt = '2026-12-15T08:10:00.000Z';

describe('pairing countdown', () => {
  test('counts down to the expiry, rounding up', () => {
    expect(remainingSeconds(expiresAt, new Date('2026-12-15T08:00:00.000Z'))).toBe(600);
    expect(remainingSeconds(expiresAt, new Date('2026-12-15T08:09:59.500Z'))).toBe(1);
  });

  test('is zero at the expiry and never negative after it', () => {
    expect(remainingSeconds(expiresAt, new Date(expiresAt))).toBe(0);
    expect(remainingSeconds(expiresAt, new Date('2026-12-15T09:00:00.000Z'))).toBe(0);
  });

  test('formats the code and the countdown', () => {
    expect(formatPairingCode('123456')).toBe('123 456');
    expect(formatCountdown(65)).toBe('1:05');
  });
});
