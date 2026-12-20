import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { todayIn } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/features/auth/auth-errors';
import { formatShortDate } from '@/features/shifts/plan-format';
import { storeQuery } from '@/features/stores/use-store-queries';
import { formatDays } from '@/lib/days-format';
import { AbsenceDecisions } from './absence-actions';
import { usePendingAbsences } from './use-pending-absences';

/** Requested absences, oldest request first, with the days the server counted for each. */
export function ApprovalQueue({
  businessId,
  storeId,
  canEdit,
}: {
  businessId: string;
  storeId: string;
  canEdit: boolean;
}) {
  const { t, i18n } = useTranslation(['absences', 'app', 'common']);
  const locale = resolveLocale(i18n.language);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const { data, error } = usePendingAbsences(
    businessId,
    storeId,
    store ? todayIn(store.timezone) : null,
  );
  if (error) return <p role="alert">{errorMessage(t, error)}</p>;
  if (!data) return <p className="text-muted-foreground">{t('common:loading')}</p>;
  if (data.length === 0)
    return <p className="text-muted-foreground">{t('absences:queue.empty')}</p>;
  return (
    <section aria-labelledby="absence-queue" className="grid gap-3">
      <h2 id="absence-queue" className="text-lg font-semibold">
        {t('absences:queue.title')}
      </h2>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left">
            <th className="py-2 pr-3 font-medium">{t('absences:dialog.member')}</th>
            <th className="py-2 pr-3 font-medium">{t('absences:dialog.type')}</th>
            <th className="py-2 pr-3 font-medium">{t('app:absences.period')}</th>
            <th className="py-2 pr-3 font-medium">{t('app:absences.days')}</th>
            <th className="py-2 pr-3 font-medium">{t('absences:dialog.note')}</th>
            <th className="py-2 font-medium">
              <span className="sr-only">{t('app:availability.list.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {data.map((absence) => (
            <tr key={absence.id} className="border-b align-top">
              <td className="py-2 pr-3">
                {absence.member.firstName} {absence.member.lastName}
              </td>
              <td className="py-2 pr-3">{t(`absences:type.${absence.type ?? 'hidden'}`)}</td>
              <td className="py-2 pr-3">
                {formatShortDate(absence.from, locale)} – {formatShortDate(absence.to, locale)}
              </td>
              <td className="py-2 pr-3">
                {absence.vacationDays === null ? '–' : formatDays(absence.vacationDays, locale)}
              </td>
              <td className="py-2 pr-3">{absence.note ?? ''}</td>
              <td className="py-2">
                {canEdit && (
                  <AbsenceDecisions businessId={businessId} storeId={storeId} absence={absence} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
