import { createRootRoute, Outlet } from '@tanstack/react-router';
import { NotFoundPage } from '@/features/auth/not-found-page';

export const Route = createRootRoute({
  component: Outlet,
  notFoundComponent: NotFoundPage,
});
