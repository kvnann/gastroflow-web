import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { BellIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useStoreContext } from '@/features/context/use-store-context';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { notificationLink } from './notification-link';
import { notificationText } from './notification-text';
import { notificationsQuery, unreadCountQuery, useMarkRead } from './use-notifications';

const BADGE_CAP = 99;

/** Bell in the top bar: unread badge and the latest notifications of the current business. */
export function NotificationBell() {
  const context = useStoreContext();
  if (!context) return null;
  return <Bell businessId={context.businessId} />;
}

function Bell({ businessId }: { businessId: string }) {
  const { t, i18n } = useTranslation(['notifications', 'app']);
  const [open, setOpen] = useState(false);
  const count = useQuery(unreadCountQuery(businessId));
  const inbox = useQuery({ ...notificationsQuery(businessId), enabled: open });
  const markRead = useMarkRead(businessId);
  const locale = resolveLocale(i18n.language);
  const unread = count.data?.count ?? 0;
  const label =
    unread > 0 ? t('app:bell.unread', { count: unread }) : t('notifications:inbox.title');
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} className="relative">
          <BellIcon aria-hidden />
          {unread > 0 ? (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-destructive px-1 text-center text-[10px] leading-4 font-semibold text-white"
            >
              {unread > BADGE_CAP ? `${String(BADGE_CAP)}+` : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between gap-2 border-b p-3">
          <h2 className="text-sm font-semibold">{t('notifications:inbox.title')}</h2>
          <Button
            variant="ghost"
            size="sm"
            disabled={unread === 0 || markRead.isPending}
            onClick={() => {
              markRead.mutate({ all: true });
            }}
          >
            {t('notifications:inbox.markAllRead')}
          </Button>
        </div>
        {inbox.isError ? (
          <p role="alert" className="p-3 text-sm">
            {t('app:bell.loadError')}
          </p>
        ) : inbox.data?.items.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">{t('notifications:inbox.empty')}</p>
        ) : (
          <ul className="max-h-96 overflow-y-auto">
            {inbox.data?.items.map((item) => {
              // Dates in the texts are calendar days, so the zone cannot change what is shown.
              const text = notificationText(t, item, locale, 'UTC');
              const read = item.readAt !== null;
              return (
                <li key={item.id} className="border-b last:border-b-0">
                  <Link
                    {...notificationLink(item, businessId)}
                    data-read={read}
                    className="grid gap-0.5 p-3 text-sm hover:bg-accent focus-visible:bg-accent"
                    onClick={() => {
                      if (!read) markRead.mutate({ ids: [item.id] });
                      setOpen(false);
                    }}
                  >
                    <span className={read ? 'font-normal' : 'font-semibold'}>{text.title}</span>
                    <span className="text-muted-foreground">{text.body}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
