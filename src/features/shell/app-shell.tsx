import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { TooltipProvider } from '@/components/ui/tooltip';
import { NavList } from './nav-list';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { useIsMobile } from './use-is-mobile';
import { useSidebarState } from './use-sidebar-state';

function isTextEntry(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** Topbar, sidebar (a drawer below 768 px) and the main content area. */
export function AppShell({ children }: { children?: ReactNode }) {
  const { t } = useTranslation('nav');
  const { collapsed, toggle } = useSidebarState();
  const isMobile = useIsMobile();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const openDrawer = () => {
    setDrawerOpen(true);
  };
  const closeDrawer = () => {
    setDrawerOpen(false);
  };

  useEffect(() => {
    if (isMobile) return;
    const onKeyDown = (event: KeyboardEvent) => {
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
        <Topbar {...(isMobile ? { onOpenMenu: openDrawer } : {})} />
        <div className="flex flex-1">
          {isMobile ? (
            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetContent side="left">
                <SheetTitle className="sr-only">{t('main')}</SheetTitle>
                <SheetDescription className="sr-only">{t('main')}</SheetDescription>
                <nav aria-label={t('main')} data-collapsed="false" className="p-2 pt-12">
                  <NavList collapsed={false} onNavigate={closeDrawer} />
                </nav>
              </SheetContent>
            </Sheet>
          ) : (
            <Sidebar collapsed={collapsed} onToggle={toggle} />
          )}
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
    </TooltipProvider>
  );
}
