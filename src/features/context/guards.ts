import { redirect } from '@tanstack/react-router';
import type { RouterContext } from '@/router-context';
import {
  readLastContext,
  resolveContext,
  writeLastContext,
  type StoreContext,
} from './resolve-context';
import { readPendingInvite } from '@/features/invitations/pending-invite';
import { myPermissionsQuery } from '@/features/access/use-access';
import { membershipsQuery } from './use-memberships';

/**
 * Sends a signed-in user to the dashboard of their last valid store, or to onboarding when they
 * have no store yet. Does nothing before the session is known; the router re-runs it then.
 */
export async function redirectToLanding(context: RouterContext): Promise<void> {
  if (context.session.status !== 'authenticated') return;
  // An invitation opened before sign-up or sign-in is finished first (the verify-email detour loses the redirect).
  const pendingInvite = readPendingInvite();
  if (pendingInvite !== null) {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- redirect() is the router's control-flow signal
    throw redirect({ to: '/invite', search: { token: pendingInvite }, replace: true });
  }
  const memberships = await context.queryClient.query(membershipsQuery);
  const target = resolveContext(memberships, readLastContext());
  // eslint-disable-next-line @typescript-eslint/only-throw-error -- redirect() is the router's control-flow signal
  throw target
    ? redirect({ to: '/b/$businessId/s/$storeId/dashboard', params: target, replace: true })
    : redirect({ to: '/onboarding', replace: true });
}

/** Requires the user to belong to the business of the URL; otherwise the landing decides. */
export async function requireBusiness(
  context: RouterContext,
  params: { businessId: string },
): Promise<void> {
  if (context.session.status !== 'authenticated') return;
  const memberships = await context.queryClient.query(membershipsQuery);
  if (!memberships.some((membership) => membership.business.id === params.businessId)) {
    await redirectToLanding(context);
  }
}

/** Requires a store of the URL the user belongs to, and remembers it as the last context. */
export async function requireStore(context: RouterContext, params: StoreContext): Promise<void> {
  if (context.session.status !== 'authenticated') return;
  const memberships = await context.queryClient.query(membershipsQuery);
  const store = memberships
    .find((membership) => membership.business.id === params.businessId)
    ?.stores.find((candidate) => candidate.id === params.storeId);
  if (!store) {
    await redirectToLanding(context);
    return;
  }
  if (store.status === 'active') writeLastContext(params);
  // Warms the permissions the navigation and the section guards need; a failure surfaces where they are used.
  await context.queryClient
    .query(myPermissionsQuery(params.businessId, params.storeId))
    .catch(() => undefined);
}
