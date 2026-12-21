import { payrollWarningCodes } from '@kvnann/gastroflow-domain';
import { z } from 'zod';

export type PayrollWarningCode = (typeof payrollWarningCodes)[number];

const shape = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  warning: z.enum([...payrollWarningCodes, 'any']),
  run: z.string().regex(/^[0-9a-f-]{36}$/i),
});

export interface PayrollSearch {
  /** Absent: the page shows the month before the store's current one. */
  month?: string;
  warning?: PayrollWarningCode | 'any';
  run?: string;
}

/** Each value is checked on its own; a malformed one is dropped. */
export function payrollSearch(search: Record<string, unknown>): PayrollSearch {
  const result: PayrollSearch = {};
  const month = shape.shape.month.safeParse(search.month);
  if (month.success) result.month = month.data;
  const warning = shape.shape.warning.safeParse(search.warning);
  if (warning.success) result.warning = warning.data;
  const run = shape.shape.run.safeParse(search.run);
  if (run.success) result.run = run.data;
  return result;
}
