import { suspendBusinessRequestSchema, type PlatformBusiness } from '@kvnann/gastroflow-contracts';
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
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/features/auth/auth-errors';
import { useSuspendBusiness } from './use-platform-queries';

/** Suspends a business; the reason is mandatory because it is kept in the audit trail. */
export function SuspendDialog({ business }: { business: PlatformBusiness }) {
  const { t } = useTranslation(['platform', 'common', 'app']);
  const suspend = useSuspendBusiness();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    const parsed = suspendBusinessRequestSchema.safeParse({ reason: reason.trim() });
    if (!parsed.success || parsed.data.reason === '') {
      setError(t('app:platform.reasonRequired'));
      return;
    }
    setError(null);
    try {
      await suspend.mutateAsync({ businessId: business.id, body: parsed.data });
      toast.success(t('platform:suspend.done'));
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
        setReason('');
        setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {t('platform:suspend.action')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('platform:suspend.action')}</DialogTitle>
          <DialogDescription>{business.displayName}</DialogDescription>
        </DialogHeader>
        <p className="text-sm">{t('platform:suspend.confirm')}</p>
        <div className="grid gap-2">
          <Label htmlFor={`suspend-reason-${business.id}`}>{t('platform:suspend.reason')}</Label>
          <Input
            id={`suspend-reason-${business.id}`}
            value={reason}
            aria-invalid={error !== null}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              setOpen(false);
            }}
          >
            {t('common:cancel')}
          </Button>
          <Button variant="destructive" disabled={suspend.isPending} onClick={() => void submit()}>
            {t('platform:suspend.action')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
