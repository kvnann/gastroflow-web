import {
  endpoints,
  type CreateTimeCorrectionRequest,
  type PutTimeTrackingSettingsRequest,
  type TimeEntry,
  type UnplannedDecisionRequest,
} from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface EntryFilter {
  from: string;
  to: string;
  memberId?: string | undefined;
  flagged?: boolean | undefined;
}

export const liveBoardKey = (businessId: string, storeId: string) =>
  [businessId, storeId, 'time-tracking', 'live'] as const;

export function liveBoardQuery(businessId: string, storeId: string) {
  return queryOptions({
    queryKey: liveBoardKey(businessId, storeId),
    queryFn: () => api.call(endpoints.timeTracking.live, { params: { businessId, storeId } }),
    // The socket misses unplanned decisions and the server's sweep, so the board polls as well.
    refetchInterval: 60_000,
  });
}

export function useLiveBoard(businessId: string, storeId: string, enabled = true) {
  return useQuery({ ...liveBoardQuery(businessId, storeId), enabled });
}

export function timeEntriesQuery(businessId: string, storeId: string, filter: EntryFilter) {
  return queryOptions({
    queryKey: [businessId, storeId, 'time-entries', filter],
    queryFn: () =>
      api.call(endpoints.timeEntries.list, {
        params: { businessId, storeId },
        query: {
          from: filter.from,
          to: filter.to,
          ...(filter.memberId ? { memberId: filter.memberId } : {}),
          ...(filter.flagged === undefined ? {} : { flagged: filter.flagged }),
        },
      }),
  });
}

export function useTimeEntries(
  businessId: string,
  storeId: string,
  filter: EntryFilter,
  enabled = true,
) {
  return useQuery({ ...timeEntriesQuery(businessId, storeId, filter), enabled });
}

export function timeCorrectionsQuery(
  businessId: string,
  storeId: string,
  range: { from: string; to: string; memberId?: string | undefined },
) {
  return queryOptions({
    queryKey: [businessId, storeId, 'time-corrections', range],
    queryFn: () =>
      api.call(endpoints.timeCorrections.list, {
        params: { businessId, storeId },
        query: {
          from: range.from,
          to: range.to,
          ...(range.memberId ? { memberId: range.memberId } : {}),
        },
      }),
  });
}

export function useTimeCorrections(
  businessId: string,
  storeId: string,
  range: { from: string; to: string; memberId?: string | undefined },
  enabled = true,
) {
  return useQuery({ ...timeCorrectionsQuery(businessId, storeId, range), enabled });
}

export function useMonthCloses(businessId: string, storeId: string, year: number) {
  return useQuery({
    queryKey: [businessId, storeId, 'month-closes', { year }],
    queryFn: () =>
      api.call(endpoints.monthCloses.list, {
        params: { businessId, storeId },
        query: { year },
      }),
    // The contract starts at 2020; 0 means the date or store is not known yet.
    enabled: year >= 2020,
  });
}

export function timeTrackingSettingsQuery(businessId: string, storeId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'time-tracking-settings'],
    queryFn: () =>
      api.call(endpoints.timeTrackingSettings.get, { params: { businessId, storeId } }),
  });
}

export function useTimeTrackingSettings(businessId: string, storeId: string) {
  return useQuery(timeTrackingSettingsQuery(businessId, storeId));
}

export function kioskDevicesQuery(businessId: string, storeId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'kiosk-devices'],
    queryFn: () => api.call(endpoints.kioskDevices.list, { params: { businessId, storeId } }),
  });
}

export function useKioskDevices(
  businessId: string,
  storeId: string,
  options: { refetchInterval?: number | false } = {},
) {
  return useQuery({ ...kioskDevicesQuery(businessId, storeId), ...options });
}

/** Entries, the live board, corrections and the month's correction count all move together. */
function useRefreshTime(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ['time-entries', 'time-corrections', 'month-closes'].map((kind) =>
        queryClient.invalidateQueries({ queryKey: [businessId, storeId, kind] }),
      ),
    ).then(() =>
      // Unplanned decisions send no time.status event, so the board is refetched here.
      queryClient.invalidateQueries({ queryKey: liveBoardKey(businessId, storeId) }),
    );
}

export function useDecideUnplanned(businessId: string, storeId: string) {
  const refresh = useRefreshTime(businessId, storeId);
  return useMutation({
    mutationFn: ({ entry, body }: { entry: TimeEntry; body: UnplannedDecisionRequest }) =>
      api.call(endpoints.timeEntries.decideUnplanned, {
        params: { businessId, storeId, entryKey: entry.key },
        body,
      }),
    onSettled: refresh,
  });
}

export function useCreateCorrection(businessId: string, storeId: string) {
  const refresh = useRefreshTime(businessId, storeId);
  return useMutation({
    mutationFn: (body: CreateTimeCorrectionRequest) =>
      api.call(endpoints.timeCorrections.create, { params: { businessId, storeId }, body }),
    onSettled: refresh,
  });
}

export function useSaveTimeTrackingSettings(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PutTimeTrackingSettingsRequest) =>
      api.call(endpoints.timeTrackingSettings.put, { params: { businessId, storeId }, body }),
    onSuccess: (saved) => {
      queryClient.setQueryData(timeTrackingSettingsQuery(businessId, storeId).queryKey, saved);
    },
  });
}

export function useCreatePairingCode(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      api.call(endpoints.kioskDevices.createPairingCode, {
        params: { businessId, storeId },
        body: { name },
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: kioskDevicesQuery(businessId, storeId).queryKey }),
  });
}

export function useRevokeDevice(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (deviceId: string) =>
      api.call(endpoints.kioskDevices.revoke, { params: { businessId, storeId, deviceId } }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: kioskDevicesQuery(businessId, storeId).queryKey }),
  });
}
