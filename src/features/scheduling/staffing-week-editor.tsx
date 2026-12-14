import {
  replaceStaffingRequirementsRequestSchema,
  type StaffingRequirement,
  type StaffingWindow,
} from '@kvnann/gastroflow-contracts';
import { minutesOfDay } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAccess } from '@/features/access/use-access';
import { errorMessage } from '@/features/auth/auth-errors';
import { emptyWindow, fromDraft, toDraft, type WindowDraft } from './staffing-window';
import { WindowFields } from './staffing-window-fields';
import {
  staffingRequirementsQuery,
  useReplaceStaffingRequirements,
} from './use-scheduling-queries';

const weekdays = [1, 2, 3, 4, 5, 6, 7] as const;
const dayMinutes = 1440;
const axisHours = [0, 6, 12, 18, 24] as const;

interface Item extends StaffingWindow {
  weekday: number;
}

function toItem(requirement: StaffingRequirement): Item {
  return {
    weekday: requirement.weekday,
    startTime: requirement.startTime,
    endTime: requirement.endTime,
    headcount: requirement.headcount,
    description: requirement.description,
  };
}

function windowLabel(item: StaffingWindow): string {
  const text = `${item.startTime}–${item.endTime}, ${String(item.headcount)}×`;
  return item.description ? `${text} ${item.description}` : text;
}

function WindowPopover({
  idPrefix,
  initial,
  readOnly,
  existing,
  validate,
  onApply,
  onDelete,
  trigger,
}: {
  idPrefix: string;
  initial: StaffingWindow | null;
  readOnly: boolean;
  existing: boolean;
  validate: (window: StaffingWindow) => string | null;
  onApply: (window: StaffingWindow) => void;
  onDelete: () => void;
  trigger: React.ReactNode;
}) {
  const { t } = useTranslation(['common', 'app']);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<WindowDraft>(initial ? toDraft(initial) : emptyWindow);
  const [error, setError] = useState<string | null>(null);

  const apply = () => {
    const window = fromDraft(draft);
    const problem = validate(window);
    if (problem) {
      setError(problem);
      return;
    }
    onApply(window);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraft(initial ? toDraft(initial) : emptyWindow);
          setError(null);
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent className="grid gap-3" aria-label={t('app:staffing.window')}>
        <fieldset disabled={readOnly} className="m-0 grid min-w-0 border-0 p-0">
          <WindowFields idPrefix={idPrefix} value={draft} onChange={setDraft} />
        </fieldset>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {readOnly ? null : (
            <Button type="button" size="sm" onClick={apply}>
              {t('app:staffing.apply')}
            </Button>
          )}
          {existing && !readOnly ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => {
                onDelete();
                setOpen(false);
              }}
            >
              {t('app:staffing.delete')}
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setOpen(false);
            }}
          >
            {t('common:cancel')}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Bar({
  item,
  readOnly,
  idPrefix,
  validate,
  onApply,
  onDelete,
}: {
  item: Item;
  readOnly: boolean;
  idPrefix: string;
  validate: (window: StaffingWindow) => string | null;
  onApply: (window: StaffingWindow) => void;
  onDelete: () => void;
}) {
  const start = minutesOfDay(item.startTime);
  const end = minutesOfDay(item.endTime);
  const wraps = end <= start;
  const segment = (from: number, to: number) => ({
    left: `${String((from / dayMinutes) * 100)}%`,
    width: `${String(((to - from) / dayMinutes) * 100)}%`,
  });
  return (
    <>
      <WindowPopover
        idPrefix={idPrefix}
        initial={item}
        readOnly={readOnly}
        existing
        validate={validate}
        onApply={onApply}
        onDelete={onDelete}
        trigger={
          <button
            type="button"
            aria-label={windowLabel(item)}
            style={segment(start, wraps ? dayMinutes : end)}
            className="absolute inset-y-1 truncate rounded-sm bg-primary px-1.5 text-left text-xs text-primary-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {item.headcount}× {item.description ?? ''}
          </button>
        }
      />
      {wraps && end > 0 ? (
        <div
          aria-hidden="true"
          style={segment(0, end)}
          className="absolute inset-y-1 rounded-sm bg-primary/60"
        />
      ) : null}
    </>
  );
}

function WeekEditor({
  businessId,
  storeId,
  initial,
  readOnly,
}: {
  businessId: string;
  storeId: string;
  initial: Item[];
  readOnly: boolean;
}) {
  const { t } = useTranslation(['scheduling', 'common', 'app']);
  const save = useReplaceStaffingRequirements(businessId, storeId);
  const [items, setItems] = useState<Item[]>(initial);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(items) !== JSON.stringify(initial);

  const accepted = (list: readonly Item[]) =>
    replaceStaffingRequirementsRequestSchema.safeParse({ items: list }).success;
  const validator = (weekday: number, replacing: number | null) => (window: StaffingWindow) => {
    if (!accepted([{ weekday, ...window }])) return t('app:staffing.invalid');
    const others = items.filter((_, index) => index !== replacing);
    return accepted([...others, { weekday, ...window }]) ? null : t('app:staffing.overlap');
  };

  const submit = async (): Promise<void> => {
    setError(null);
    try {
      await save.mutateAsync({ items });
      toast.success(t('app:staffing.saved'));
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  };

  return (
    <div className="grid gap-4">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('scheduling:staffing.empty')}</p>
      ) : null}
      <div className="grid gap-3">
        <div className="grid grid-cols-[7rem_1fr] gap-2" aria-hidden="true">
          <span />
          <div className="relative h-4 text-xs text-muted-foreground">
            {axisHours.map((hour) => (
              <span
                key={hour}
                className="absolute -translate-x-1/2"
                style={{ left: `${String((hour / 24) * 100)}%` }}
              >
                {String(hour).padStart(2, '0')}
              </span>
            ))}
          </div>
        </div>
        {weekdays.map((weekday) => {
          const day = t(`scheduling:weekdays.${String(weekday)}`);
          return (
            <div
              key={weekday}
              role="group"
              aria-label={day}
              className="grid grid-cols-[7rem_1fr] items-center gap-2"
            >
              <span className="text-sm font-medium">{day}</span>
              <div className="relative h-10 rounded-md border bg-muted/40">
                {items.map((item, index) =>
                  item.weekday === weekday ? (
                    <Bar
                      key={`${String(index)}-${item.startTime}-${item.endTime}`}
                      item={item}
                      readOnly={readOnly}
                      idPrefix={`w${String(weekday)}-${String(index)}`}
                      validate={validator(weekday, index)}
                      onApply={(window) => {
                        setItems((current) =>
                          current.map((entry, i) => (i === index ? { weekday, ...window } : entry)),
                        );
                      }}
                      onDelete={() => {
                        setItems((current) => current.filter((_, i) => i !== index));
                      }}
                    />
                  ) : null,
                )}
              </div>
              {readOnly ? null : (
                <>
                  <span />
                  <WindowPopover
                    idPrefix={`new-${String(weekday)}`}
                    initial={null}
                    readOnly={false}
                    existing={false}
                    validate={validator(weekday, null)}
                    onApply={(window) => {
                      setItems((current) => [...current, { weekday, ...window }]);
                    }}
                    onDelete={() => undefined}
                    trigger={
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="justify-self-start"
                      >
                        {t('scheduling:staffing.addWindow')}
                        <span className="sr-only"> {day}</span>
                      </Button>
                    }
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {readOnly ? null : (
        <Button
          type="button"
          className="justify-self-start"
          disabled={!dirty || save.isPending}
          onClick={() => void submit()}
        >
          {t('common:save')}
        </Button>
      )}
    </div>
  );
}

/** The weekly staffing needs of a store as windows on a 24-hour axis, saved as one week. */
export function StaffingWeekEditor({
  businessId,
  storeId,
}: {
  businessId: string;
  storeId: string;
}) {
  const { t } = useTranslation(['scheduling', 'common', 'stores']);
  const access = useAccess();
  const requirements = useQuery(staffingRequirementsQuery(businessId, storeId));
  const readOnly = !access.ready || !access.can('store_settings', 'edit');

  if (requirements.error) {
    return (
      <div role="alert" className="grid justify-items-start gap-2 text-sm text-destructive">
        {errorMessage(t, requirements.error)}
        <Button
          variant="outline"
          onClick={() => {
            void requirements.refetch();
          }}
        >
          {t('common:retry')}
        </Button>
      </div>
    );
  }
  if (!requirements.data) return <p className="text-muted-foreground">{t('common:loading')}</p>;

  return (
    <div className="grid gap-4">
      {readOnly && access.ready ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t('stores:edit.viewOnly')}
        </p>
      ) : null}
      <WeekEditor
        // A reloaded week replaces the draft instead of mixing with it.
        key={requirements.dataUpdatedAt}
        businessId={businessId}
        storeId={storeId}
        initial={requirements.data.map(toItem)}
        readOnly={readOnly}
      />
    </div>
  );
}
