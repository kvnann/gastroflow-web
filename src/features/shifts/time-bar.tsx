import {
  DndContext,
  PointerSensor,
  useDraggable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
} from '@dnd-kit/core';
import { restrictToHorizontalAxis } from '@dnd-kit/modifiers';
import { dayInterval, localDateTime, minutesOfDay, shiftInterval } from '@kvnann/gastroflow-domain';
import { useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMinutesAsHours } from '@/lib/time-format';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { cn } from '@/lib/utils';

/** Resolution of the handles in minutes. */
export const timeBarStepMinutes = 15;
/** How far past the end of the day the end handle may go. */
const overhangMinutes = 12 * 60;

type HandleName = 'start' | 'end';

interface Offsets {
  start: number;
  end: number;
}

interface TimeBarProps {
  /** The shift's date; the bar spans this local day (23, 24 or 25 hours long). */
  date: string;
  timeZone: string;
  startTime: string;
  endTime: string;
  disabled?: boolean;
  onChange: (next: { startTime: string; endTime: string }) => void;
}

function snap(minutes: number): number {
  return Math.round(minutes / timeBarStepMinutes) * timeBarStepMinutes;
}

function offsetsOf(props: TimeBarProps, dayStart: Date): Offsets {
  const interval = shiftInterval(props, props.timeZone);
  if (interval) {
    const start = (interval.start.getTime() - dayStart.getTime()) / 60_000;
    return { start, end: start + interval.minutes };
  }
  const start = minutesOfDay(props.startTime);
  return { start, end: start + timeBarStepMinutes };
}

export function TimeBar(props: TimeBarProps) {
  const { date, timeZone, disabled = false, onChange } = props;
  const { t, i18n } = useTranslation(['shifts', 'app']);
  const day = dayInterval(date, timeZone);
  const total = day.minutes + overhangMinutes;
  const current = offsetsOf(props, day.start);
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<{ handle: HandleName; offset: number } | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 2 } }));

  const startOffset = dragging?.handle === 'start' ? dragging.offset : current.start;
  const endOffset = dragging?.handle === 'end' ? dragging.offset : current.end;

  const limits = (handle: HandleName, other: number): { min: number; max: number } =>
    handle === 'start'
      ? { min: 0, max: Math.min(day.minutes - timeBarStepMinutes, other - timeBarStepMinutes) }
      : {
          min: current.start + timeBarStepMinutes,
          // A later end would wrap to a wall-clock time that reads as a short shift.
          max: Math.min(total, current.start + 24 * 60 - timeBarStepMinutes),
        };

  const clamp = (handle: HandleName, value: number): number => {
    const { min, max } = limits(handle, current.end);
    return Math.min(Math.max(snap(value), min), Math.max(min, max));
  };

  const timeAt = (offset: number): string =>
    localDateTime(new Date(day.start.getTime() + offset * 60_000), timeZone).time;

  const commit = (handle: HandleName, offset: number): void => {
    const next = clamp(handle, offset);
    onChange(
      handle === 'start'
        ? { startTime: timeAt(next), endTime: props.endTime }
        : { startTime: props.startTime, endTime: timeAt(next) },
    );
  };

  const pxToMinutes = (px: number): number => {
    const width = trackRef.current?.getBoundingClientRect().width ?? 0;
    return width > 0 ? (px / width) * total : 0;
  };

  const handleDragMove = (event: DragMoveEvent) => {
    const handle = event.active.id as HandleName;
    const base = handle === 'start' ? current.start : current.end;
    setDragging({ handle, offset: clamp(handle, base + pxToMinutes(event.delta.x)) });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const handle = event.active.id as HandleName;
    const base = handle === 'start' ? current.start : current.end;
    setDragging(null);
    commit(handle, base + pxToMinutes(event.delta.x));
  };

  const hours = Array.from({ length: Math.ceil(day.minutes / 60) }, (_, i) => i);
  const overhang = Array.from({ length: overhangMinutes / 60 }, (_, i) => i);
  const percent = (offset: number): string => `${String((offset / total) * 100)}%`;
  const locale = resolveLocale(i18n.language);

  return (
    <div
      role="group"
      aria-label={t('app:shiftPlan.timeBar')}
      className="grid gap-1"
      data-day-minutes={day.minutes}
    >
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{`${timeAt(startOffset)}–${timeAt(endOffset)}`}</span>
        <span>{formatMinutesAsHours(day.minutes, locale)}</span>
      </div>
      <div ref={trackRef} className="relative h-12 select-none rounded-md border bg-muted/40">
        <div className="absolute inset-0 flex">
          {hours.map((hour) => (
            <span
              key={hour}
              data-tick="day"
              className="flex-1 border-l border-border/60 pl-0.5 text-[10px] text-muted-foreground first:border-l-0"
              style={{ flexBasis: `${String((60 / total) * 100)}%`, flexGrow: 0 }}
            >
              {timeAt(hour * 60).slice(0, 2)}
            </span>
          ))}
          {overhang.map((hour) => (
            <span
              key={'+' + String(hour)}
              data-tick="next"
              className="border-l border-border/60 bg-muted/60 pl-0.5 text-[10px] text-muted-foreground"
              style={{ flexBasis: `${String((60 / total) * 100)}%`, flexGrow: 0 }}
            >
              {hour === 0 ? '+1' : ''}
            </span>
          ))}
        </div>
        <div
          className="absolute top-5 h-4 rounded bg-primary/70"
          style={{
            left: percent(startOffset),
            width: percent(Math.max(0, endOffset - startOffset)),
          }}
        />
        <DndContext
          sensors={sensors}
          modifiers={[restrictToHorizontalAxis]}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
        >
          <Handle
            id="start"
            label={t('shifts:editor.start')}
            value={startOffset}
            min={limits('start', current.end).min}
            max={limits('start', current.end).max}
            valueText={timeAt(startOffset)}
            left={percent(startOffset)}
            disabled={disabled}
            onStep={(delta) => {
              commit('start', current.start + delta);
            }}
          />
          <Handle
            id="end"
            label={t('shifts:editor.end')}
            value={endOffset}
            min={limits('end', current.end).min}
            max={limits('end', current.end).max}
            valueText={timeAt(endOffset)}
            left={percent(endOffset)}
            disabled={disabled}
            onStep={(delta) => {
              commit('end', current.end + delta);
            }}
          />
        </DndContext>
      </div>
    </div>
  );
}

function Handle({
  id,
  label,
  value,
  min,
  max,
  valueText,
  left,
  disabled,
  onStep,
}: {
  id: HandleName;
  label: string;
  value: number;
  min: number;
  max: number;
  valueText: string;
  left: string;
  disabled: boolean;
  onStep: (deltaMinutes: number) => void;
}) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id, disabled });
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const steps: Record<string, number> = {
      ArrowLeft: -timeBarStepMinutes,
      ArrowDown: -timeBarStepMinutes,
      ArrowRight: timeBarStepMinutes,
      ArrowUp: timeBarStepMinutes,
      PageDown: -60,
      PageUp: 60,
    };
    const step = steps[event.key];
    if (step === undefined || disabled) return;
    event.preventDefault();
    onStep(step);
  };
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      role="slider"
      aria-label={label}
      aria-orientation="horizontal"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onKeyDown={onKeyDown}
      className={cn(
        'absolute top-3 h-8 w-3 -translate-x-1/2 touch-none rounded-sm border bg-background shadow-sm',
        disabled
          ? 'cursor-not-allowed opacity-60'
          : 'cursor-ew-resize focus-visible:ring-2 focus-visible:ring-ring',
      )}
      style={{ left }}
    />
  );
}
