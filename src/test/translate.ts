import { i18n } from '@/lib/i18n';

/** Translates with the shared resources so tests assert on the same text the UI shows. */
export function t(key: string, options?: Record<string, string | number>): string {
  return options ? i18n.t(key, options) : i18n.t(key);
}
