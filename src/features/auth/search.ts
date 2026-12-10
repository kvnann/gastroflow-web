import { z } from 'zod';

/** Search params of the public auth routes; invalid values are dropped instead of failing the route. */
export const redirectSearchSchema = z.object({
  redirect: z.string().optional().catch(undefined),
});

export const tokenSearchSchema = z.object({
  token: z.string().optional().catch(undefined),
});
