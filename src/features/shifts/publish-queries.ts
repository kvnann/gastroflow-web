import { endpoints, type PlanView, type ShiftPlan } from '@kvnann/gastroflow-contracts';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function publishPreviewQuery(businessId: string, storeId: string, planId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'publish-preview', planId],
    queryFn: () =>
      api.call(endpoints.shiftPlans.publishPreview, {
        params: { businessId, storeId, planId },
      }),
  });
}

/** The draft plans of the loaded weeks, oldest first. */
export function draftPlans(view: PlanView): ShiftPlan[] {
  return view.plans
    .filter((plan) => plan.status === 'draft')
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}
