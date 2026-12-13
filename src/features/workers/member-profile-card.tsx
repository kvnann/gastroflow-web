import type { Member } from '@kvnann/gastroflow-contracts';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/** Who the member is: contact data, clock code, status and the dates of joining and leaving. */
export function MemberProfileCard({ member }: { member: Member }) {
  const { t, i18n } = useTranslation(['workers', 'app']);
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' });
  const day = (iso: string): string => date.format(new Date(`${iso.slice(0, 10)}T12:00:00`));
  const rows: [string, string][] = [
    [t('workers:fields.email'), member.email],
    [t('workers:fields.clockCode'), String(member.clockCode)],
    [t('workers:fields.status'), t(`workers:status.${member.status}`)],
    [
      t('workers:fields.birthDate'),
      member.birthDate ? day(member.birthDate) : t('app:workers.detail.profile.notSet'),
    ],
    [t('app:workers.detail.profile.joinedAt'), day(member.joinedAt)],
  ];
  if (member.leftOn) rows.push([t('app:workers.detail.profile.leftOn'), day(member.leftOn)]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('app:workers.detail.profile.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {member.isOwner ? (
          <p className="mt-3 text-sm font-medium">{t('app:workers.detail.profile.owner')}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
