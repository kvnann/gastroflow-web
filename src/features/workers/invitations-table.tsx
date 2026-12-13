import type { Invitation } from '@kvnann/gastroflow-contracts';
import { ApiError } from '@kvnann/gastroflow-contracts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/features/auth/auth-errors';
import { useMemberships } from '@/features/context/use-memberships';
import { invitationsQuery, useResendInvitation, useRevokeInvitation } from './use-worker-queries';

/** Invitations the user may see; pending ones can be sent again or revoked by those who may edit workers. */
export function InvitationsTable({
  businessId,
  canEdit,
}: {
  businessId: string;
  canEdit: boolean;
}) {
  const { t, i18n } = useTranslation(['invitations', 'workers', 'app', 'common']);
  const { data, error, refetch } = useQuery(invitationsQuery(businessId));
  const { data: memberships } = useMemberships();
  const resend = useResendInvitation(businessId);
  const revoke = useRevokeInvitation(businessId);
  const [target, setTarget] = useState<Invitation | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);

  const storeNames = new Map(
    memberships
      ?.find((membership) => membership.business.id === businessId)
      ?.stores.map((store) => [store.id, store.name]) ?? [],
  );
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' });

  const resendOne = async (invitation: Invitation): Promise<void> => {
    setRowError(null);
    try {
      await resend.mutateAsync(invitation.id);
      toast.success(t('app:workers.invitations.resent'));
    } catch (caught) {
      const message =
        caught instanceof ApiError && caught.code === 'RATE_LIMITED'
          ? t('app:workers.invitations.resendRateLimited')
          : errorMessage(t, caught);
      setRowError({ id: invitation.id, message });
    }
  };

  const close = (): void => {
    setTarget(null);
    setDialogError(null);
  };

  const revokeOne = async (invitation: Invitation): Promise<void> => {
    setDialogError(null);
    try {
      await revoke.mutateAsync(invitation.id);
      toast.success(t('invitations:revoked'));
      close();
    } catch (caught) {
      setDialogError(errorMessage(t, caught));
    }
  };

  if (error) {
    return (
      <div role="alert" className="grid justify-items-start gap-2 text-sm text-destructive">
        {errorMessage(t, error)}
        <Button
          variant="outline"
          onClick={() => {
            void refetch();
          }}
        >
          {t('common:retry')}
        </Button>
      </div>
    );
  }
  if (!data) return <p className="text-muted-foreground">{t('common:loading')}</p>;
  if (data.length === 0) return <p className="text-muted-foreground">{t('invitations:empty')}</p>;

  return (
    <>
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th className="py-2 pr-4 font-medium">{t('app:workers.invitations.name')}</th>
            <th className="py-2 pr-4 font-medium">{t('invitations:fields.stores')}</th>
            <th className="py-2 pr-4 font-medium">{t('invitations:fields.status')}</th>
            <th className="py-2 pr-4 font-medium">{t('invitations:fields.expiresAt')}</th>
            <th className="py-2 pr-4 font-medium">{t('invitations:fields.invitedBy')}</th>
            <th className="py-2">
              <span className="sr-only">{t('app:workers.invitations.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {data.map((invitation) => (
            <tr key={invitation.id} className="border-b align-top">
              <td className="py-2 pr-4">
                <div className="font-medium">
                  {invitation.firstName} {invitation.lastName}
                </div>
                <div className="text-xs text-muted-foreground">{invitation.email}</div>
              </td>
              <td className="py-2 pr-4">
                {invitation.stores.map((entry) => (
                  <div key={entry.storeId}>
                    {storeNames.get(entry.storeId) ?? '–'}, {t(`workers:roles.${entry.role}`)}
                  </div>
                ))}
              </td>
              <td className="py-2 pr-4">{t(`invitations:status.${invitation.status}`)}</td>
              <td className="py-2 pr-4">{date.format(new Date(invitation.expiresAt))}</td>
              <td className="py-2 pr-4">{invitation.invitedBy.name}</td>
              <td className="py-2 text-right">
                {canEdit && (invitation.status === 'pending' || invitation.status === 'expired') ? (
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={resend.isPending}
                      onClick={() => {
                        void resendOne(invitation);
                      }}
                    >
                      {t('invitations:actions.resend')}
                    </Button>
                    {invitation.status === 'pending' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setTarget(invitation);
                        }}
                      >
                        {t('invitations:actions.revoke')}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                {rowError?.id === invitation.id ? (
                  <p role="alert" className="mt-1 text-xs text-destructive">
                    {rowError.message}
                  </p>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <AlertDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('invitations:actions.revoke')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('app:workers.invitations.revokeConfirm', { email: target?.email ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {dialogError ? (
            <p role="alert" className="text-sm text-destructive">
              {dialogError}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel asChild>
              <Button variant="outline">{t('common:cancel')}</Button>
            </AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={revoke.isPending}
              onClick={() => {
                if (target) void revokeOne(target);
              }}
            >
              {t('invitations:actions.revoke')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
