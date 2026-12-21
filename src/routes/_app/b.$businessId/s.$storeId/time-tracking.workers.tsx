import { createFileRoute, Outlet } from '@tanstack/react-router';

// Layout only: the list is the index route and `$memberId` renders inside this outlet.
export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/time-tracking/workers')({
  staticData: { titleKey: 'nav:timeTracking' },
  component: Outlet,
});
