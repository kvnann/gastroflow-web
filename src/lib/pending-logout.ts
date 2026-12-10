let pending: Promise<void> | null = null;

/** Registers a logout request; its response clears the refresh cookie, so a new login must wait for it. */
export function trackLogout(request: Promise<void>): void {
  const settled = request.then(
    () => undefined,
    () => undefined,
  );
  pending = settled;
  void settled.then(() => {
    if (pending === settled) pending = null;
  });
}

/** Resolves once no logout request is in flight. */
export async function logoutSettled(): Promise<void> {
  while (pending) await pending;
}
