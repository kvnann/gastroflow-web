import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLiveBoard } from '@/features/time-tracking/use-time-tracking-queries';

/** Who is clocked in right now; only rendered for members who can view time tracking. */
export function ClockedInCard({ businessId, storeId }: { businessId: string; storeId: string }) {
  const { t } = useTranslation(['home', 'app']);
  const { data, isError } = useLiveBoard(businessId, storeId);
  const present = (data?.members ?? []).filter((member) => member.state !== 'out');
  return (
    <Card aria-labelledby="dashboard-clocked-in">
      <CardHeader>
        <CardTitle id="dashboard-clocked-in">
          {t('home:dashboard.clockedIn', { count: present.length })}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        {isError && <p role="alert">{t('app:dashboard.loadError')}</p>}
        <ul className="grid gap-1">
          {present.map((member) => (
            <li key={member.memberId}>
              {member.firstName} {member.lastName}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
