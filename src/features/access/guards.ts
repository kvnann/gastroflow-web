import { ApiError } from '@kvnann/gastroflow-contracts';
import { hasAccess, type Section } from '@kvnann/gastroflow-domain';
import { notFound, redirect } from '@tanstack/react-router';
import { membershipsQuery } from '@/features/context/use-memberships';
import type { RouterContext } from '@/router-context';
import { myPermissionsQuery, toActor } from './use-access';

interface StoreParams {
  businessId: string;
  storeId: string;
}

function toDashboard(params: StoreParams): never {
  // eslint-disable-next-line @typescript-eslint/only-throw-error -- redirect() is the router's control-flow signal
  throw redirect({ to: '/b/$businessId/s/$storeId/dashboard', params, replace: true });
}

function toLanding(): never {
  // eslint-disable-next-line @typescript-eslint/only-throw-error -- redirect() is the router's control-flow signal
  throw redirect({ to: '/dashboard', replace: true });
}

/**
 * Lets a store page through only for members holding `level` on `section`; everyone else is sent
 * to the store's dashboard. Does nothing while the session is not signed in: the app layout
 * handles that and the router re-runs this guard once it is.
 */
export async function requireSection(
  context: RouterContext,
  params: StoreParams,
  section: Section,
  level: 'view' | 'edit',
): Promise<void> {
  if (context.session.status !== 'authenticated') return;
  try {
    const permissions = await context.queryClient.query({
      ...myPermissionsQuery(params.businessId, params.storeId),
      staleTime: 0,
    });
    if (!hasAccess(toActor(permissions), section, level)) toDashboard(params);
  } catch (error) {
    // A store the user cannot see answers 404 (visibility first), which the landing resolves.
    if (error instanceof ApiError && error.status === 404) toLanding();
    throw error;
  }
}

/** Lets a store page through for owners only; others are sent to the store's dashboard. */
export async function requireStoreOwner(
  context: RouterContext,
  params: StoreParams,
): Promise<void> {
  if (context.session.status !== 'authenticated') return;
  try {
    const permissions = await context.queryClient.query({
      ...myPermissionsQuery(params.businessId, params.storeId),
      staleTime: 0,
    });
    if (!permissions.isOwner) toDashboard(params);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) toLanding();
    throw error;
  }
}

/** Lets a business page through for owners of that business only. */
export async function requireBusinessOwner(
  context: RouterContext,
  params: { businessId: string },
): Promise<void> {
  if (context.session.status !== 'authenticated') return;
  const memberships = await context.queryClient.query(membershipsQuery);
  const membership = memberships.find((candidate) => candidate.business.id === params.businessId);
  if (!membership?.isOwner) toLanding();
}

/** Lets the platform area through for platform admins; everyone else gets the not-found page. */
export function requirePlatformAdmin(context: RouterContext): void {
  if (context.session.status !== 'authenticated') return;
  // eslint-disable-next-line @typescript-eslint/only-throw-error -- notFound() is the router's control-flow signal
  if (!context.session.me.isPlatformAdmin) throw notFound();
}
