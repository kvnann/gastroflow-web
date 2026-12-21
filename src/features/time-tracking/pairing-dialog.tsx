import type { PairingCode } from '@kvnann/gastroflow-contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/features/auth/auth-errors';
import { storeQuery } from '@/features/stores/use-store-queries';
import { formatClock } from './format';
import { formatCountdown, formatPairingCode, remainingSeconds } from './pairing-countdown';
import {
  kioskDevicesQuery,
  useCreatePairingCode,
  useKioskDevices,
} from './use-time-tracking-queries';

/** A device that is paired shows up as active in the list; polled while the code is on screen. */
const pollMs = 5000;

function PairingCodeView({
  businessId,
  storeId,
  pairing,
  onDone,
}: {
  businessId: string;
  storeId: string;
  pairing: PairingCode;
  onDone: () => void;
}) {
  const { t } = useTranslation(['timeTracking', 'app']);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const [now, setNow] = useState(() => new Date());
  const devices = useKioskDevices(businessId, storeId, { refetchInterval: pollMs });
  const remaining = remainingSeconds(pairing.expiresAt, now);
  const paired = devices.data?.some(
    (device) => device.id === pairing.deviceId && device.status === 'active',
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (remaining === 0 || paired) onDone();
  }, [remaining, paired, onDone]);

  return (
    <div className="grid gap-3 text-center">
      <p className="text-sm text-muted-foreground">{t('app:timeTracking.devices.instruction')}</p>
      <p
        aria-label={t('timeTracking:devices.pairingCode')}
        className="font-mono text-5xl font-semibold tracking-widest"
      >
        {formatPairingCode(pairing.code)}
      </p>
      <p className="text-sm text-muted-foreground">
        {store &&
          t('timeTracking:devices.pairingCodeValid', {
            time: formatClock(pairing.expiresAt, store.timezone),
          })}{' '}
        · <span role="timer">{formatCountdown(remaining)}</span>
      </p>
    </div>
  );
}

/** Creates a pairing code for a new tablet; the code lives only in this dialog. */
export function PairingDialog({ businessId, storeId }: { businessId: string; storeId: string }) {
  const { t } = useTranslation(['timeTracking', 'app', 'common']);
  const create = useCreatePairingCode(businessId, storeId);
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const close = (): void => {
    void queryClient.invalidateQueries({
      queryKey: kioskDevicesQuery(businessId, storeId).queryKey,
    });
    setOpen(false);
    setPairing(null);
    setName('');
    setFailure(null);
    create.reset();
  };
  const submit = async (): Promise<void> => {
    setFailure(null);
    try {
      setPairing(await create.mutateAsync(name.trim()));
    } catch (caught) {
      setFailure(errorMessage(t, caught));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setOpen(true);
        else close();
      }}
    >
      <DialogTrigger asChild>
        <Button type="button">
          <Plus aria-hidden />
          {t('timeTracking:devices.add')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('timeTracking:devices.add')}</DialogTitle>
          <DialogDescription>{t('timeTracking:devices.pairingCode')}</DialogDescription>
        </DialogHeader>
        {pairing ? (
          <PairingCodeView
            businessId={businessId}
            storeId={storeId}
            pairing={pairing}
            onDone={close}
          />
        ) : (
          <form
            className="grid gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim() !== '') void submit();
            }}
          >
            <div className="grid gap-2">
              <Label htmlFor="device-name">{t('timeTracking:devices.name')}</Label>
              <Input
                id="device-name"
                value={name}
                maxLength={60}
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
            </div>
            {failure && (
              <p role="alert" className="text-sm text-destructive">
                {failure}
              </p>
            )}
            <DialogFooter>
              <Button type="submit" disabled={name.trim() === '' || create.isPending}>
                {t('app:timeTracking.devices.createCode')}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
