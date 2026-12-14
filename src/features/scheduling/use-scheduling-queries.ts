import {
  endpoints,
  type PutSchedulingSettingsRequest,
  type PutStaffingExceptionRequest,
  type ReplaceStaffingRequirementsRequest,
} from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function schedulingSettingsQuery(businessId: string, storeId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'scheduling-settings'],
    queryFn: () => api.call(endpoints.schedulingSettings.get, { params: { businessId, storeId } }),
  });
}

export function staffingRequirementsQuery(businessId: string, storeId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'staffing-requirements'],
    queryFn: () =>
      api.call(endpoints.staffingRequirements.list, { params: { businessId, storeId } }),
  });
}

export function staffingExceptionsQuery(
  businessId: string,
  storeId: string,
  range: { from: string; to: string },
) {
  return queryOptions({
    queryKey: [businessId, storeId, 'staffing-exceptions', range],
    queryFn: () =>
      api.call(endpoints.staffingExceptions.list, {
        params: { businessId, storeId },
        query: range,
      }),
  });
}

export function useSaveSchedulingSettings(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PutSchedulingSettingsRequest) =>
      api.call(endpoints.schedulingSettings.put, { params: { businessId, storeId }, body }),
    onSuccess: (saved) => {
      queryClient.setQueryData(schedulingSettingsQuery(businessId, storeId).queryKey, saved);
    },
  });
}

export function useReplaceStaffingRequirements(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ReplaceStaffingRequirementsRequest) =>
      api.call(endpoints.staffingRequirements.replace, { params: { businessId, storeId }, body }),
    onSuccess: (saved) => {
      queryClient.setQueryData(staffingRequirementsQuery(businessId, storeId).queryKey, saved);
    },
  });
}

function useRefreshExceptions(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'staffing-exceptions'] });
}

export function usePutStaffingException(businessId: string, storeId: string) {
  const refresh = useRefreshExceptions(businessId, storeId);
  return useMutation({
    mutationFn: ({ date, body }: { date: string; body: PutStaffingExceptionRequest }) =>
      api.call(endpoints.staffingExceptions.put, { params: { businessId, storeId, date }, body }),
    onSuccess: refresh,
  });
}

export function useRemoveStaffingException(businessId: string, storeId: string) {
  const refresh = useRefreshExceptions(businessId, storeId);
  return useMutation({
    mutationFn: (date: string) =>
      api.call(endpoints.staffingExceptions.remove, { params: { businessId, storeId, date } }),
    onSuccess: refresh,
  });
}
