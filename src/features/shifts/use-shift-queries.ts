import {
  endpoints,
  type CreateShiftRequest,
  type PlanView,
  type Shift,
} from '@kvnann/gastroflow-contracts';
import { isoWeekStart, shiftInterval } from '@kvnann/gastroflow-domain';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toastShiftError } from './shift-errors';
import { api } from '@/lib/api';
import type { PlanRange } from './plan-range';
import { settleShiftWrite, shiftWriteKey } from './shift-sync';

export function planViewQuery(businessId: string, storeId: string, range: PlanRange) {
  return queryOptions({
    queryKey: [businessId, storeId, 'shifts', range],
    queryFn: () =>
      api.call(endpoints.shifts.range, { params: { businessId, storeId }, query: range }),
  });
}

/** The fields of a shift a manager can change; the version is added when the request is sent. */
export type ShiftPatch = Partial<
  Pick<
    Shift,
    'date' | 'startTime' | 'endTime' | 'plannedBreakMinutes' | 'description' | 'assigneeMemberId'
  >
>;

function mapShift(view: PlanView | undefined, id: string, fn: (shift: Shift) => Shift) {
  return (
    view && { ...view, shifts: view.shifts.map((shift) => (shift.id === id ? fn(shift) : shift)) }
  );
}

/** The shift as it would look after a patch, until the server answers. */
function applyPatch(view: PlanView, shift: Shift, patch: ShiftPatch): Shift {
  const next: Shift = { ...shift, ...patch };
  const interval = shiftInterval(next, view.timezone);
  if (interval) {
    next.startsAt = interval.start.toISOString();
    next.endsAt = interval.end.toISOString();
  }
  const plan = view.plans.find((candidate) => candidate.weekStart === isoWeekStart(next.date));
  if (plan) next.planId = plan.id;
  return next;
}

/**
 * Create, update and delete of shifts in the plan range. Each write changes the cached range at
 * once and puts the previous state back when the server refuses it; a successful write replaces
 * the shift with the server's version and requests the range again in the background, because the
 * violations of the neighbouring shifts change with it.
 */
export function useShiftMutations(businessId: string, storeId: string, range: PlanRange) {
  const queryClient = useQueryClient();
  const key = planViewQuery(businessId, storeId, range).queryKey;
  const writeKey = shiftWriteKey(businessId, storeId);
  // Callbacks of a write in flight follow the latest render (TanStack updates their options), so
  // each write captures the range it started on and puts its results there, not on the current one.
  const viewAt = (at: typeof key) => queryClient.getQueryData<PlanView>(at);
  const settled = (): void => {
    settleShiftWrite(queryClient, businessId, storeId);
  };
  const { t, i18n } = useTranslation(['shifts']);
  const locale = resolveLocale(i18n.language);
  // Writes to one shift run one after the other, each with the version the previous one produced.
  const chains = useRef(new Map<string, Promise<unknown>>());
  const pending = useRef(new Map<string, number>());
  const enqueue = <T>(shiftId: string, run: () => Promise<T>): Promise<T> => {
    const previous = chains.current.get(shiftId) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(run);
    chains.current.set(shiftId, next);
    return next;
  };
  const count = (shiftId: string, delta: number): number => {
    const value = (pending.current.get(shiftId) ?? 0) + delta;
    pending.current.set(shiftId, value);
    return value;
  };

  const update = useMutation({
    mutationKey: writeKey,
    // `quiet` leaves the message to the caller (the editor shows it inline). `version` pins the
    // version a form started from, so the server, not the cache, detects a concurrent change.
    mutationFn: ({
      shift,
      patch,
      version,
    }: {
      shift: Shift;
      patch: ShiftPatch;
      version?: number;
      quiet?: boolean;
    }) =>
      enqueue(shift.id, () => {
        const current = viewAt(key)?.shifts.find((candidate) => candidate.id === shift.id);
        return api.call(endpoints.shifts.update, {
          params: { businessId, storeId, shiftId: shift.id },
          body: { ...patch, version: version ?? current?.version ?? shift.version },
        });
      }),
    onMutate: async ({ shift, patch }) => {
      await queryClient.cancelQueries({ queryKey: key });
      count(shift.id, 1);
      const before = viewAt(key);
      const original = before?.shifts.find((candidate) => candidate.id === shift.id) ?? shift;
      if (before) {
        queryClient.setQueryData(
          key,
          mapShift(before, shift.id, (current) => applyPatch(before, current, patch)),
        );
      }
      return { original, key };
    },
    onError: (error, { shift, quiet }, context) => {
      count(shift.id, -1);
      // Reported here, not per call: TanStack runs per-call callbacks for the latest call only.
      if (quiet !== true) toastShiftError(t, locale, error);
      const at = context?.key ?? key;
      queryClient.setQueryData(
        at,
        mapShift(viewAt(at), shift.id, () => context?.original ?? shift),
      );
    },
    onSuccess: ({ shift }, _variables, context) => {
      const left = count(shift.id, -1);
      const at = context.key;
      // A queued write to the same shift still shows its optimistic values; only the version
      // moves on, so that the write sent next carries it.
      queryClient.setQueryData(
        at,
        mapShift(viewAt(at), shift.id, (current) =>
          left > 0 ? { ...current, version: shift.version } : shift,
        ),
      );
    },
    onSettled: settled,
  });

  const create = useMutation({
    mutationKey: writeKey,
    mutationFn: (body: CreateShiftRequest) =>
      api.call(endpoints.shifts.create, { params: { businessId, storeId }, body }),
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = viewAt(key);
      const tempId = `pending-${crypto.randomUUID()}`;
      if (before) {
        const draft: Shift = {
          id: tempId,
          storeId,
          planId: '',
          startsAt: '',
          endsAt: '',
          version: 0,
          published: false,
          pendingClaimCount: 0,
          violations: [],
          ...body,
        };
        queryClient.setQueryData<PlanView>(key, {
          ...before,
          shifts: [...before.shifts, applyPatch(before, draft, {})],
        });
      }
      return { tempId, key };
    },
    onError: (_error, _body, context) => {
      const current = context ? viewAt(context.key) : undefined;
      if (current && context) {
        queryClient.setQueryData<PlanView>(context.key, {
          ...current,
          shifts: current.shifts.filter((shift) => shift.id !== context.tempId),
        });
      }
    },
    onSuccess: ({ shift }, _body, context) => {
      const current = viewAt(context.key);
      if (current) {
        queryClient.setQueryData<PlanView>(context.key, {
          ...current,
          shifts: current.shifts.map((candidate) =>
            candidate.id === context.tempId ? shift : candidate,
          ),
        });
      }
    },
    onSettled: settled,
  });

  const remove = useMutation({
    mutationKey: writeKey,
    mutationFn: (shift: Shift) =>
      enqueue(shift.id, () =>
        api.call(endpoints.shifts.remove, {
          params: { businessId, storeId, shiftId: shift.id },
          query: {
            version: viewAt(key)?.shifts.find((s) => s.id === shift.id)?.version ?? shift.version,
          },
        }),
      ),
    onMutate: async (shift) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = viewAt(key);
      if (before) {
        queryClient.setQueryData<PlanView>(key, {
          ...before,
          shifts: before.shifts.filter((candidate) => candidate.id !== shift.id),
        });
      }
      return { key };
    },
    onError: (_error, shift, context) => {
      const at = context?.key ?? key;
      const current = viewAt(at);
      if (current && !current.shifts.some((candidate) => candidate.id === shift.id)) {
        queryClient.setQueryData<PlanView>(at, { ...current, shifts: [...current.shifts, shift] });
      }
    },
    onSettled: settled,
  });

  return { create, update, remove };
}
