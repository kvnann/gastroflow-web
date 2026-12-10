import { endpoints, type Locale } from '@kvnann/gastroflow-contracts';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { errorMessage } from '@/features/auth/auth-errors';
import { useSession } from '@/features/session/use-session';
import { api } from '@/lib/api';
import { i18n } from '@/lib/i18n';

/** Saves the language on the profile, then switches the UI; a failure keeps the current language. */
export function useChangeLocale(): { changeLocale: (locale: Locale) => void; isPending: boolean } {
  const { t } = useTranslation();
  const { applyMe } = useSession();
  const mutation = useMutation({
    mutationFn: (locale: Locale) => api.call(endpoints.me.update, { body: { locale } }),
    onSuccess: async (me) => {
      // The response belongs to whoever sent it; after a sign-out or identity change it is dropped.
      if (applyMe(me)) await i18n.changeLanguage(me.locale);
    },
    onError: (error) => {
      toast.error(errorMessage(t, error));
    },
  });
  return {
    changeLocale: (locale) => {
      mutation.mutate(locale);
    },
    isPending: mutation.isPending,
  };
}
