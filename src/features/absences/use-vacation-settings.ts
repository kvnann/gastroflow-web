import { endpoints, type VacationSettings } from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function vacationSettingsQuery(businessId: string) {
  return queryOptions({
    queryKey: [businessId, 'vacation-settings'],
    queryFn: () => api.call(endpoints.vacationSettings.get, { params: { businessId } }),
  });
}

export function useSaveVacationSettings(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: VacationSettings) =>
      api.call(endpoints.vacationSettings.put, { params: { businessId }, body }),
    onSuccess: (saved) => {
      queryClient.setQueryData(vacationSettingsQuery(businessId).queryKey, saved);
    },
    // A version conflict means someone else saved first; the form restarts from their values.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: vacationSettingsQuery(businessId).queryKey }),
  });
}
