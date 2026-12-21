import type { Locale } from '@kvnann/gastroflow-contracts';
import { Link } from '@tanstack/react-router';
import { ChevronDownIcon, LogOutIcon, UserIcon } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAccess } from '@/features/access/use-access';
import { useChangeLocale } from '@/features/account/use-change-locale';
import { useStoreContext } from '@/features/context/use-store-context';
import { focusPageHeading } from '@/features/navigation/focus-page';
import { useSession } from '@/features/session/use-session';

const locales: Locale[] = ['de', 'en'];

export function UserMenu() {
  const { t, i18n } = useTranslation();
  const session = useSession();
  const context = useStoreContext();
  const access = useAccess();
  const { changeLocale, isPending } = useChangeLocale();
  const navigating = useRef(false);
  if (session.status !== 'authenticated') return null;
  const { firstName, lastName } = session.me;
  const current = locales.find((locale) => locale === i18n.language) ?? 'de';
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) navigating.current = false;
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button variant="ghost">
          <UserIcon aria-hidden />
          <span className="max-w-40 truncate">{`${firstName} ${lastName}`}</span>
          <span className="sr-only">{t('nav:userMenu')}</span>
          <ChevronDownIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-48"
        onCloseAutoFocus={(event) => {
          // After leaving the page through the menu, the user continues on the new page.
          if (!navigating.current) return;
          event.preventDefault();
          focusPageHeading();
        }}
      >
        <DropdownMenuLabel>{t('common:language')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={current}
          onValueChange={(value) => {
            const next = locales.find((locale) => locale === value);
            if (next && next !== current && !isPending) changeLocale(next);
          }}
        >
          {locales.map((locale) => (
            <DropdownMenuRadioItem key={locale} value={locale}>
              {t(`common:languages.${locale}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          asChild
          onSelect={() => {
            navigating.current = true;
          }}
        >
          <Link to="/account">{t('nav:account')}</Link>
        </DropdownMenuItem>
        {context && (
          <DropdownMenuItem
            asChild
            onSelect={() => {
              navigating.current = true;
            }}
          >
            <Link to="/b/$businessId/me/vacation" params={{ businessId: context.businessId }}>
              {t('app:vacation.menu')}
            </Link>
          </DropdownMenuItem>
        )}
        {context && access.isOwner && (
          <DropdownMenuItem
            asChild
            onSelect={() => {
              navigating.current = true;
            }}
          >
            <Link to="/b/$businessId/payroll-settings" params={{ businessId: context.businessId }}>
              {t('app:payroll.settingsLink')}
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() => {
            navigating.current = true;
            void session.signOut();
          }}
        >
          <LogOutIcon aria-hidden />
          {t('nav:logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
