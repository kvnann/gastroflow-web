import {
  putSurchargeRulesRequestSchema,
  type SurchargeRuleSet,
} from '@kvnann/gastroflow-contracts';
import { surchargePresets, type SurchargeKind } from '@kvnann/gastroflow-domain';
import type { Locale } from '@kvnann/gastroflow-i18n';
import type { z } from 'zod';
import { basisPointsToPercent, percentToBasisPoints } from './percent';

export interface SurchargeRow {
  kind: SurchargeKind;
  /** Locale decimal, e.g. `25,5`. */
  percent: string;
  startTime: string;
  endTime: string;
  /** Only for `special_day`; empty strings while not chosen yet. */
  monthDay: { month: string; day: string } | null;
  /** Day kinds only; empty means no carry. */
  carryUntil: string;
  /** Night only. */
  onlyIfStartedBeforeMidnight: boolean;
}

type RuleFields = Omit<SurchargeRuleSet['rules'][number], 'id'>;
export type PutSurchargeRules = z.output<typeof putSurchargeRulesRequestSchema>;

export type RowField = 'percent' | 'monthDay' | 'startTime' | 'endTime' | 'carryUntil' | 'kind';
export type ToRequestResult =
  | { ok: true; request: PutSurchargeRules }
  | { ok: false; issues: { row: number; field: RowField }[] };

/** `MM-DD` that exists in a leap year (so `02-31` is out, `02-29` stays). */
function isRealDay(monthDay: string | null): boolean {
  if (monthDay === null || !/^\d{2}-\d{2}$/.test(monthDay)) return false;
  const month = Number(monthDay.slice(0, 2));
  const day = Number(monthDay.slice(3));
  const date = new Date(Date.UTC(2024, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const pad = (value: string): string => value.padStart(2, '0');

function toRow(rule: RuleFields, locale: Locale): SurchargeRow {
  return {
    kind: rule.kind,
    percent: basisPointsToPercent(rule.basisPoints, locale),
    startTime: rule.startTime,
    endTime: rule.endTime,
    monthDay: rule.monthDay
      ? { month: rule.monthDay.slice(0, 2), day: rule.monthDay.slice(3, 5) }
      : null,
    carryUntil: rule.carryUntil ?? '',
    onlyIfStartedBeforeMidnight: rule.onlyIfStartedBeforeMidnight,
  };
}

export function fromRules(rules: readonly RuleFields[], locale: Locale): SurchargeRow[] {
  return rules.map((rule) => toRow(rule, locale));
}

/** The statutory preset of a country on a date as editable rows. */
export function fromPresets(country: string, date: string, locale: Locale): SurchargeRow[] {
  return fromRules(surchargePresets(country, date), locale);
}

/** A row for a kind with the fields that kind needs; the rest is cleared. */
export function normalizeRow(row: SurchargeRow): SurchargeRow {
  return {
    ...row,
    monthDay: row.kind === 'special_day' ? (row.monthDay ?? { month: '', day: '' }) : null,
    carryUntil: row.kind === 'night' ? '' : row.carryUntil,
    onlyIfStartedBeforeMidnight: row.kind === 'night' && row.onlyIfStartedBeforeMidnight,
  };
}

/**
 * The save request for the rows, checked with the contract's schema. Invalid rows are reported
 * as `{ row, field }` so the editor can mark them; nothing is sent then.
 */
export function toRequest(
  rows: readonly SurchargeRow[],
  version: number,
  locale: Locale,
): ToRequestResult {
  const issues: { row: number; field: RowField }[] = [];
  const rules = rows.map((row, index) => {
    const basisPoints = percentToBasisPoints(row.percent, locale);
    if (basisPoints === null) issues.push({ row: index, field: 'percent' });
    const monthDay =
      row.kind === 'special_day' && row.monthDay
        ? `${pad(row.monthDay.month)}-${pad(row.monthDay.day)}`
        : null;
    if (row.kind === 'special_day' && !isRealDay(monthDay)) {
      issues.push({ row: index, field: 'monthDay' });
    }
    return {
      kind: row.kind,
      basisPoints: basisPoints ?? 0,
      startTime: row.startTime,
      endTime: row.endTime,
      monthDay,
      carryUntil: row.kind === 'night' || row.carryUntil === '' ? null : row.carryUntil,
      onlyIfStartedBeforeMidnight: row.kind === 'night' && row.onlyIfStartedBeforeMidnight,
    };
  });
  if (issues.length > 0) return { ok: false, issues };
  const parsed = putSurchargeRulesRequestSchema.safeParse({ rules, version });
  if (parsed.success) return { ok: true, request: parsed.data };
  return {
    ok: false,
    issues: parsed.error.issues.flatMap((issue) => {
      const [, row, field] = issue.path;
      return typeof row === 'number' && typeof field === 'string'
        ? [{ row, field: field as RowField }]
        : [{ row: 0, field: 'kind' }];
    }),
  };
}
