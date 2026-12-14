import { useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { useGuardsReady } from '@/features/access/guards-ready';
import { CONTENT_ID, focusPageHeading } from './focus-page';

/** After every client-side route change, focuses the new page heading; the first load is left alone. */
export function useFocusOnNavigate(): void {
  const pathname = useRouterState({ select: (state) => state.resolvedLocation?.pathname });
  const guardsReady = useGuardsReady();
  const previous = useRef(pathname);
  // A change that landed while the app layout showed its spinner has no heading to focus yet.
  const waiting = useRef(false);
  useEffect(() => {
    if (pathname === undefined || previous.current === pathname) return;
    const first = previous.current === undefined;
    previous.current = pathname;
    if (first) return;
    if (document.getElementById(CONTENT_ID)) focusPageHeading();
    else waiting.current = true;
  }, [pathname]);
  useEffect(() => {
    if (!guardsReady || !waiting.current) return;
    waiting.current = false;
    focusPageHeading();
  }, [guardsReady]);
}
