import { useDroppable } from '@dnd-kit/core';
import type { Shift } from '@kvnann/gastroflow-contracts';
import { memo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { cellKey } from './group-shifts';
import { useGridEnv } from './grid-env';
import { renderProbe } from './render-probe';
import { ShiftChip } from './shift-chip';

/** The drop target around a cell's content; re-renders with the drag context, its children do not. */
function CellShell({
  id,
  disabled,
  locked,
  children,
}: {
  id: string;
  disabled: boolean;
  locked: boolean;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      role="gridcell"
      data-cell-key={id}
      data-locked={locked || undefined}
      data-over={isOver || undefined}
      className={cn(
        'relative grid min-h-14 content-start gap-1 border-r border-b p-1 data-[over]:bg-primary/10',
        locked && 'bg-muted/50',
      )}
    >
      {children}
    </div>
  );
}

/**
 * One day of one row. Memoised on its shifts, which `groupShifts` keeps identical when nothing in
 * the cell changed, so a move re-renders exactly the source and the target cell.
 */
export const GridCell = memo(function GridCell({
  memberId,
  date,
  shifts,
  locked,
  canEdit,
}: {
  memberId: string | null;
  date: string;
  shifts: readonly Shift[];
  locked: boolean;
  canEdit: boolean;
}) {
  const { t } = useTranslation('shifts');
  const env = useGridEnv();
  const id = cellKey(memberId, date);
  renderProbe.onCell?.(id);
  const editable = canEdit && !locked;
  return (
    // Locked cells stay targets for editors so that a drop there can be refused with a message.
    <CellShell id={id} disabled={!canEdit} locked={locked}>
      {editable && (
        <button
          type="button"
          aria-label={t('grid.addShift')}
          className="absolute inset-0 cursor-pointer hover:bg-primary/5"
          onClick={() => {
            env.createShift(memberId, date);
          }}
        />
      )}
      {shifts.map((shift) => (
        <ShiftChip
          key={shift.id}
          shift={shift}
          // A shift still being created has no server id to move or open yet.
          editable={editable && !shift.id.startsWith('pending-')}
        />
      ))}
    </CellShell>
  );
});
