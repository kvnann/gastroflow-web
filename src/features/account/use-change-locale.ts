import type { Locale } from '@kvnann/gastroflow-contracts';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { errorMessage } from '@/features/auth/auth-errors';
import { useUpdateProfile } from './use-update-profile';

/** Saves the language on the profile, then switches the UI; a failure keeps the current language. */
export function useChangeLocale(): { changeLocale: (locale: Locale) => void; isPending: boolean } {
  const { t } = useTranslation();
  const { updateProfile, isPending } = useUpdateProfile();
  return {
    changeLocale: (locale) => {
      void updateProfile({ locale }).then((result) => {
        // The menu that started the change has closed, so there is no form to show it in.
        if (result.status === 'failed') toast.error(errorMessage(t, result.error));
      });
    },
    isPending,
  };
}
