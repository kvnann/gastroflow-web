import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useAccess } from '@/features/access/use-access';
import { useStoreContext } from '@/features/context/use-store-context';
import { navItems, visibleNavItems } from './nav-items';

interface NavListProps {
  collapsed: boolean;
  onNavigate?: () => void;
}

/** Nav links; when collapsed the label stays available to screen readers and as a tooltip. */
export function NavList({ collapsed, onNavigate }: NavListProps) {
  const { t } = useTranslation();
  const context = useStoreContext();
  const access = useAccess();
  if (!context) return null;
  return (
    <ul className="grid gap-1">
      {visibleNavItems(navItems, access).map((item) => {
        const label = t(item.labelKey);
        const link = (
          <Link
            {...item.link(context)}
            {...(collapsed ? { 'aria-label': label } : {})}
            {...(onNavigate ? { onClick: onNavigate } : {})}
            className={cn(
              'flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50',
              collapsed && 'justify-center px-0',
            )}
            activeProps={{ className: 'bg-accent text-accent-foreground' }}
          >
            <item.icon aria-hidden className="size-5 shrink-0" />
            <span className={cn(collapsed && 'sr-only')}>{label}</span>
          </Link>
        );
        return (
          <li key={item.id}>
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>{link}</TooltipTrigger>
                <TooltipContent side="right">{label}</TooltipContent>
              </Tooltip>
            ) : (
              link
            )}
          </li>
        );
      })}
    </ul>
  );
}
