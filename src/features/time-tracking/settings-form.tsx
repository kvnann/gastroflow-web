import { putTimeTrackingSettingsRequestSchema } from '@kvnann/gastroflow-contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAccess } from '@/features/access/use-access';
import { formatDuration } from './format';
import { selectClass, timeErrorText } from './time-errors';
import { useSaveTimeTrackingSettings, useTimeTrackingSettings } from './use-time-tracking-queries';

// 30 minutes to 12 hours in 15-minute steps, the contract's range.
const graceOptions = Array.from({ length: 47 }, (_, index) => 30 + index * 15);

function Form({
  businessId,
  storeId,
  initial,
}: {
  businessId: string;
  storeId: string;
  initial: { missingClockOutGraceMinutes: number; punctualityToleranceMinutes: number };
}) {
  const { t } = useTranslation(['timeTracking', 'app']);
  const access = useAccess();
  const settings = useTimeTrackingSettings(businessId, storeId);
  const save = useSaveTimeTrackingSettings(businessId, storeId);
  const [grace, setGrace] = useState(String(initial.missingClockOutGraceMinutes));
  const [tolerance, setTolerance] = useState(String(initial.punctualityToleranceMinutes));
  const [error, setError] = useState<string | null>(null);
  const [toleranceError, setToleranceError] = useState(false);
  const readOnly = !access.ready || !access.can('time_tracking', 'edit');

  const submit = async (): Promise<void> => {
    setError(null);
    const body = {
      missingClockOutGraceMinutes: Number(grace),
      punctualityToleranceMinutes: tolerance.trim() === '' ? Number.NaN : Number(tolerance),
      // Read at submit time: after a conflict the refetched version is used by the retry.
      version: settings.data?.version ?? 0,
    };
    const parsed = putTimeTrackingSettingsRequestSchema.safeParse(body);
    setToleranceError(
      !parsed.success &&
        parsed.error.issues.some((issue) => issue.path[0] === 'punctualityToleranceMinutes'),
    );
    if (!parsed.success) return;
    try {
      await save.mutateAsync(parsed.data);
      toast.success(t('timeTracking:settings.saved'));
    } catch (caught) {
      setError(timeErrorText(t, caught));
      // The entered values stay; only the version moves on, through the refetch.
      void settings.refetch();
    }
  };

  return (
    <form
      className="grid max-w-md gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {readOnly && access.ready && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('stores:edit.viewOnly')}
        </p>
      )}
      <div className="grid gap-1">
        <Label htmlFor="tt-grace">{t('timeTracking:settings.missingClockOutGrace')}</Label>
        <select
          id="tt-grace"
          className={selectClass}
          value={grace}
          disabled={readOnly}
          onChange={(event) => {
            setGrace(event.target.value);
          }}
        >
          {graceOptions.map((minutes) => (
            <option key={minutes} value={minutes}>
              {formatDuration(minutes)}
            </option>
          ))}
        </select>
        <p className="text-sm text-muted-foreground">
          {t('timeTracking:settings.missingClockOutGraceHint')}
        </p>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="tt-tolerance">{t('timeTracking:settings.punctualityTolerance')}</Label>
        <Input
          id="tt-tolerance"
          type="number"
          inputMode="numeric"
          min={0}
          max={30}
          step={1}
          value={tolerance}
          disabled={readOnly}
          aria-invalid={toleranceError}
          onChange={(event) => {
            setTolerance(event.target.value);
          }}
        />
        <p className="text-sm text-muted-foreground">
          {t('timeTracking:settings.punctualityToleranceHint')}
        </p>
        {toleranceError && (
          <p role="alert" className="text-sm text-destructive">
            {t('app:timeTracking.settings.toleranceInvalid')}
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!readOnly && (
        <div>
          <Button type="submit" disabled={save.isPending}>
            {t('common:save')}
          </Button>
        </div>
      )}
    </form>
  );
}

/** The store's time tracking settings: wait before a missing clock-out is reported, punctuality tolerance. */
export function SettingsForm({ businessId, storeId }: { businessId: string; storeId: string }) {
  const { t } = useTranslation(['app', 'common']);
  const { data, isError } = useTimeTrackingSettings(businessId, storeId);
  if (isError) return <p role="alert">{t('app:timeTracking.loadError')}</p>;
  if (!data) return <p className="text-muted-foreground">{t('common:loading')}</p>;
  return <Form businessId={businessId} storeId={storeId} initial={data} />;
}
