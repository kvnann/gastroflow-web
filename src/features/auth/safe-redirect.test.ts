import { describe, expect, test } from 'vitest';
import { safeRedirect } from './safe-redirect';

describe('safeRedirect', () => {
  test.each([
    ['/workers', '/workers'],
    ['/dashboard?tab=1', '/dashboard?tab=1'],
    ['//evil.example.com', '/dashboard'],
    ['https://evil.example.com', '/dashboard'],
    ['javascript:alert(1)', '/dashboard'],
    [undefined, '/dashboard'],
    ['', '/dashboard'],
    ['workers', '/dashboard'],
    ['/\\evil', '/dashboard'],
    ['//evil', '/dashboard'],
    ['/a\\b', '/dashboard'],
    ['/a\nb', '/dashboard'],
    ['/a\tb', '/dashboard'],
    ['/\u0000x', '/dashboard'],
  ])('safeRedirect(%j) -> %s', (input, expected) => {
    expect(safeRedirect(input)).toBe(expected);
  });
});
