import { createFileRoute, Outlet } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/availability/$requestId')({
  staticData: { titleKey: 'nav:availability' },
  component: Outlet,
});
