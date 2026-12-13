import { createFileRoute, Outlet } from '@tanstack/react-router';
import { requireBusiness } from '@/features/context/guards';

export const Route = createFileRoute('/_app/b/$businessId')({
  beforeLoad: ({ context, params }) => requireBusiness(context, params),
  component: Outlet,
});
