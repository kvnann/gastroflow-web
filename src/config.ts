import { z } from 'zod';

// Same rule as docker/write-config.sh: the value ends up in the CSP and in every request URL,
// so anything beyond scheme, host and port is refused.
function isOrigin(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.username === '' &&
    url.password === '' &&
    url.pathname === '/' &&
    url.search === '' &&
    url.hash === '' &&
    !/[?#]/.test(value)
  );
}

const httpOrigin = z
  .url({ protocol: /^https?$/ })
  .refine(isOrigin)
  .transform((value) => new URL(value).origin);

const configSchema = z.object({ apiUrl: httpOrigin });

export type AppConfig = z.infer<typeof configSchema>;

/**
 * Reads the API origin from the runtime config (`window.__GF_CONFIG__`, written at container
 * start), falling back to `VITE_API_URL` for local development.
 *
 * @throws Error when neither source holds a valid http(s) origin.
 */
export function getConfig(): AppConfig {
  const candidate = window.__GF_CONFIG__?.apiUrl ?? import.meta.env.VITE_API_URL;
  const parsed = configSchema.safeParse({ apiUrl: candidate });
  if (!parsed.success) {
    throw new Error('Invalid runtime config: apiUrl must be an http(s) origin');
  }
  return parsed.data;
}
