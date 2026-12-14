import { DragOverlay, useDndContext } from '@dnd-kit/core';
import type { Shift } from '@kvnann/gastroflow-contracts';
import { useSyncExternalStore } from 'react';
import type { DragStore } from './drag-store';
import { ChipBody } from './shift-chip';

/**
 * The chip that follows the pointer. It is rendered as soon as the drag is active, so the
 * overlay is measured with its content; the store only adds the preview of the labor rules for
 * the cell under the pointer.
 */
export function DragLayer({
  store,
  shiftOf,
}: {
  store: DragStore;
  shiftOf: (id: string | number) => Shift | undefined;
}) {
  const { active } = useDndContext();
  const preview = useSyncExternalStore(store.subscribe, store.get);
  const shift = active ? shiftOf(active.id) : undefined;
  const violations =
    shift && preview.shift?.id === shift.id && preview.violations ? preview.violations : [];
  return (
    <DragOverlay dropAnimation={null}>
      {shift ? (
        <div
          data-drag-overlay={shift.id}
          className="grid cursor-grabbing gap-0.5 rounded border bg-card px-1.5 py-1 text-xs shadow-lg"
        >
          <ChipBody shift={shift} violations={violations} />
        </div>
      ) : null}
    </DragOverlay>
  );
}
