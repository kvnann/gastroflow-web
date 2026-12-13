import { z } from 'zod';

const claimsSchema = z.object({ sub: z.string().min(1) });

/**
 * Returns the user id (`sub` claim) of a JWT access token without verifying it, or null when
 * the token carries none. Only used to notice that a refresh switched to another user.
 */
export function accessTokenSubject(token: string): string | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const claims = claimsSchema.safeParse(JSON.parse(json));
    return claims.success ? claims.data.sub : null;
  } catch {
    return null;
  }
}
