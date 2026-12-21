/** Whole seconds until `expiresAt`, rounded up so the code still shows `0:01` in its last second; never negative. */
export function remainingSeconds(expiresAt: string, now: Date): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now.getTime()) / 1000));
}

/** `m:ss` of a number of seconds. */
export function formatCountdown(seconds: number): string {
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}

/** `123 456` for easier reading aloud and copying. */
export function formatPairingCode(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}
