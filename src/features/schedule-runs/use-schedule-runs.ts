import {
  endpoints,
  type CreateScheduleRunRequest,
  type ScheduleRun,
} from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { isFinished } from './run-lock';

/** Fallback for a missed realtime event: the run is read again every five seconds until it ends. */
export const pollConfig = { intervalMs: 5000 };

export function scheduleRunsQuery(businessId: string, storeId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'schedule-runs'],
    queryFn: () =>
      api.call(endpoints.scheduleRuns.list, {
        params: { businessId, storeId },
        query: { limit: 5 },
      }),
  });
}

export function scheduleRunQuery(businessId: string, storeId: string, runId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'schedule-runs', runId],
    queryFn: () => api.call(endpoints.scheduleRuns.get, { params: { businessId, storeId, runId } }),
    refetchInterval: (query) =>
      query.state.data && isFinished(query.state.data.status) ? false : pollConfig.intervalMs,
  });
}

export function useScheduleRunWrites(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  const store = (run: ScheduleRun): void => {
    queryClient.setQueryData(scheduleRunQuery(businessId, storeId, run.id).queryKey, run);
    void queryClient.invalidateQueries({
      queryKey: scheduleRunsQuery(businessId, storeId).queryKey,
      exact: true,
    });
    void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'shifts'] });
  };
  const create = useMutation({
    mutationFn: (body: CreateScheduleRunRequest) =>
      api.call(endpoints.scheduleRuns.create, { params: { businessId, storeId }, body }),
    onSuccess: store,
  });
  const cancel = useMutation({
    mutationFn: (runId: string) =>
      api.call(endpoints.scheduleRuns.cancel, { params: { businessId, storeId, runId } }),
    onSuccess: store,
  });
  return { create, cancel };
}
