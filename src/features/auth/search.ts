import { z } from 'zod';

/** Search params of the public auth routes; invalid values are dropped instead of failing the route. */
export const redirectSearchSchema = z.object({
  redirect: z.string().optional().catch(undefined),
});

export const tokenSearchSchema = z.object({
  token: z.string().optional().catch(undefined),
});

/**
 * Search params are plain strings. The router default JSON-decodes values, which would turn an
 * all-digit or `123e4` token into a number.
 */
export function parseSearch(search: string): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(search));
}

export function stringifySearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (typeof value === 'string') params.set(key, value);
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** Search params of the account page when a blocked write sent the owner to set up two-factor. */
export const accountSearchSchema = z.object({
  setup2fa: z.string().optional().catch(undefined),
  return: z.string().optional().catch(undefined),
});
