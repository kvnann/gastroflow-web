/** Longest a login waits for a logout response; a hung request must not lock the user out. */
export const LOGOUT_WAIT_MS = 5000;

const pending = new Set<Promise<void>>();

/** Registers a logout request; its response clears the refresh cookie, so a new login must wait for it. */
export function trackLogout(request: Promise<void>): void {
  const settled = request.then(
    () => undefined,
    () => undefined,
  );
  pending.add(settled);
  void settled.then(() => {
    pending.delete(settled);
  });
}

/** Resolves once every logout request in flight has settled, or after `LOGOUT_WAIT_MS`. */
export async function logoutSettled(): Promise<void> {
  if (pending.size === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      // Given up on: later logins must not pay the wait again for the same hung request.
      pending.clear();
      resolve();
    }, LOGOUT_WAIT_MS);
  });
  try {
    await Promise.race([Promise.all([...pending]).then(() => undefined), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
