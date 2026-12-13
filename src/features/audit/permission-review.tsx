import type { StaleGrant } from '@kvnann/gastroflow-contracts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/features/auth/auth-errors';
import { permissionReviewQuery, useRevokeStaleGrant } from './use-review-queries';

function rowKey(stale: StaleGrant): string {
  return `${stale.targetMemberId}:${stale.section}`;
}

/** Owners' list of grants whose giver has since lost the right; revoke lowers them, keep only hides them here. */
export function PermissionReview({ businessId, storeId }: { businessId: string; storeId: string }) {
  const { t } = useTranslation(['permissions', 'app', 'common']);
  const { data, error, refetch, isPending } = useQuery(permissionReviewQuery(businessId, storeId));
  const revoke = useRevokeStaleGrant(businessId, storeId);
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);

  if (error) {
    return (
      <div role="alert" className="grid justify-items-start gap-2 text-sm text-destructive">
        {t('app:permissionReview.loadError')}
        <Button
          variant="outline"
          onClick={() => {
            void refetch();
          }}
        >
          {t('common:retry')}
        </Button>
      </div>
    );
  }
  if (isPending) return <p className="text-muted-foreground">{t('common:loading')}</p>;

  const rows = data.filter((stale) => !kept.has(rowKey(stale)));
  if (rows.length === 0) {
    return <p className="text-muted-foreground">{t('app:permissionReview.empty')}</p>;
  }

  const submit = async (stale: StaleGrant): Promise<void> => {
    setFailed(null);
    try {
      await revoke.mutateAsync(stale);
      toast.success(t('app:permissionReview.revoked', { name: stale.targetName }));
    } catch (caught) {
      setFailed({ key: rowKey(stale), message: errorMessage(t, caught) });
    }
  };

  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b">
          <th className="py-2 pr-4 font-medium">{t('app:permissionReview.columns.member')}</th>
          <th className="py-2 pr-4 font-medium">{t('app:permissionReview.columns.section')}</th>
          <th className="py-2 pr-4 font-medium">{t('app:permissionReview.columns.grant')}</th>
          <th className="py-2 pr-4 font-medium">{t('app:permissionReview.columns.grantedBy')}</th>
          <th className="py-2 pr-4 font-medium">{t('app:permissionReview.columns.reason')}</th>
          <th className="py-2 font-medium">{t('app:permissionReview.columns.actions')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((stale) => {
          const key = rowKey(stale);
          const section = t(`permissions:sections.${stale.section}.name`);
          return (
            <tr key={key} className="border-b align-top">
              <td className="py-2 pr-4">{stale.targetName}</td>
              <td className="py-2 pr-4">{section}</td>
              <td className="py-2 pr-4">
                {t(`permissions:levels.${stale.grant.level}`)}
                {stale.grant.canGrant ? t('app:permissionReview.withGrant') : ''}
              </td>
              <td className="py-2 pr-4">{stale.grantedBy.name}</td>
              <td className="py-2 pr-4">{t(`app:permissionReview.reasons.${stale.reason}`)}</td>
              <td className="py-2">
                <div className="flex gap-2">
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={revoke.isPending}
                    aria-label={`${t('app:permissionReview.revoke')}: ${stale.targetName}, ${section}`}
                    onClick={() => {
                      void submit(stale);
                    }}
                  >
                    {t('app:permissionReview.revoke')}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`${t('app:permissionReview.keep')}: ${stale.targetName}, ${section}`}
                    onClick={() => {
                      setKept(new Set(kept).add(key));
                    }}
                  >
                    {t('app:permissionReview.keep')}
                  </Button>
                </div>
                {failed?.key === key ? (
                  <p role="alert" className="mt-1 text-xs text-destructive">
                    {failed.message}
                  </p>
                ) : null}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
