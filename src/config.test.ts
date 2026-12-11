import { afterEach, describe, expect, test, vi } from 'vitest';
import { getConfig } from './config';

describe('getConfig', () => {
  afterEach(() => {
    delete window.__GF_CONFIG__;
    vi.unstubAllEnvs();
  });

  test('prefers runtime config', () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000');
    window.__GF_CONFIG__ = { apiUrl: 'https://api.example.com' };
    expect(getConfig().apiUrl).toBe('https://api.example.com');
  });

  test('falls back to VITE_API_URL', () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:3000');
    expect(getConfig().apiUrl).toBe('http://localhost:3000');
  });

  test('rejects an invalid url', () => {
    window.__GF_CONFIG__ = { apiUrl: 'not a url' };
    expect(() => getConfig()).toThrow(/apiUrl/);
  });

  test('rejects a non-http scheme', () => {
    window.__GF_CONFIG__ = { apiUrl: 'ftp://api.example.com' };
    expect(() => getConfig()).toThrow(/apiUrl/);
  });

  test('accepts an origin with port and trailing slash', () => {
    window.__GF_CONFIG__ = { apiUrl: 'http://localhost:3000/' };
    expect(getConfig().apiUrl).toBe('http://localhost:3000');
  });

  test.each([
    'https://api.example.com/v1',
    'https://user:secret@api.example.com',
    'https://api.example.com?x=1',
    'https://api.example.com#x',
  ])('rejects %s, which is more than an origin', (apiUrl) => {
    window.__GF_CONFIG__ = { apiUrl };
    expect(() => getConfig()).toThrow(/apiUrl/);
  });

  test('throws when neither source is set', () => {
    vi.stubEnv('VITE_API_URL', '');
    expect(() => getConfig()).toThrow(/apiUrl/);
  });
});
