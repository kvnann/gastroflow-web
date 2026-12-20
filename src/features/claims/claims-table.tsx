import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/features/auth/auth-errors';
import { storeQuery } from '@/features/stores/use-store-queries';
import { formatDay } from '@/features/shifts/plan-format';
import { violationsOf } from '@/features/shifts/shift-errors';
import { formatShiftTimes, formatViolation } from '@/lib/time-format';
import { RejectClaimDialog } from './reject-claim-dialog';
import { claimsQuery, useClaimDecisions, type ClaimStatus } from './use-claim-queries';

const filters: readonly ClaimStatus[] = ['pending', 'approved', 'rejected'];

/** Claims of a store with a status filter; editors can approve and reject pending ones. */
export function ClaimsTable({
  businessId,
  storeId,
  canEdit,
}: {
  businessId: string;
  storeId: string;
  canEdit: boolean;
}) {
  const { t, i18n } = useTranslation(['shifts', 'app', 'errors', 'common']);
  const locale = resolveLocale(i18n.language);
  const [status, setStatus] = useState<ClaimStatus>('pending');
  const [rejecting, setRejecting] = useState<string | null>(null);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const claims = useQuery(claimsQuery(businessId, storeId, status));
  const { approve, reject } = useClaimDecisions(businessId, storeId);

  const report = (error: unknown): void => {
    const violations = violationsOf(error);
    toast.error(errorMessage(t, error), {
      ...(violations.length > 0
        ? {
            description: (
              <ul className="list-disc pl-4">
                {violations.map((violation, index) => (
                  <li key={violation.code + String(index)}>
                    {formatViolation(t, violation, locale)}
                  </li>
                ))}
              </ul>
            ),
          }
        : {}),
    });
  };

  // Nothing is shown until the store's zone is known, so the time never flips after loading.
  const requestedAt = (iso: string): string =>
    store
      ? new Intl.DateTimeFormat(locale, {
          dateStyle: 'short',
          timeStyle: 'short',
          timeZone: store.timezone,
        }).format(new Date(iso))
      : '';

  return (
    <div className="grid gap-4">
      <div role="group" aria-label={t('app:claims.filter')} className="flex gap-1">
        {filters.map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={status === value ? 'default' : 'outline'}
            aria-pressed={status === value}
            onClick={() => {
              setStatus(value);
            }}
          >
            {t(`shifts:claims.status.${value}`)}
          </Button>
        ))}
      </div>
      {claims.isError && (
        <div role="alert" className="flex items-center gap-3 text-sm">
          {t('app:claims.loadError')}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void claims.refetch();
            }}
          >
            {t('common:retry')}
          </Button>
        </div>
      )}
      {claims.data?.length === 0 && (
        <p className="text-muted-foreground">{t('shifts:claims.empty')}</p>
      )}
      {claims.data && claims.data.length > 0 && (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="py-2 pr-3 font-medium">{t('app:claims.shift')}</th>
              <th className="py-2 pr-3 font-medium">{t('app:claims.claimant')}</th>
              <th className="py-2 pr-3 font-medium">{t('app:claims.requestedAt')}</th>
              <th className="py-2 pr-3 font-medium">{t('app:claims.status')}</th>
              <th className="py-2 font-medium">
                <span className="sr-only">{t('app:claims.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {claims.data.map((claim) => (
              <tr key={claim.id} className="border-b" data-claim-id={claim.id}>
                <td className="py-2 pr-3">
                  {formatDay(claim.shift.date, locale)}, {formatShiftTimes(claim.shift)}
                </td>
                <td className="py-2 pr-3">
                  {claim.claimant.firstName} {claim.claimant.lastName}
                </td>
                <td className="py-2 pr-3">{requestedAt(claim.createdAt)}</td>
                <td className="py-2 pr-3">{t(`shifts:claims.status.${claim.status}`)}</td>
                <td className="py-2">
                  {canEdit && claim.status === 'pending' && (
                    <span className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={approve.isPending}
                        aria-label={`${t('shifts:claims.approve')}: ${claim.claimant.firstName} ${claim.claimant.lastName}`}
                        onClick={() => {
                          approve.mutate(claim.id, { onError: report });
                        }}
                      >
                        {t('shifts:claims.approve')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={`${t('shifts:claims.reject')}: ${claim.claimant.firstName} ${claim.claimant.lastName}`}
                        onClick={() => {
                          setRejecting(claim.id);
                        }}
                      >
                        {t('shifts:claims.reject')}
                      </Button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <RejectClaimDialog
        key={rejecting ?? 'none'}
        open={rejecting !== null}
        pending={reject.isPending}
        onCancel={() => {
          setRejecting(null);
        }}
        onConfirm={(reason) => {
          if (rejecting === null) return;
          reject.mutate(
            { claimId: rejecting, reason },
            {
              onError: report,
              onSettled: () => {
                setRejecting(null);
              },
            },
          );
        }}
      />
    </div>
  );
}
