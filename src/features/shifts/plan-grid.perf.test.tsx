import { endpoints, type PlanView, type Shift } from '@kvnann/gastroflow-contracts';
import { addDays } from '@kvnann/gastroflow-domain';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { chipIn, dragShift, installGridLayout, renderPlan } from '@/test/plan';
import { testPlan, testRoster, testShift, testView } from '@/test/shifts';
import { renderProbe } from './render-probe';

function largeView(spec: { workers: number; days: number; shiftsPerWorker: number }): PlanView {
  const from = '2026-12-14';
  const roster = Array.from({ length: spec.workers }, (_, i) =>
    testRoster({
      memberId: testId(1000 + i),
      firstName: `Worker${String(i)}`,
      lastName: 'Test',
    }),
  );
  const shifts: Shift[] = roster.flatMap((member, w) =>
    Array.from({ length: spec.shiftsPerWorker }, (_, d) =>
      testShift({
        id: testId(100_000 + w * 100 + d),
        date: addDays(from, d),
        assigneeMemberId: member.memberId,
      }),
    ),
  );
  const plans = Array.from({ length: spec.days / 7 }, (_, i) =>
    testPlan({ id: testId(200 + i), weekStart: addDays(from, i * 7), status: 'draft' }),
  );
  return testView({ from, to: addDays(from, spec.days - 1), roster, shifts, plans });
}

const member = (w: number) => testId(1000 + w);
const shiftOf = (w: number, d: number) => testId(100_000 + w * 100 + d);

afterEach(() => {
  renderProbe.onCell = undefined;
});

describe('plan grid performance', () => {
  test('40 workers × 4 weeks: every cell renders once, moving one shift re-renders two cells', async () => {
    installGridLayout();
    const rendered = new Map<string, number>();
    renderProbe.onCell = (key) => {
      rendered.set(key, (rendered.get(key) ?? 0) + 1);
    };
    let view = largeView({ workers: 40, days: 28, shiftsPerWorker: 22 });
    expect(view.shifts.length).toBeGreaterThanOrEqual(880);
    server.use(
      http.patch(endpointUrl(endpoints.shifts.update), async ({ request, params }) => {
        const body = (await request.json()) as { date: string; assigneeMemberId: string };
        const current = view.shifts.find((shift) => shift.id === params.shiftId) as Shift;
        const moved = { ...current, ...body, version: current.version + 1 };
        view = { ...view, shifts: view.shifts.map((shift) => (shift === current ? moved : shift)) };
        return HttpResponse.json({ shift: moved, warnings: [] });
      }),
    );
    const { user } = renderPlan({ view: () => view });
    await screen.findAllByRole('rowheader', {}, { timeout: 15_000 });
    await waitFor(() => {
      expect(rendered.size).toBe(41 * 28);
    });
    expect([...rendered.values()].every((count) => count === 1)).toBe(true);

    rendered.clear();
    const from = `${member(7)}|2026-12-16`;
    const to = `${member(8)}|2026-12-16`;
    await dragShift(user, shiftOf(7, 2), to);
    await waitFor(() => {
      expect(chipIn(to, shiftOf(7, 2))).toBeInTheDocument();
    });
    // Let the background refetch of the range settle as well.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(new Set(rendered.keys())).toEqual(new Set([from, to]));
  }, 60_000);
});
