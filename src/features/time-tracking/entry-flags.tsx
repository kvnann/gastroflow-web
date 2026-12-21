import type { TimeEntry } from '@kvnann/gastroflow-contracts';
import { useTranslation } from 'react-i18next';

/** The flags of an entry as chips; a flag this client has no text for is not shown. */
export function EntryFlags({ flags }: { flags: TimeEntry['flags'] }) {
  const { t, i18n } = useTranslation('timeTracking');
  const known = flags.filter((flag) => i18n.exists(`timeTracking:flags.${flag}`));
  if (known.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1">
      {known.map((flag) => (
        <li key={flag} className="rounded-full border px-2 py-0.5 text-xs">
          {t(`flags.${flag}`)}
        </li>
      ))}
    </ul>
  );
}
