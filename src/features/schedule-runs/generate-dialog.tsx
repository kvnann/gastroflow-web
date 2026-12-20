import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { availabilityRequestsQuery } from '@/features/availability/use-availability-queries';
import { errorMessage } from '@/features/auth/auth-errors';
import { formatShortDate } from '@/features/shifts/plan-format';
import { formatMinutesAsHours } from '@/lib/time-format';
import { useScheduleRunWrites } from './use-schedule-runs';

const selectClass =
  'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30';
const overtimeSteps = Array.from({ length: 41 }, (_, index) => index * 15);

/** Starts a generation from a closed availability request; the server's refusals show inline. */
export function GenerateDialog({
  businessId,
  storeId,
  open,
  onClose,
  onStarted,
}: {
  businessId: string;
  storeId: string;
  open: boolean;
  onClose: () => void;
  onStarted: (runId: string) => void;
}) {
  const { t, i18n } = useTranslation(['scheduler', 'app', 'availability', 'common']);
  const locale = resolveLocale(i18n.language);
  const { data: requests } = useQuery({
    ...availabilityRequestsQuery(businessId, storeId, 'closed'),
    enabled: open,
  });
  const { create } = useScheduleRunWrites(businessId, storeId);
  const [chosen, setChosen] = useState('');
  const [replace, setReplace] = useState(false);
  const [overtime, setOvertime] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const sorted = [...(requests ?? [])].sort((a, b) => b.from.localeCompare(a.from));
  const requestId = chosen || (sorted[0]?.id ?? '');

  const submit = async (): Promise<void> => {
    setFailure(null);
    try {
      const run = await create.mutateAsync({
        availabilityRequestId: requestId,
        replaceDraftShifts: replace,
        overtimeMinutesPerWeek: overtime,
      });
      onStarted(run.id);
      onClose();
    } catch (caught) {
      setFailure(errorMessage(t, caught));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('scheduler:generate.title')}</DialogTitle>
            <DialogDescription>{t('app:scheduler.description')}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="generate-request">{t('scheduler:generate.availabilityRequest')}</Label>
            <select
              id="generate-request"
              className={selectClass}
              value={requestId}
              onChange={(event) => {
                setChosen(event.target.value);
              }}
            >
              {sorted.map((request) => (
                <option key={request.id} value={request.id}>
                  {formatShortDate(request.from, locale)} – {formatShortDate(request.to, locale)}
                </option>
              ))}
            </select>
            {requests?.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('app:scheduler.noClosedRequest')}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              id="generate-replace"
              type="checkbox"
              checked={replace}
              onChange={(event) => {
                setReplace(event.target.checked);
              }}
            />
            <Label htmlFor="generate-replace">{t('scheduler:generate.replaceDrafts')}</Label>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="generate-overtime">{t('app:scheduler.overtime')}</Label>
            <select
              id="generate-overtime"
              className={selectClass}
              value={overtime}
              onChange={(event) => {
                setOvertime(Number(event.target.value));
              }}
            >
              {overtimeSteps.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {formatMinutesAsHours(minutes, locale)}
                </option>
              ))}
            </select>
          </div>
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common:cancel')}
            </Button>
            <Button type="submit" disabled={create.isPending || requestId === ''}>
              {t('scheduler:generate.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
