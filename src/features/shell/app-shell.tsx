import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CONTENT_ID, focusPageHeading } from '@/features/navigation/focus-page';
import { NavList } from './nav-list';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { useIsMobile } from './use-is-mobile';
import { useSidebarState } from './use-sidebar-state';

function isTextEntry(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.getAttribute('role') === 'textbox' ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** Skip link, topbar, sidebar (a drawer below 768 px) and the main content area. */
export function AppShell({ children }: { children?: ReactNode }) {
  const { t } = useTranslation(['nav', 'app']);
  const { collapsed, toggle } = useSidebarState();
  const isMobile = useIsMobile();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const menuButton = useRef<HTMLButtonElement>(null);
  const closedByNavigation = useRef(false);

  const openDrawer = () => {
    closedByNavigation.current = false;
    setDrawerOpen(true);
  };
  const closeDrawer = () => {
    closedByNavigation.current = true;
    setDrawerOpen(false);
  };

  // Shrinking the window again must not bring back a drawer left open on desktop.
  const [wasMobile, setWasMobile] = useState(isMobile);
  if (wasMobile !== isMobile) {
    setWasMobile(isMobile);
    if (!isMobile) setDrawerOpen(false);
  }

  useEffect(() => {
    if (isMobile) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.shiftKey || event.altKey) return;
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'b') return;
      // Ctrl+B is text formatting in editable fields.
      if (isTextEntry(event.target)) return;
      event.preventDefault();
      toggle();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isMobile, toggle]);

  return (
    <TooltipProvider>
      <div className="flex min-h-svh flex-col">
        <a
          href={`#${CONTENT_ID}`}
          className="sr-only rounded-md bg-background px-3 py-2 text-sm font-medium shadow-md focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
          onClick={(event) => {
            // A hash change would go through the router; only focus needs to move.
            event.preventDefault();
            document.getElementById(CONTENT_ID)?.focus();
          }}
        >
          {t('app:skipToContent')}
        </a>
        <Topbar {...(isMobile ? { onOpenMenu: openDrawer, menuButtonRef: menuButton } : {})} />
        <div className="flex flex-1">
          {isMobile ? (
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetContent
                side="left"
                onCloseAutoFocus={(event) => {
                  // No SheetTrigger exists, so Radix would drop focus on <body>. After following
                  // a link the user continues on the page, not at the menu button.
                  event.preventDefault();
                  if (closedByNavigation.current) focusPageHeading();
                  else menuButton.current?.focus();
                }}
              >
                <SheetTitle className="sr-only">{t('nav:main')}</SheetTitle>
                <SheetDescription className="sr-only">{t('nav:main')}</SheetDescription>
                <nav aria-label={t('nav:main')} data-collapsed="false" className="p-2 pt-12">
                  <NavList collapsed={false} onNavigate={closeDrawer} />
                </nav>
              </SheetContent>
            </Sheet>
          ) : (
            <Sidebar collapsed={collapsed} onToggle={toggle} />
          )}
          <main id={CONTENT_ID} tabIndex={-1} className="min-w-0 flex-1 outline-none">
            {children}
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
