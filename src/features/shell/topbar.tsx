import type { Ref } from 'react';
import { MenuIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ContextSwitcher } from '@/features/context/context-switcher';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { StoreSubscription } from '@/features/realtime/store-subscription';
import { UserMenu } from './user-menu';

interface TopbarProps {
  /** Present on small screens, where it opens the navigation drawer. */
  onOpenMenu?: () => void;
  menuButtonRef?: Ref<HTMLButtonElement>;
}

export function Topbar({ onOpenMenu, menuButtonRef }: TopbarProps) {
  const { t } = useTranslation();
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-3">
      <div className="flex items-center gap-2">
        {onOpenMenu && (
          <Button
            ref={menuButtonRef}
            variant="ghost"
            size="icon"
            aria-label={t('nav:openMenu')}
            onClick={onOpenMenu}
          >
            <MenuIcon aria-hidden />
          </Button>
        )}
        <span className="text-base font-semibold">{t('common:appName')}</span>
        <ContextSwitcher />
      </div>
      <div className="flex items-center gap-1">
        <NotificationBell />
        <UserMenu />
      </div>
      <StoreSubscription />
    </header>
  );
}
