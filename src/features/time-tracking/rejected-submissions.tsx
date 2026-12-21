import type { RejectedKioskEvent } from '@kvnann/gastroflow-contracts';
import { useTranslation } from 'react-i18next';
import { formatClock } from './format';

/** Kiosk events the server refused, so a manager can correct the day by hand. */
export function RejectedSubmissions({
  rejected,
  timeZone,
}: {
  rejected: readonly RejectedKioskEvent[];
  timeZone: string;
}) {
  const { t } = useTranslation(['timeTracking', 'app']);
  if (rejected.length === 0) return null;
  return (
    <section aria-labelledby="rejected-title" className="grid gap-1">
      <h2 id="rejected-title" className="text-sm font-medium">
        {t('timeTracking:rejected.title')} ({rejected.length})
      </h2>
      <ul className="divide-y rounded-md border text-sm">
        {rejected.map((event) => (
          <li key={event.id} className="flex flex-wrap justify-between gap-2 px-3 py-2">
            <span>
              {event.member
                ? `${event.member.firstName} ${event.member.lastName}`
                : t('timeTracking:rejected.unknownMember')}
              {' · '}
              {t(`app:timeTracking.eventType.${event.type}`)}{' '}
              {formatClock(event.occurredAt, timeZone)}
            </span>
            <span className="text-muted-foreground">
              {t(`timeTracking:reject.${event.code}`)} · {t('timeTracking:rejected.device')}{' '}
              {event.deviceName}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
