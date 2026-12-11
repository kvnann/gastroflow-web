import { describe, expect, test } from 'vitest';
import { accessTokenFor } from '@/test/msw';
import { accessTokenSubject } from './access-token';

describe('accessTokenSubject', () => {
  test('reads the subject of a JWT', () => {
    expect(accessTokenSubject(accessTokenFor('0195f3a0-0000-7000-8000-000000000001'))).toBe(
      '0195f3a0-0000-7000-8000-000000000001',
    );
  });

  test.each([
    ['an opaque token', 'opaque-token'],
    ['a payload that is not JSON', 'a.bm90IGpzb24.c'],
    ['a payload without a subject', `a.${btoa(JSON.stringify({ exp: 1 }))}.c`],
    ['a numeric subject', `a.${btoa(JSON.stringify({ sub: 7 }))}.c`],
  ])('returns null for %s', (_, token) => {
    expect(accessTokenSubject(token)).toBeNull();
  });
});
