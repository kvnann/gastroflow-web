export const DEFAULT_TIMEZONE = 'Europe/Berlin';

/** IANA zones of the runtime as select options; `extra` keeps a stored zone selectable. */
export function timezoneOptions(...extra: string[]): { value: string; label: string }[] {
  const zones = new Set<string>(Intl.supportedValuesOf('timeZone'));
  zones.add(DEFAULT_TIMEZONE);
  for (const zone of extra) zones.add(zone);
  return [...zones].sort().map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') }));
}
