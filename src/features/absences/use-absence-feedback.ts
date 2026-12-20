import type { AbsenceWriteResult } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { formatDays } from '@/lib/days-format';
import { memberBalanceQuery } from './use-absence-queries';

/**
 * Tells the user what a decision or entry did: the days the server counted, the balance that is
 * left afterwards and what the write released or recounted.
 */
export function useAbsenceFeedback(businessId: string, storeId: string) {
  const { t, i18n } = useTranslation(['absences', 'app']);
  const locale = resolveLocale(i18n.language);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async (message: string, result: AbsenceWriteResult): Promise<void> => {
    const { absence } = result;
    const lines: string[] = [];
    if (absence.vacationDays !== null)
      lines.push(t('app:absences.counted', { days: formatDays(absence.vacationDays, locale) }));
    if (absence.vacationDays !== null) {
      try {
        const balance = await queryClient.query({
          ...memberBalanceQuery(
            businessId,
            storeId,
            absence.memberId,
            Number(absence.from.slice(0, 4)),
          ),
          staleTime: 0,
        });
        lines.push(t('app:absences.balanceAfter', { days: formatDays(balance.remaining, locale) }));
      } catch {
        // The balance is extra information; the decision itself went through.
      }
    }
    toast.success(message, { description: lines.join(' · ') });
    for (const warning of result.warnings) {
      if (warning === 'SHIFTS_RELEASED') {
        toast.info(t(`absences:warnings.${warning}`), {
          action: {
            label: t('app:dashboard.toPlan'),
            onClick: () => {
              void navigate({
                to: '/b/$businessId/s/$storeId/shifts',
                params: { businessId, storeId },
                search: { from: absence.from, to: absence.to },
              });
            },
          },
        });
      } else {
        toast.warning(t(`absences:warnings.${warning}`));
      }
    }
  };
}
