import type { KioskDevice } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAccess } from '@/features/access/use-access';
import { errorMessage } from '@/features/auth/auth-errors';
import { storeQuery } from '@/features/stores/use-store-queries';
import { formatDateTime } from './format';
import { PairingDialog } from './pairing-dialog';
import { useKioskDevices, useRevokeDevice } from './use-time-tracking-queries';

/** The store's tablets; pairing and revoking need `time_tracking: edit`. */
export function DevicesTable({ businessId, storeId }: { businessId: string; storeId: string }) {
  const { t, i18n } = useTranslation(['timeTracking', 'app', 'common']);
  const locale = resolveLocale(i18n.language);
  const access = useAccess();
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const { data, isError } = useKioskDevices(businessId, storeId);
  const revoke = useRevokeDevice(businessId, storeId);
  const [target, setTarget] = useState<KioskDevice | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const canEdit = access.ready && access.can('time_tracking', 'edit');
  if (isError) return <p role="alert">{t('app:timeTracking.loadError')}</p>;
  if (!data || !store) return <p className="text-muted-foreground">{t('common:loading')}</p>;

  const when = (instant: string | null): string =>
    instant ? formatDateTime(instant, locale, store.timezone) : '–';
  const closeRevoke = (): void => {
    setTarget(null);
    setFailure(null);
  };
  const confirm = async (device: KioskDevice): Promise<void> => {
    setFailure(null);
    try {
      await revoke.mutateAsync(device.id);
      toast.success(t('timeTracking:devices.revoked'));
      closeRevoke();
    } catch (caught) {
      setFailure(errorMessage(t, caught));
    }
  };

  return (
    <div className="grid gap-4">
      {canEdit && (
        <div>
          <PairingDialog businessId={businessId} storeId={storeId} />
        </div>
      )}
      {data.length === 0 ? (
        <p className="text-muted-foreground">{t('timeTracking:devices.empty')}</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-muted-foreground">
            <tr>
              <th className="p-2 font-medium">{t('timeTracking:devices.name')}</th>
              <th className="p-2 font-medium">{t('app:timeTracking.devices.status')}</th>
              <th className="p-2 font-medium">{t('timeTracking:devices.pairedAt')}</th>
              <th className="p-2 font-medium">{t('timeTracking:devices.lastSeen')}</th>
              <th className="p-2 font-medium">
                <span className="sr-only">{t('app:timeTracking.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.map((device) => (
              <tr key={device.id}>
                <td className="p-2 font-medium">{device.name}</td>
                <td className="p-2">{t(`timeTracking:devices.status.${device.status}`)}</td>
                <td className="p-2">{when(device.pairedAt)}</td>
                <td className="p-2">{when(device.lastSeenAt)}</td>
                <td className="p-2 text-right">
                  {canEdit && device.status !== 'revoked' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setTarget(device);
                      }}
                    >
                      {t('timeTracking:devices.revoke')}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Dialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) closeRevoke();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('timeTracking:devices.revoke')}</DialogTitle>
            <DialogDescription>
              {target && t('timeTracking:devices.revokeConfirm', { name: target.name })}
            </DialogDescription>
          </DialogHeader>
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closeRevoke}>
              {t('common:cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={revoke.isPending}
              onClick={() => {
                if (target) void confirm(target);
              }}
            >
              {t('timeTracking:devices.revoke')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
