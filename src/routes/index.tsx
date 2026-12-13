import { createFileRoute, redirect } from '@tanstack/react-router';

// The landing needs a signed-in session; `/dashboard` sits below the app layout that provides it.
export const Route = createFileRoute('/')({
  beforeLoad: () => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- redirect() is the router's control-flow signal
    throw redirect({ to: '/dashboard' });
  },
});
