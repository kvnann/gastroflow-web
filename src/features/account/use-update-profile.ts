import { endpoints, type Me, type UpdateMeRequest } from '@kvnann/gastroflow-contracts';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useSession } from '@/features/session/use-session';
import { api } from '@/lib/api';
import { i18n } from '@/lib/i18n';

/** Saved, dropped because the signed-in identity changed meanwhile, or failed with an error. */
export type UpdateProfileResult =
  { status: 'saved'; me: Me } | { status: 'dropped' } | { status: 'failed'; error: unknown };

/** Saves profile fields; the caller decides how a failure is shown. */
export function useUpdateProfile(): {
  updateProfile: (body: UpdateMeRequest) => Promise<UpdateProfileResult>;
  isPending: boolean;
} {
  const { t } = useTranslation();
  const { applyMe } = useSession();
  const mutation = useMutation({
    mutationFn: (body: UpdateMeRequest) => api.call(endpoints.me.update, { body }),
  });
  const updateProfile = async (body: UpdateMeRequest): Promise<UpdateProfileResult> => {
    let me: Me;
    try {
      me = await mutation.mutateAsync(body);
    } catch (error) {
      return { status: 'failed', error };
    }
    // The response belongs to whoever sent it; after a sign-out or identity change it is dropped.
    if (!applyMe(me)) return { status: 'dropped' };
    if (body.locale !== undefined) await i18n.changeLanguage(me.locale);
    toast.success(t('common:saved'));
    return { status: 'saved', me };
  };
  return { updateProfile, isPending: mutation.isPending };
}
