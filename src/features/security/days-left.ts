import { ownerTwoFactorGraceDays } from '@kvnann/gastroflow-domain';

const DAY_MS = 86_400_000;

/** Whole days left of the grace period; zero once it has run out. */
export function daysLeft(createdAt: string, now: number = Date.now()): number {
  const elapsed = Math.floor((now - Date.parse(createdAt)) / DAY_MS);
  return Math.min(ownerTwoFactorGraceDays, Math.max(0, ownerTwoFactorGraceDays - elapsed));
}
