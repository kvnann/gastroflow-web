import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Toaster } from '@/components/ui/sonner';
import { RealtimeProvider } from '@/features/realtime/realtime-provider';
import { SessionProvider } from '@/features/session/session-provider';
import { i18n } from '@/lib/i18n';

export function AppProviders({
  children,
  queryClient,
}: {
  children: ReactNode;
  queryClient?: QueryClient;
}) {
  const [fallbackClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient ?? fallbackClient}>
      <I18nextProvider i18n={i18n}>
        <SessionProvider>
          <RealtimeProvider>
            {children}
            <Toaster />
          </RealtimeProvider>
        </SessionProvider>
      </I18nextProvider>
    </QueryClientProvider>
  );
}
