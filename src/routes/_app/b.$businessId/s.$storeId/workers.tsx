import { createFileRoute, Outlet } from '@tanstack/react-router';
import { requireSection } from '@/features/access/guards';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/workers')({
  beforeLoad: ({ context, params }) => requireSection(context, params, 'workers', 'view'),
  staticData: { titleKey: 'nav:workers' },
  component: Outlet,
});
