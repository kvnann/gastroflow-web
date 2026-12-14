import type { Member } from '@kvnann/gastroflow-contracts';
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
import { useAddOwner, useRemoveOwner } from './use-member-queries';

/** Promote a member to owner or take ownership away; only owners see this. */
export function OwnerActions({ businessId, member }: { businessId: string; member: Member }) {
  const { t } = useTranslation(['workers', 'common', 'app']);
  const add = useAddOwner(businessId, member.id);
  const remove = useRemoveOwner(businessId, member.id);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = `${member.firstName} ${member.lastName}`;
  const promoting = !member.isOwner;
  const pending = add.isPending || remove.isPending;

  const confirm = async (): Promise<void> => {
    setError(null);
    try {
      if (promoting) await add.mutateAsync(undefined);
      else await remove.mutateAsync(undefined);
      toast.success(t(promoting ? 'workers:owners.added' : 'workers:owners.removed', { name }));
      setOpen(false);
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  };

  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {t(promoting ? 'workers:owners.make' : 'workers:owners.remove')}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(promoting ? 'workers:owners.make' : 'workers:owners.remove')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {promoting
                ? `${t('workers:owners.makeConfirm', { name })} ${t('app:workers.detail.owners.makeClears', { name })}`
                : `${t('workers:owners.removeConfirm', { name })} ${t('app:workers.detail.owners.removeKeeps', { name })}`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel asChild>
              <Button variant="outline">{t('common:cancel')}</Button>
            </AlertDialogCancel>
            <Button
              variant={promoting ? 'default' : 'destructive'}
              disabled={pending}
              onClick={() => {
                void confirm();
              }}
            >
              {t('common:confirm')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
