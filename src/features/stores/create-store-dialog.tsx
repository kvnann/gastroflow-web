import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { errorMessage } from '@/features/auth/auth-errors';
import { StoreForm, type StoreFormValues } from './store-form';
import { useCreateStore } from './use-store-queries';

/** Button that opens the add-store form; the form is mounted only while open, so it starts empty. */
export function CreateStoreDialog({ businessId }: { businessId: string }) {
  const { t } = useTranslation(['stores', 'common']);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = useCreateStore(businessId);

  const submit = async ({ phone, ...values }: StoreFormValues): Promise<void> => {
    setError(null);
    try {
      await create.mutateAsync({ ...values, ...(phone ? { phone } : {}) });
      setOpen(false);
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button>{t('stores:create.title')}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('stores:create.title')}</DialogTitle>
        </DialogHeader>
        <StoreForm submitLabel={t('stores:create.submit')} error={error} onSubmit={submit} />
      </DialogContent>
    </Dialog>
  );
}
