import { ApiError, errorCodes } from '@kvnann/gastroflow-contracts';
import type { TFunction } from 'i18next';

/** Translated message for an API failure; unknown codes fall back to the generic error. */
export function errorMessage(t: TFunction, error: unknown): string {
  const known = error instanceof ApiError && (errorCodes as readonly string[]).includes(error.code);
  return t(`errors:${known ? error.code : 'INTERNAL'}`);
}
