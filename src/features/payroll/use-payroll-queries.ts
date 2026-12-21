import {
  endpoints,
  type PayrollExportFormat,
  type putPayrollSettingsRequestSchema,
  type putPersonnelNumbersRequestSchema,
  type putSurchargeRulesRequestSchema,
} from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { downloadUrl } from './download';

type PutSurchargeRulesRequest = z.output<typeof putSurchargeRulesRequestSchema>;
type PutPayrollSettingsRequest = z.output<typeof putPayrollSettingsRequestSchema>;
type PutPersonnelNumbersRequest = z.output<typeof putPersonnelNumbersRequestSchema>;

// Privacy: keys hold ids and the month only, never a payroll value or a download URL.
export const payrollRunsKey = (businessId: string, storeId: string, month: string) =>
  [businessId, storeId, 'payroll-runs', { month }] as const;

export function payrollRunsQuery(businessId: string, storeId: string, month: string) {
  return queryOptions({
    queryKey: payrollRunsKey(businessId, storeId, month),
    queryFn: () =>
      api.call(endpoints.payrollRuns.list, { params: { businessId, storeId }, query: { month } }),
  });
}

export function usePayrollRuns(businessId: string, storeId: string, month: string | null) {
  return useQuery({
    ...payrollRunsQuery(businessId, storeId, month ?? ''),
    enabled: month !== null,
  });
}

export function payrollRunQuery(businessId: string, storeId: string, runId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'payroll-run', runId],
    queryFn: () => api.call(endpoints.payrollRuns.get, { params: { businessId, storeId, runId } }),
  });
}

export function usePayrollRun(businessId: string, storeId: string, runId: string | null) {
  return useQuery({
    ...payrollRunQuery(businessId, storeId, runId ?? ''),
    enabled: runId !== null,
  });
}

export function payrollExportsQuery(businessId: string, storeId: string, runId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'payroll-exports', runId],
    queryFn: () =>
      api.call(endpoints.payrollExports.list, { params: { businessId, storeId, runId } }),
  });
}

export function usePayrollExports(businessId: string, storeId: string, runId: string) {
  return useQuery(payrollExportsQuery(businessId, storeId, runId));
}

/** Runs, run details and the business summary move together after any run change. */
function useRefreshPayroll(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        [businessId, storeId, 'payroll-runs'],
        [businessId, storeId, 'payroll-run'],
        [businessId, storeId, 'payroll-exports'],
        [businessId, 'payroll-summary'],
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

export function useCalculatePayroll(businessId: string, storeId: string) {
  const refresh = useRefreshPayroll(businessId, storeId);
  return useMutation({
    mutationFn: (month: string) =>
      api.call(endpoints.payrollRuns.calculate, {
        params: { businessId, storeId },
        body: { month },
      }),
    onSettled: refresh,
  });
}

export function useFinalizePayrollRun(businessId: string, storeId: string) {
  const refresh = useRefreshPayroll(businessId, storeId);
  return useMutation({
    mutationFn: ({ runId, version }: { runId: string; version: number }) =>
      api.call(endpoints.payrollRuns.finalize, {
        params: { businessId, storeId, runId },
        body: { version },
      }),
    onSettled: refresh,
  });
}

/**
 * Creates the export (idempotent), asks for its download URL and opens it at once. The URL lives
 * only inside this function: it is neither returned nor cached.
 */
export function useExportDownload(businessId: string, storeId: string) {
  const refresh = useRefreshPayroll(businessId, storeId);
  return useMutation({
    mutationFn: async ({
      runId,
      format,
      existing,
    }: {
      runId: string;
      format: PayrollExportFormat;
      /** An export that already exists: view-only users cannot create one. */
      existing?: { id: string; fileName: string } | undefined;
    }): Promise<void> => {
      const file =
        existing ??
        (await api.call(endpoints.payrollExports.create, {
          params: { businessId, storeId, runId },
          body: { format },
        }));
      const { url } = await api.call(endpoints.payrollExports.download, {
        params: { businessId, storeId, exportId: file.id },
      });
      downloadUrl(url, file.fileName);
    },
    onSettled: refresh,
  });
}

export function surchargeRulesQuery(businessId: string, storeId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'surcharge-rules'],
    queryFn: () => api.call(endpoints.surchargeRules.get, { params: { businessId, storeId } }),
  });
}

export function useSurchargeRules(businessId: string, storeId: string) {
  return useQuery(surchargeRulesQuery(businessId, storeId));
}

export function usePutSurchargeRules(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PutSurchargeRulesRequest) =>
      api.call(endpoints.surchargeRules.put, { params: { businessId, storeId }, body }),
    onSuccess: (saved) => {
      queryClient.setQueryData(surchargeRulesQuery(businessId, storeId).queryKey, saved);
    },
    // A conflict means someone saved first; the editor then reads their version.
    onError: () =>
      queryClient.invalidateQueries({
        queryKey: surchargeRulesQuery(businessId, storeId).queryKey,
      }),
  });
}

export function payrollSettingsQuery(businessId: string) {
  return queryOptions({
    queryKey: [businessId, 'payroll-settings'],
    queryFn: () => api.call(endpoints.payrollSettings.get, { params: { businessId } }),
  });
}

export function usePayrollSettings(businessId: string, enabled = true) {
  return useQuery({ ...payrollSettingsQuery(businessId), enabled });
}

export function usePutPayrollSettings(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PutPayrollSettingsRequest) =>
      api.call(endpoints.payrollSettings.put, { params: { businessId }, body }),
    onSuccess: (saved) => {
      queryClient.setQueryData(payrollSettingsQuery(businessId).queryKey, saved);
    },
    onError: () =>
      queryClient.invalidateQueries({ queryKey: payrollSettingsQuery(businessId).queryKey }),
  });
}

export function personnelNumbersQuery(businessId: string) {
  return queryOptions({
    queryKey: [businessId, 'payroll-personnel-numbers'],
    queryFn: () => api.call(endpoints.payrollPersonnelNumbers.list, { params: { businessId } }),
  });
}

export function usePersonnelNumbers(businessId: string) {
  return useQuery(personnelNumbersQuery(businessId));
}

export function usePutPersonnelNumbers(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PutPersonnelNumbersRequest) =>
      api.call(endpoints.payrollPersonnelNumbers.put, { params: { businessId }, body }),
    onSuccess: (saved) => {
      queryClient.setQueryData(personnelNumbersQuery(businessId).queryKey, saved);
      // Run lines carry the personnel number.
      return queryClient.invalidateQueries({
        predicate: ({ queryKey }) =>
          queryKey[0] === businessId && String(queryKey[2]).startsWith('payroll-run'),
      });
    },
  });
}

export function usePayrollSummary(businessId: string, month: string | null) {
  return useQuery({
    queryKey: [businessId, 'payroll-summary', { month: month ?? '' }],
    queryFn: () =>
      api.call(endpoints.payrollSummary.get, {
        params: { businessId },
        query: { month: month ?? '' },
      }),
    enabled: month !== null,
  });
}
