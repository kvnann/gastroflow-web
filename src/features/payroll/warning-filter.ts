import type { PayrollLineValue } from '@kvnann/gastroflow-contracts';
import type { PayrollWarningCode } from './search';

/** All rows (`null`), rows with any warning (`'any'`) or rows with one warning code. */
export function filterLines(
  lines: readonly PayrollLineValue[],
  filter: PayrollWarningCode | 'any' | null,
): PayrollLineValue[] {
  if (filter === null) return [...lines];
  return lines.filter((line) =>
    filter === 'any' ? line.warnings.length > 0 : line.warnings.some((w) => w.code === filter),
  );
}
