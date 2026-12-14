import { expect, test } from 'vitest';
import { isExpiring } from './access-token-expiry';

const tokenWithExp = (exp: number): string => `h.${btoa(JSON.stringify({ exp }))}.s`;
const now = Date.parse('2026-12-14T10:00:00Z');
const seconds = (ms: number): number => Math.floor(ms / 1000);

test('a token past or within the skew of its expiry is expiring', () => {
  expect(isExpiring(tokenWithExp(seconds(now) - 1), now)).toBe(true);
  expect(isExpiring(tokenWithExp(seconds(now) + 10), now)).toBe(true);
  expect(isExpiring(tokenWithExp(seconds(now) + 600), now)).toBe(false);
});

test('a token that cannot be read counts as valid', () => {
  expect(isExpiring('opaque', now)).toBe(false);
  expect(isExpiring('a.%%%.c', now)).toBe(false);
  expect(isExpiring(`h.${btoa('{}')}.s`, now)).toBe(false);
});
