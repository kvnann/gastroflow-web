import { useDraggable } from '@dnd-kit/core';
import type { Shift } from '@kvnann/gastroflow-contracts';
import { shiftInterval, type LaborViolation } from '@kvnann/gastroflow-domain';
import { StickyNote, Users } from 'lucide-react';
import { memo, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMinutesAsHours, formatShiftTimes } from '@/lib/time-format';
import { cn } from '@/lib/utils';
import { useGridEnv } from './grid-env';
import { ViolationBadge } from './violation-badge';

const chipClass =
  'relative z-10 grid gap-0.5 rounded border bg-card px-1.5 py-1 text-left text-xs shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** The content of a chip; also what the drag overlay shows. `violations` overrides the shift's own. */
export const ChipBody = memo(function ChipBody({
  shift,
  violations,
}: {
  shift: Shift;
  violations?: readonly LaborViolation[];
}) {
  const { t } = useTranslation(['app']);
  const { timeZone, locale } = useGridEnv();
  const interval = shiftInterval(shift, timeZone);
  const worked = interval ? Math.max(0, interval.minutes - shift.plannedBreakMinutes) : null;
  return (
    <>
      <span className="flex items-center justify-between gap-1">
        <span className="font-medium">{formatShiftTimes(shift)}</span>
        <ViolationBadge violations={violations ?? shift.violations} />
      </span>
      <span className="flex items-center gap-1.5 text-muted-foreground">
        {worked !== null && <span>{formatMinutesAsHours(worked, locale)}</span>}
        {shift.plannedBreakMinutes > 0 && (
          <span>{t('app:shiftPlan.breakShort', { minutes: shift.plannedBreakMinutes })}</span>
        )}
        {shift.description !== null && (
          <StickyNote aria-label={t('app:shiftPlan.hasNote')} role="img" className="size-3" />
        )}
        {shift.pendingClaimCount > 0 && (
          <span
            className="inline-flex items-center gap-0.5"
            title={t('app:shiftPlan.pendingClaims', { count: shift.pendingClaimCount })}
          >
            <Users aria-hidden className="size-3" />
            {shift.pendingClaimCount}
            <span className="sr-only">
              {t('app:shiftPlan.pendingClaims', { count: shift.pendingClaimCount })}
            </span>
          </span>
        )}
      </span>
    </>
  );
});

type Listener = (event: KeyboardEvent<HTMLElement>) => void;

function EditableChip({ shift, children }: { shift: Shift; children: React.ReactNode }) {
  const env = useGridEnv();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: shift.id });
  const onSensorKeyDown = listeners?.onKeyDown as Listener | undefined;
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      data-shift-id={shift.id}
      data-published={shift.published}
      className={cn(
        chipClass,
        'cursor-grab touch-none',
        shift.published ? '' : 'border-dashed',
        isDragging && 'opacity-40',
      )}
      onClick={() => {
        env.openShift(shift.id);
      }}
      onKeyDown={(event) => {
        // Enter opens the editor; the keyboard sensor takes Space for moving.
        if (event.key === 'Enter' && event.target === event.currentTarget) {
          event.preventDefault();
          env.openShift(shift.id);
          return;
        }
        onSensorKeyDown?.(event);
      }}
    >
      {children}
    </div>
  );
}

/**
 * A shift in a day cell. Editable chips are draggable and open the editor; others only show the
 * shift. The body is created here, so drag-state changes re-render the thin draggable wrapper only.
 */
export const ShiftChip = memo(function ShiftChip({
  shift,
  editable,
}: {
  shift: Shift;
  editable: boolean;
}) {
  const body = <ChipBody shift={shift} />;
  if (!editable) {
    return (
      <div data-shift-id={shift.id} data-published={shift.published} className={chipClass}>
        {body}
      </div>
    );
  }
  return <EditableChip shift={shift}>{body}</EditableChip>;
});
