import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { errorMessage } from '@/features/auth/auth-errors';
import { claimsQuery, useClaimDecisions } from '@/features/claims/use-claim-queries';
import { formatDay } from '@/features/shifts/plan-format';
import { formatShiftTimes } from '@/lib/time-format';

/** Pending shift requests with an inline approve button; only rendered for editors. */
export function PendingClaimsCard({
  businessId,
  storeId,
}: {
  businessId: string;
  storeId: string;
}) {
  const { t, i18n } = useTranslation(['home', 'shifts', 'app', 'errors']);
  const locale = resolveLocale(i18n.language);
  const { data, isError } = useQuery(claimsQuery(businessId, storeId, 'pending'));
  const { approve } = useClaimDecisions(businessId, storeId);
  return (
    <Card aria-labelledby="dashboard-claims">
      <CardHeader>
        <CardTitle id="dashboard-claims">
          {t('home:dashboard.pendingClaims')}
          {data && data.length > 0 && (
            <span className="ml-2 text-muted-foreground">({data.length})</span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">
        {isError && <p role="alert">{t('app:dashboard.loadError')}</p>}
        {data?.length === 0 && (
          <p className="text-muted-foreground">{t('home:dashboard.noPendingClaims')}</p>
        )}
        <ul className="grid gap-2 text-sm">
          {data?.slice(0, 5).map((claim) => (
            <li key={claim.id} className="flex items-center justify-between gap-3">
              <span>
                {claim.claimant.firstName} {claim.claimant.lastName},{' '}
                {formatDay(claim.shift.date, locale)} {formatShiftTimes(claim.shift)}
              </span>
              <Button
                type="button"
                size="sm"
                disabled={approve.isPending}
                aria-label={`${t('shifts:claims.approve')}: ${claim.claimant.firstName} ${claim.claimant.lastName}`}
                onClick={() => {
                  approve.mutate(claim.id, {
                    onError: (error) => {
                      toast.error(errorMessage(t, error));
                    },
                  });
                }}
              >
                {t('shifts:claims.approve')}
              </Button>
            </li>
          ))}
        </ul>
        <Link
          to="/b/$businessId/s/$storeId/shifts/claims"
          params={{ businessId, storeId }}
          className="text-sm font-medium underline"
        >
          {t('app:dashboard.allClaims')}
        </Link>
      </CardContent>
    </Card>
  );
}
