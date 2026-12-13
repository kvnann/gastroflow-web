import { createFileRoute, Outlet } from '@tanstack/react-router';
import { requireStore } from '@/features/context/guards';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId')({
  beforeLoad: ({ context, params }) => requireStore(context, params),
  component: Outlet,
});
