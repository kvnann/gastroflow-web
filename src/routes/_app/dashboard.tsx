import { createFileRoute } from '@tanstack/react-router';
import { redirectToLanding } from '@/features/context/guards';

export const Route = createFileRoute('/_app/dashboard')({
  beforeLoad: ({ context }) => redirectToLanding(context),
});
