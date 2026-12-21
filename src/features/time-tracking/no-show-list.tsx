import type { NoShow } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useTranslation } from 'react-i18next';
import { formatShortDate } from '@/features/shifts/plan-format';
import { formatShiftTimes } from '@/lib/time-format';

/** Shifts that ended without any entry. */
export function NoShowList({ noShows }: { noShows: readonly NoShow[] }) {
  const { t, i18n } = useTranslation('timeTracking');
  const locale = resolveLocale(i18n.language);
  if (noShows.length === 0) return null;
  return (
    <section aria-labelledby="no-show-title" className="grid gap-1">
      <h2 id="no-show-title" className="text-sm font-medium">
        {t('noShow')} ({noShows.length})
      </h2>
      <ul className="divide-y rounded-md border text-sm">
        {noShows.map((noShow) => (
          <li key={noShow.shiftId} className="flex flex-wrap justify-between gap-2 px-3 py-2">
            <span className="font-medium">
              {noShow.member.firstName} {noShow.member.lastName}
            </span>
            <span className="text-muted-foreground">
              {formatShortDate(noShow.date, locale)} · {formatShiftTimes(noShow)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
