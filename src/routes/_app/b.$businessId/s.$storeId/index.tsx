import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/')({
  beforeLoad: ({ params }) => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- redirect() is the router's control-flow signal
    throw redirect({ to: '/b/$businessId/s/$storeId/dashboard', params, replace: true });
  },
});
