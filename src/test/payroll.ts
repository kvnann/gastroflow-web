import {
  endpoints,
  type PayrollLineValue,
  type PayrollRun,
  type PayrollRunDetail,
  type PayrollRunList,
  type PayrollSettings,
  type SurchargeRuleSet,
} from '@kvnann/gastroflow-contracts';
import { http, HttpResponse, type HttpHandler } from 'msw';
import { businessId, storeId, testId } from './fixtures';
import { endpointUrl } from './msw';

export const lena = testId(401);
export const paul = testId(402);

const actor = { memberId: testId(900), name: 'Jonas Weber' };

export function testRun(spec: Partial<PayrollRun> = {}): PayrollRun {
  return {
    id: testId(700),
    storeId,
    month: '2026-11',
    status: 'draft',
    version: 1,
    stale: false,
    surchargeRulesSet: true,
    calculatedAt: '2026-12-02T08:00:00.000Z',
    calculatedBy: actor,
    finalizedAt: null,
    finalizedBy: null,
    supersedesRunId: null,
    supersededByRunId: null,
    lineCount: 1,
    warningCount: 0,
    totals: {
      grossCents: 33900,
      paidMinutes: 480,
      creditMinutes: 0,
      surchargeCents: 2400,
      taxFreeCents: 2400,
    },
    retainUntil: '2037-12-31',
    ...spec,
  };
}

/** A salaried-free hourly line: 7:00 h base plus a night surcharge, gross 339,00 €. */
export function testLine(spec: Partial<PayrollLineValue> = {}): PayrollLineValue {
  return {
    memberId: lena,
    storeId,
    home: true,
    employmentType: 'part_time',
    payType: 'hourly',
    plannedMinutes: 480,
    workedMinutes: 480,
    paidMinutes: 480,
    plannedPaidMinutes: 480,
    approvedUnplannedMinutes: 0,
    pendingUnplannedMinutes: 0,
    surchargeMinutes: { night: 96, sunday: 0, holiday: 0, special_day: 0 },
    creditMinutes: { vacation: 0, sick: 0, holiday: 0, other_paid: 0 },
    credits: [],
    targetMinutes: 9600,
    countedMinutes: 480,
    differenceMinutes: -9120,
    items: [
      {
        component: 'base',
        componentKey: 'base',
        minutes: 420,
        rateCents: 4500,
        basisPoints: null,
        amountCents: 31500,
        taxFreeCents: null,
        contractId: null,
      },
      {
        component: 'surcharge',
        componentKey: 'surcharge:night:4000',
        minutes: 96,
        rateCents: 3750,
        basisPoints: 4000,
        amountCents: 2400,
        taxFreeCents: 2400,
        contractId: null,
      },
    ],
    grossCents: 33900,
    taxFreeCents: 2400,
    warnings: [],
    member: { firstName: 'Lena', lastName: 'Hoffmann', personnelNumber: 101 },
    ...spec,
  };
}

export function testDetail(
  spec: Partial<PayrollRunDetail> = {},
  lines: PayrollLineValue[] = [testLine()],
): PayrollRunDetail {
  return { ...testRun({ lineCount: lines.length }), lines, ...spec };
}

export function testRunList(spec: Partial<PayrollRunList> = {}): PayrollRunList {
  return { month: '2026-11', monthLocked: true, runs: [], ...spec };
}

export function testSurchargeSet(spec: Partial<SurchargeRuleSet> = {}): SurchargeRuleSet {
  return { storeId, rules: [], version: 0, ...spec };
}

export function testPayrollSettings(spec: Partial<PayrollSettings> = {}): PayrollSettings {
  return {
    datevConsultantNumber: 1234567,
    datevClientNumber: 12345,
    wageTypes: [],
    confirmedAt: '2026-12-01T10:00:00.000Z',
    version: 2,
    ...spec,
  };
}

/** Answers the run list and run detail reads of the default store. */
export function okPayrollRuns(
  list: PayrollRunList,
  details: PayrollRunDetail[] = [],
): HttpHandler[] {
  return [
    http.get(endpointUrl(endpoints.payrollRuns.list), () => HttpResponse.json(list)),
    http.get(endpointUrl(endpoints.payrollRuns.get), ({ params }) => {
      const found = details.find((detail) => detail.id === params.runId);
      return found
        ? HttpResponse.json(found)
        : HttpResponse.json({ code: 'NOT_FOUND', message: 'x' }, { status: 404 });
    }),
  ];
}

export { businessId, storeId };
