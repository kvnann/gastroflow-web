import type { Shift } from '@kvnann/gastroflow-contracts';
import type { LaborViolation } from '@kvnann/gastroflow-domain';

export interface DragState {
  shift: Shift | null;
  /** Domain-rule preview for the cell under the pointer; null while there is none. */
  violations: LaborViolation[] | null;
}

export interface DragStore {
  get: () => DragState;
  set: (next: DragState) => void;
  subscribe: (listener: () => void) => () => void;
}

const idle: DragState = { shift: null, violations: null };

/** Drag state outside React state: only the overlay subscribes, so the grid does not re-render while dragging. */
export function createDragStore(): DragStore {
  let state = idle;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (next) => {
      state = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const idleDrag = idle;
