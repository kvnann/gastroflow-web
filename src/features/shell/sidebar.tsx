import { PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { NavList } from './nav-list';

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

/** Desktop sidebar: 240 px expanded, 64 px collapsed. */
export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const { t } = useTranslation('nav');
  const ToggleIcon = collapsed ? PanelLeftOpenIcon : PanelLeftCloseIcon;
  return (
    <aside
      className={cn(
        'sticky top-14 flex h-[calc(100svh-3.5rem)] shrink-0 flex-col justify-between border-r bg-background p-2 transition-[width] duration-150 motion-reduce:transition-none',
        collapsed ? 'w-16' : 'w-60',
      )}
    >
      <nav aria-label={t('main')} data-collapsed={collapsed}>
        <NavList collapsed={collapsed} />
      </nav>
      <Button
        variant="ghost"
        size="icon"
        className={cn(!collapsed && 'self-end')}
        aria-label={collapsed ? t('expand') : t('collapse')}
        aria-expanded={!collapsed}
        onClick={onToggle}
      >
        <ToggleIcon aria-hidden />
      </Button>
    </aside>
  );
}
