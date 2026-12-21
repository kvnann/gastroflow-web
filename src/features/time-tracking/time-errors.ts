import { ApiError } from '@kvnann/gastroflow-contracts';
import type { TFunction } from 'i18next';
import { errorMessage } from '@/features/auth/auth-errors';

/** A stale version means the entry was reloaded already; the user's input is still there to retry. */
export function timeErrorText(t: TFunction, error: unknown): string {
  return error instanceof ApiError && error.code === 'VERSION_CONFLICT'
    ? t('app:timeTracking.conflict')
    : errorMessage(t, error);
}

export const selectClass =
  'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30';
export const areaClass =
  'min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs dark:bg-input/30';
