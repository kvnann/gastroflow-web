import { endpoints, type ShiftPlan } from '@kvnann/gastroflow-contracts';
import { addDays } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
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
import { errorMessage } from '@/features/auth/auth-errors';
import { api } from '@/lib/api';
import { formatMinutesAsHours } from '@/lib/time-format';
import { formatShortDate } from './plan-format';
import { publishPreviewQuery } from './publish-queries';
import { isVersionConflict } from './shift-errors';

/** Previews every draft week in view and publishes the selected ones in one call. */
export function PublishDialog({
  businessId,
  storeId,
  plans,
  open,
  onClose,
}: {
  businessId: string;
  storeId: string;
  plans: readonly ShiftPlan[];
  open: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation(['shifts', 'app', 'errors', 'common']);
  const locale = resolveLocale(i18n.language);
  const queryClient = useQueryClient();
  const [deselected, setDeselected] = useState<ReadonlySet<string>>(new Set());
  const [conflict, setConflict] = useState(false);
  const previews = useQueries({
    queries: plans.map((plan) => ({
      ...publishPreviewQuery(businessId, storeId, plan.id),
      enabled: open,
    })),
  });

  const rows = plans.map((plan, index) => ({
    plan,
    preview: previews[index]?.data,
    failed: previews[index]?.isError === true,
    selected: !deselected.has(plan.id),
  }));
  const weekLabel = (weekStart: string): string =>
    t('shifts:grid.weekLabel', {
      from: formatShortDate(weekStart, locale),
      to: formatShortDate(addDays(weekStart, 6), locale),
    });
  const selected = rows.filter((row) => row.selected);
  const blocking = selected.filter((row) => (row.preview?.hardViolationCount ?? 0) > 0);
  const hardCount = blocking.reduce((sum, row) => sum + (row.preview?.hardViolationCount ?? 0), 0);
  const ready = selected.every((row) => row.preview !== undefined);

  const publish = useMutation({
    mutationFn: (body: { plans: { id: string; version: number }[] }) =>
      api.call(endpoints.shiftPlans.publish, { params: { businessId, storeId }, body }),
    onSuccess: (result) => {
      toast.success(t('shifts:publish.success'), {
        description: result.plans.map((plan) => weekLabel(plan.weekStart)).join(', '),
      });
      void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'shifts'] });
      void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'open-shifts'] });
      void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'publish-preview'] });
      onClose();
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'publish-preview'] });
      void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'shifts'] });
      if (isVersionConflict(error)) setConflict(true);
      else toast.error(errorMessage(t, error));
    },
  });

  const scrollToFirstViolation = (): void => {
    const first = blocking[0];
    if (!first) return;
    onClose();
    document
      .querySelector(`[data-week-start="${first.plan.weekStart}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('shifts:publish.title')}</DialogTitle>
          <DialogDescription>{t('app:publish.description')}</DialogDescription>
        </DialogHeader>
        {conflict && <p role="alert">{t('app:publish.conflict')}</p>}
        <ul className="grid gap-3">
          {rows.map(({ plan, preview, failed, selected: isSelected }) => (
            <li key={plan.id} className="rounded-md border p-3" data-plan-id={plan.id}>
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={(event) => {
                    setDeselected((current) => {
                      const next = new Set(current);
                      if (event.target.checked) next.delete(plan.id);
                      else next.add(plan.id);
                      return next;
                    });
                  }}
                />
                {weekLabel(plan.weekStart)}
              </label>
              {failed && <p role="alert">{t('app:publish.previewError')}</p>}
              {!preview && !failed && (
                <p className="text-sm text-muted-foreground">{t('common:loading')}</p>
              )}
              {preview && (
                <div className="mt-2 grid gap-1 text-sm">
                  <p>
                    {t('app:publish.counts', {
                      shifts: preview.shiftCount,
                      open: preview.openShiftCount,
                      hours: formatMinutesAsHours(preview.workMinutes, locale),
                    })}
                  </p>
                  <p>
                    <span
                      className={
                        preview.hardViolationCount > 0 ? 'font-medium text-destructive' : ''
                      }
                    >
                      {t('app:publish.hard', { count: preview.hardViolationCount })}
                    </span>
                    {', '}
                    {t('app:publish.soft', { count: preview.softViolationCount })}
                  </p>
                  {preview.members.length > 0 && (
                    <details>
                      <summary className="cursor-pointer">{t('app:publish.perMember')}</summary>
                      <ul className="mt-1 grid gap-0.5">
                        {preview.members.map((member) => (
                          <li key={member.memberId} className="flex justify-between gap-3">
                            <span>
                              {member.firstName} {member.lastName}
                            </span>
                            <span>{formatMinutesAsHours(member.workMinutes, locale)}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
        {blocking.length > 0 && (
          <p className="text-sm">
            {t('shifts:publish.blocked')}{' '}
            <button
              type="button"
              className="font-medium underline"
              onClick={scrollToFirstViolation}
            >
              {t('app:publish.resolve', { count: hardCount })}
            </button>
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common:cancel')}
          </Button>
          <Button
            type="button"
            disabled={selected.length === 0 || !ready || blocking.length > 0 || publish.isPending}
            onClick={() => {
              setConflict(false);
              publish.mutate({
                plans: selected.flatMap((row) =>
                  row.preview ? [{ id: row.plan.id, version: row.preview.plan.version }] : [],
                ),
              });
            }}
          >
            {t('shifts:publish.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
