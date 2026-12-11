import { useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { focusPageHeading } from './focus-page';

/** After every client-side route change, focuses the new page heading; the first load is left alone. */
export function useFocusOnNavigate(): void {
  const pathname = useRouterState({ select: (state) => state.resolvedLocation?.pathname });
  const previous = useRef(pathname);
  useEffect(() => {
    if (pathname === undefined || previous.current === pathname) return;
    const first = previous.current === undefined;
    previous.current = pathname;
    if (!first) focusPageHeading();
  }, [pathname]);
}
