import { useLocation, useNavigate } from '@tanstack/react-router';
import { ChevronDownIcon, StoreIcon } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { focusPageHeading } from '@/features/navigation/focus-page';
import { navItems } from '@/features/shell/nav-items';
import { useMemberships } from './use-memberships';
import { useStoreContext } from './use-store-context';

const STORE_PAGE = /^\/b\/[^/]+\/s\/[^/]+\/([^/]+)/;

/** Section of the page the user is on, as a path segment, or null outside store pages. */
function currentSegment(pathname: string): string | null {
  return STORE_PAGE.exec(pathname)?.[1] ?? null;
}

/**
 * Business and store of the current page. Choosing a store opens the same section there; where
 * the member cannot see that section, the route guard falls back to the store's dashboard.
 */
export function ContextSwitcher() {
  const { t } = useTranslation('stores');
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { data: memberships } = useMemberships();
  const context = useStoreContext();
  const navigating = useRef(false);
  if (!memberships || !context) return null;

  const business = memberships.find((membership) => membership.business.id === context.businessId);
  const store = business?.stores.find((candidate) => candidate.id === context.storeId);
  if (!business || !store) return null;

  const segment = currentSegment(pathname);
  const target = navItems.find((item) => item.segment !== null && item.segment === segment);
  const section = target ?? navItems[0];

  const select = (businessId: string, storeId: string): void => {
    if (businessId === context.businessId && storeId === context.storeId) return;
    navigating.current = true;
    if (section) void navigate(section.link({ businessId, storeId }));
  };

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) navigating.current = false;
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="max-w-[60vw] justify-start gap-2">
          <StoreIcon aria-hidden />
          <span className="grid min-w-0 text-left leading-tight">
            <span className="truncate text-xs text-muted-foreground">
              {business.business.displayName}
            </span>
            <span className="truncate text-sm font-medium">{store.name}</span>
          </span>
          <span className="sr-only">{t('switcher.label')}</span>
          <ChevronDownIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="min-w-56"
        onCloseAutoFocus={(event) => {
          // After switching, the user continues on the new page.
          if (!navigating.current) return;
          event.preventDefault();
          focusPageHeading();
        }}
      >
        {memberships.map((membership, index) => {
          const stores = membership.stores.filter((candidate) => candidate.status === 'active');
          if (stores.length === 0) return null;
          return (
            <DropdownMenuRadioGroup
              key={membership.business.id}
              value={membership.business.id === context.businessId ? context.storeId : ''}
              onValueChange={(storeId) => {
                select(membership.business.id, storeId);
              }}
            >
              {index > 0 ? <DropdownMenuSeparator /> : null}
              <DropdownMenuLabel>{membership.business.displayName}</DropdownMenuLabel>
              {stores.map((candidate) => (
                <DropdownMenuRadioItem key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
