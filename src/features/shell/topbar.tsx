import { MenuIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { UserMenu } from './user-menu';

interface TopbarProps {
  /** Present on small screens, where it opens the navigation drawer. */
  onOpenMenu?: () => void;
}

export function Topbar({ onOpenMenu }: TopbarProps) {
  const { t } = useTranslation();
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background px-3">
      <div className="flex items-center gap-2">
        {onOpenMenu && (
          <Button variant="ghost" size="icon" aria-label={t('nav:openMenu')} onClick={onOpenMenu}>
            <MenuIcon aria-hidden />
          </Button>
        )}
        <span className="text-base font-semibold">{t('common:appName')}</span>
      </div>
      <UserMenu />
    </header>
  );
}
