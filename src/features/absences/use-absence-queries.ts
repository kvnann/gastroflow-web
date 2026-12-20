import {
  endpoints,
  type Absence,
  type AbsenceStatus,
  type AbsenceWriteResult,
  type CreateAbsenceRequest,
  type CreateVacationAdjustmentRequest,
  type RequestAbsence,
} from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface AbsenceRange {
  from: string;
  to: string;
  status?: AbsenceStatus | undefined;
}

export function absencesQuery(businessId: string, storeId: string, range: AbsenceRange) {
  return queryOptions({
    queryKey: [businessId, storeId, 'absences', range],
    queryFn: () =>
      api.call(endpoints.absences.list, {
        params: { businessId, storeId },
        query: {
          from: range.from,
          to: range.to,
          ...(range.status ? { status: range.status } : {}),
        },
      }),
  });
}

export function myAbsencesQuery(businessId: string, year: number) {
  return queryOptions({
    queryKey: [businessId, 'me', 'absences', { year }],
    queryFn: () => api.call(endpoints.me.absences, { params: { businessId }, query: { year } }),
  });
}

export function myBalanceQuery(businessId: string, year: number) {
  return queryOptions({
    queryKey: [businessId, 'me', 'vacation-balance', { year }],
    queryFn: () =>
      api.call(endpoints.me.vacationBalance, { params: { businessId }, query: { year } }),
  });
}

export function memberBalanceQuery(
  businessId: string,
  storeId: string,
  memberId: string,
  year: number,
) {
  return queryOptions({
    queryKey: [businessId, storeId, 'vacation-balance', memberId, { year }],
    queryFn: () =>
      api.call(endpoints.vacationBalances.get, {
        params: { businessId, storeId, memberId },
        query: { year },
      }),
  });
}

export function adjustmentsQuery(businessId: string, storeId: string, memberId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'vacation-adjustments', memberId],
    queryFn: () =>
      api.call(endpoints.vacationAdjustments.list, { params: { businessId, storeId, memberId } }),
  });
}

/** An absence changes the calendars, every balance and the shifts it releases. */
function useRefreshAbsences(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'absences'] }),
      queryClient.invalidateQueries({ queryKey: [businessId, 'me', 'absences'] }),
      queryClient.invalidateQueries({ queryKey: [businessId, 'me', 'vacation-balance'] }),
      queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'vacation-balance'] }),
      queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'shifts'] }),
    ]);
}

export type Decision =
  | { kind: 'approve'; absence: Absence; allowNegative?: boolean }
  | { kind: 'reject'; absence: Absence; reason: string | null }
  | { kind: 'cancel'; absence: Absence; reason: string };

/** Approve, reject, cancel and record; each answers with the counted days and warnings. */
export function useAbsenceWrites(businessId: string, storeId: string) {
  const refresh = useRefreshAbsences(businessId, storeId);
  const params = { businessId, storeId };
  const decide = useMutation({
    mutationFn: (decision: Decision): Promise<AbsenceWriteResult> => {
      const absenceParams = { ...params, absenceId: decision.absence.id };
      const version = decision.absence.version;
      switch (decision.kind) {
        case 'approve':
          return api.call(endpoints.absences.approve, {
            params: absenceParams,
            body: {
              version,
              ...(decision.allowNegative ? { allowNegative: true } : {}),
            },
          });
        case 'reject':
          return api.call(endpoints.absences.reject, {
            params: absenceParams,
            body: { version, reason: decision.reason },
          });
        case 'cancel':
          return api.call(endpoints.absences.cancel, {
            params: absenceParams,
            body: { version, reason: decision.reason },
          });
      }
    },
    onSettled: refresh,
  });
  const record = useMutation({
    mutationFn: (body: CreateAbsenceRequest) =>
      api.call(endpoints.absences.create, { params, body }),
    onSettled: refresh,
  });
  return { decide, record };
}

/** The signed-in member's own requests: ask for vacation or report sick, and withdraw. */
export function useMyAbsenceWrites(businessId: string, storeId: string) {
  const refresh = useRefreshAbsences(businessId, storeId);
  const request = useMutation({
    mutationFn: (body: RequestAbsence) =>
      api.call(endpoints.me.requestAbsence, { params: { businessId }, body }),
    onSettled: refresh,
  });
  const withdraw = useMutation({
    mutationFn: (absence: Absence) =>
      api.call(endpoints.me.withdrawAbsence, {
        params: { businessId, absenceId: absence.id },
        body: { version: absence.version },
      }),
    onSettled: refresh,
  });
  return { request, withdraw };
}

export function useAddAdjustment(businessId: string, storeId: string, memberId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateVacationAdjustmentRequest) =>
      api.call(endpoints.vacationAdjustments.create, {
        params: { businessId, storeId, memberId },
        body,
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: adjustmentsQuery(businessId, storeId, memberId).queryKey,
        }),
        queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'vacation-balance'] }),
        queryClient.invalidateQueries({ queryKey: [businessId, 'me', 'vacation-balance'] }),
      ]),
  });
}
