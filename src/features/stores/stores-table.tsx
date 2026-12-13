import type { Store } from '@kvnann/gastroflow-contracts';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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
import { toast } from 'sonner';
import { useArchiveStore } from './use-store-queries';

/** The business's stores; archiving asks for confirmation naming the store. */
export function StoresTable({ businessId, stores }: { businessId: string; stores: Store[] }) {
  const { t } = useTranslation(['stores', 'common']);
  const [target, setTarget] = useState<Store | null>(null);
  const [error, setError] = useState<string | null>(null);
  const archive = useArchiveStore(businessId);

  const close = (): void => {
    setTarget(null);
    setError(null);
  };

  const confirm = async (store: Store): Promise<void> => {
    setError(null);
    try {
      await archive.mutateAsync(store.id);
      toast.success(t('stores:archive.done'));
      close();
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  };

  if (stores.length === 0) return <p className="text-muted-foreground">{t('stores:empty')}</p>;

  return (
    <>
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th className="py-2 pr-4 font-medium">{t('stores:fields.name')}</th>
            <th className="py-2 pr-4 font-medium">{t('stores:fields.address')}</th>
            <th className="py-2 pr-4 font-medium">{t('stores:fields.status')}</th>
            <th className="py-2" />
          </tr>
        </thead>
        <tbody>
          {stores.map((store) => (
            <tr key={store.id} className="border-b">
              <td className="py-2 pr-4">
                <Link
                  to="/b/$businessId/s/$storeId/store-settings"
                  params={{ businessId, storeId: store.id }}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {store.name}
                </Link>
              </td>
              <td className="py-2 pr-4">
                {store.address.street}, {store.address.postalCode} {store.address.city}
              </td>
              <td className="py-2 pr-4">{t(`stores:status.${store.status}`)}</td>
              <td className="py-2 text-right">
                {store.status === 'active' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setTarget(store);
                    }}
                  >
                    {t('stores:archive.action')}
                  </Button>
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
            <AlertDialogTitle>{t('stores:archive.action')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('stores:archive.confirm', { name: target?.name ?? '' })}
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
              variant="destructive"
              disabled={archive.isPending}
              onClick={() => {
                if (target) void confirm(target);
              }}
            >
              {t('stores:archive.action')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
