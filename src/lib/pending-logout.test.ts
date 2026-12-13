import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { logoutSettled, LOGOUT_WAIT_MS, trackLogout } from './pending-logout';

describe('pending logout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test('resolves at once when nothing is pending', async () => {
    await expect(logoutSettled()).resolves.toBeUndefined();
  });

  test('a never-settling logout releases the wait after the bound, not before', async () => {
    trackLogout(new Promise<void>(() => undefined));
    let released = false;
    void logoutSettled().then(() => {
      released = true;
    });
    await vi.advanceTimersByTimeAsync(LOGOUT_WAIT_MS - 1);
    expect(released).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(released).toBe(true);
  });

  test('waits for every overlapping logout', async () => {
    let first = (): void => undefined;
    let second = (): void => undefined;
    trackLogout(new Promise<void>((resolve) => (first = resolve)));
    trackLogout(new Promise<void>((resolve) => (second = resolve)));
    let released = false;
    void logoutSettled().then(() => {
      released = true;
    });
    first();
    await vi.advanceTimersByTimeAsync(10);
    expect(released).toBe(false);
    second();
    await vi.advanceTimersByTimeAsync(10);
    expect(released).toBe(true);
  });
});
