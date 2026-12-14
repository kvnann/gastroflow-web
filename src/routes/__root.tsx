import { createRootRouteWithContext, Outlet, useMatches } from '@tanstack/react-router';
import { NotFoundPage } from '@/features/auth/not-found-page';
import { useDocumentTitle } from '@/features/navigation/use-document-title';
import { useFocusOnNavigate } from '@/features/navigation/use-focus-on-navigate';
import type { RouterContext } from '@/router-context';

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFoundPage,
});

function RootLayout() {
  const titleKey = useMatches({
    select: (matches) =>
      matches.findLast((match) => match.staticData.titleKey)?.staticData.titleKey,
  });
  // Unmatched paths have no title key; the not-found page sets its own title.
  useDocumentTitle(titleKey);
  useFocusOnNavigate();
  return <Outlet />;
}
