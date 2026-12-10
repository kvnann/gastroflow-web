import type { Locale } from '@kvnann/gastroflow-contracts';
import { useUpdateProfile } from './use-update-profile';

/** Saves the language on the profile, then switches the UI; a failure keeps the current language. */
export function useChangeLocale(): { changeLocale: (locale: Locale) => void; isPending: boolean } {
  const { updateProfile, isPending } = useUpdateProfile();
  return {
    changeLocale: (locale) => {
      void updateProfile({ locale });
    },
    isPending,
  };
}
