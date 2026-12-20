import {
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
} from '@dnd-kit/core';
import type { PlanView, Shift } from '@kvnann/gastroflow-contracts';
import type { Locale } from '@kvnann/gastroflow-i18n';
import { toast } from 'sonner';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isLockedByRun } from '@/features/schedule-runs/run-lock';
import { createDragStore, idleDrag, type DragStore } from './drag-store';
import { formatShortDate } from './plan-format';
import type { ShiftPatch } from './use-shift-queries';
import { previewViolations } from './use-violation-preview';

/** Cell id to its row and day; the open row has no member. */
export function parseCellKey(id: string): { memberId: string | null; date: string } | null {
  const [member, date] = id.split('|');
  if (member === undefined || date === undefined) return null;
  return { memberId: member === 'open' ? null : member, date };
}

const collisionDetection: CollisionDetection = (args) => {
  const pointer = pointerWithin(args);
  return pointer.length > 0 ? pointer : rectIntersection(args);
};

const directions: Record<string, readonly [number, number]> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
};

/** Arrow keys jump to the neighbouring cell in that direction instead of moving by pixels. */
const coordinateGetter: KeyboardCoordinateGetter = (
  event,
  { context: { collisionRect, droppableRects, droppableContainers } },
) => {
  const direction = directions[event.code];
  if (!direction || !collisionRect) return undefined;
  event.preventDefault();
  const fromX = collisionRect.left + collisionRect.width / 2;
  const fromY = collisionRect.top + collisionRect.height / 2;
  let best: { x: number; y: number; distance: number } | undefined;
  for (const container of droppableContainers.getEnabled()) {
    const rect = droppableRects.get(container.id);
    if (!rect) continue;
    const dx = rect.left + rect.width / 2 - fromX;
    const dy = rect.top + rect.height / 2 - fromY;
    const [stepX, stepY] = direction;
    const ahead = dx * stepX + dy * stepY > 1;
    const aligned = stepX !== 0 ? Math.abs(dy) < rect.height / 2 : Math.abs(dx) < rect.width / 2;
    const distance = Math.hypot(dx, dy);
    if (ahead && aligned && (!best || distance < best.distance)) {
      best = { x: fromX + dx, y: fromY + dy, distance };
    }
  }
  return best
    ? { x: best.x - collisionRect.width / 2, y: best.y - collisionRect.height / 2 }
    : undefined;
};

interface PlanDndOptions {
  view: PlanView;
  country: string | undefined;
  canEdit: boolean;
  locale: Locale;
  onMove: (shift: Shift, patch: ShiftPatch) => void;
}

/**
 * Drag and drop of shifts between cells. The drag state lives in a store read by the overlay
 * only; the view is read through a ref so the handlers keep their identity across refetches.
 */
export function usePlanDnd({ view, country, canEdit, locale, onMove }: PlanDndOptions) {
  const { t } = useTranslation(['app', 'shifts']);
  const [store] = useState<DragStore>(createDragStore);
  const latest = useRef({ view, country, locale, onMove, canEdit });
  useEffect(() => {
    latest.current = { view, country, locale, onMove, canEdit };
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );

  return useMemo(() => {
    const shiftOf = (id: string | number): Shift | undefined =>
      latest.current.view.shifts.find((shift) => shift.id === id);
    const label = (shift: Shift): string => `${shift.startTime}–${shift.endTime}`;
    const targetLabel = (id: string | number): string => {
      const target = parseCellKey(String(id));
      if (!target) return '';
      const { view: current, locale: lang } = latest.current;
      const member = target.memberId
        ? current.roster.find((entry) => entry.memberId === target.memberId)
        : undefined;
      return t('app:shiftPlan.cellLabel', {
        member: member ? `${member.firstName} ${member.lastName}` : t('shifts:grid.openShifts'),
        date: formatShortDate(target.date, lang),
      });
    };

    const onDragStart = ({ active }: DragStartEvent): void => {
      const shift = shiftOf(active.id);
      if (shift) store.set({ shift, violations: shift.violations });
    };

    const onDragOver = ({ active, over }: DragOverEvent): void => {
      const shift = shiftOf(active.id);
      if (!shift) return;
      const target = over ? parseCellKey(String(over.id)) : null;
      if (!target) {
        store.set({ shift, violations: null });
        return;
      }
      const unchanged = target.date === shift.date && target.memberId === shift.assigneeMemberId;
      const { view: current, country: code } = latest.current;
      store.set({
        shift,
        violations: unchanged
          ? shift.violations
          : code
            ? previewViolations(
                current,
                { shift, date: target.date, assigneeMemberId: target.memberId },
                code,
              )
            : [],
      });
    };

    const onDragEnd = ({ active, over }: DragEndEvent): void => {
      store.set(idleDrag);
      const shift = shiftOf(active.id);
      const target = over ? parseCellKey(String(over.id)) : null;
      if (!shift || !target || !latest.current.canEdit) return;
      if (target.date === shift.date && target.memberId === shift.assigneeMemberId) return;
      if (isLockedByRun(target.date, latest.current.view.activeRun)) {
        toast.error(t('app:shiftPlan.dayLockedRefused'));
        return;
      }
      if (target.date < latest.current.view.today) {
        toast.error(t('app:shiftPlan.dayLockedRefused'));
        return;
      }
      latest.current.onMove(shift, { date: target.date, assigneeMemberId: target.memberId });
    };

    const onDragCancel = (): void => {
      store.set(idleDrag);
    };

    const announcements: Announcements = {
      onDragStart: ({ active }) => {
        const shift = shiftOf(active.id);
        return shift ? t('app:shiftPlan.dragStart', { shift: label(shift) }) : undefined;
      },
      onDragOver: ({ active, over }) => {
        const shift = shiftOf(active.id);
        if (!shift) return undefined;
        return over
          ? t('app:shiftPlan.dragOver', { shift: label(shift), target: targetLabel(over.id) })
          : t('app:shiftPlan.dragOverNone', { shift: label(shift) });
      },
      onDragEnd: ({ active, over }) => {
        const shift = shiftOf(active.id);
        if (!shift) return undefined;
        return over
          ? t('app:shiftPlan.dragEnd', { shift: label(shift), target: targetLabel(over.id) })
          : t('app:shiftPlan.dragCancel', { shift: label(shift) });
      },
      onDragCancel: ({ active }) => {
        const shift = shiftOf(active.id);
        return shift ? t('app:shiftPlan.dragCancel', { shift: label(shift) }) : undefined;
      },
    };

    return {
      store,
      shiftOf,
      sensors,
      collisionDetection,
      onDragStart,
      onDragOver,
      onDragEnd,
      onDragCancel,
      accessibility: {
        announcements,
        screenReaderInstructions: { draggable: t('app:shiftPlan.dragInstructions') },
      },
    };
  }, [store, sensors, t]);
}
