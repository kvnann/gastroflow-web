import { endpoints } from '@kvnann/gastroflow-contracts';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/features/auth/auth-errors';
import { api } from '@/lib/api';

/** Shown while the email address is unverified; offers to send the verification mail again. */
export function VerifyEmailNotice({ message }: { message?: string }) {
  const { t } = useTranslation();
  const resend = useMutation({
    mutationFn: () => api.call(endpoints.auth.resendVerification),
    onSuccess: () => {
      toast.success(t('auth:verify.resent'));
    },
  });
  return (
    <div className="grid max-w-md gap-2 rounded-md border p-3 text-sm">
      <p>{message ?? t('auth:verify.notVerified')}</p>
      {resend.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(t, resend.error)}
        </p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        className="justify-self-start"
        disabled={resend.isPending}
        onClick={() => {
          resend.mutate();
        }}
      >
        {t('auth:verify.resend')}
      </Button>
    </div>
  );
}
