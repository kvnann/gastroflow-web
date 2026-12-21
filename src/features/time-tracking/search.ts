import { z } from 'zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

const dayShape = z.object({ date: date.optional() });
const monthShape = z.object({ month: month.optional() });
const rangeShape = z.object({ from: date.optional(), to: date.optional() });

// A malformed value falls back to the default instead of failing the page.
export function daySearch(search: Record<string, unknown>): z.output<typeof dayShape> {
  const parsed = dayShape.safeParse(search);
  return parsed.success ? parsed.data : {};
}

export function monthSearch(search: Record<string, unknown>): z.output<typeof monthShape> {
  const parsed = monthShape.safeParse(search);
  return parsed.success ? parsed.data : {};
}

export function rangeSearch(search: Record<string, unknown>): z.output<typeof rangeShape> {
  const parsed = rangeShape.safeParse(search);
  return parsed.success ? parsed.data : {};
}
