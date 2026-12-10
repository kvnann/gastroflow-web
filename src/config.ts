import { z } from 'zod';

const httpUrl = z.url({ protocol: /^https?$/ });

const configSchema = z.object({ apiUrl: httpUrl });

export type AppConfig = z.infer<typeof configSchema>;

/**
 * Reads the API base URL from the runtime config (`window.__GF_CONFIG__`, written at
 * container start), falling back to `VITE_API_URL` for local development.
 *
 * @throws Error when neither source holds a valid http(s) URL.
 */
export function getConfig(): AppConfig {
  const candidate = window.__GF_CONFIG__?.apiUrl ?? import.meta.env.VITE_API_URL;
  const parsed = configSchema.safeParse({ apiUrl: candidate });
  if (!parsed.success) {
    throw new Error('Invalid runtime config: apiUrl must be an http(s) URL');
  }
  return parsed.data;
}
