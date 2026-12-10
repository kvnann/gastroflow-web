import { endpoints, type Me, type UpdateMeRequest } from '@kvnann/gastroflow-contracts';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { errorMessage } from '@/features/auth/auth-errors';
import { useSession } from '@/features/session/use-session';
import { api } from '@/lib/api';
import { i18n } from '@/lib/i18n';

/** Saves profile fields; resolves with the saved profile, or null when the save failed or no longer applies. */
export function useUpdateProfile(): {
  updateProfile: (body: UpdateMeRequest) => Promise<Me | null>;
  isPending: boolean;
} {
  const { t } = useTranslation();
  const { applyMe } = useSession();
  const mutation = useMutation({
    mutationFn: (body: UpdateMeRequest) => api.call(endpoints.me.update, { body }),
  });
  const updateProfile = async (body: UpdateMeRequest): Promise<Me | null> => {
    try {
      const me = await mutation.mutateAsync(body);
      // The response belongs to whoever sent it; after a sign-out or identity change it is dropped.
      if (!applyMe(me)) return null;
      if (body.locale !== undefined) await i18n.changeLanguage(me.locale);
      toast.success(t('common:saved'));
      return me;
    } catch (error) {
      toast.error(errorMessage(t, error));
      return null;
    }
  };
  return { updateProfile, isPending: mutation.isPending };
}
