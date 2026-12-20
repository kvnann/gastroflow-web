import { endpoints, type Shift } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import { realtimeEvents } from '@kvnann/gastroflow-contracts';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { act } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { lastSocket } from '@/test/fake-io';
import { businessId, storeId, testId } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { chipIn, dragShift, installGridLayout, renderPlan } from '@/test/plan';
import { testPlan, testRoster, testShift, testView } from '@/test/shifts';
import { t } from '@/test/translate';

const lena = testId(401);
const sara = testId(402);
const roster = [
  testRoster({ memberId: lena, firstName: 'Lena', lastName: 'Hoffmann' }),
  testRoster({ memberId: sara, firstName: 'Sara', lastName: 'Becker' }),
];
const lenaShift = testShift({
  id: testId(1),
  date: '2026-12-15',
  assigneeMemberId: lena,
  planId: testId(300),
});

function planView(shifts: Shift[] = [lenaShift], extra: Parameters<typeof testView>[0] = {}) {
  return testView({
    plans: [testPlan({ id: testId(300), weekStart: '2026-12-14', status: 'draft' })],
    roster,
    shifts,
    ...extra,
  });
}

async function ready(): Promise<void> {
  await screen.findAllByRole('rowheader');
}

/** Members without edit rights get the calendar, which has no roster rows. */
async function readyCalendar(): Promise<void> {
  await waitFor(() => {
    expect(document.querySelectorAll('[data-week-start]').length).toBeGreaterThan(0);
  });
}

interface Patch {
  shiftId: string;
  body: Record<string, unknown>;
}

function patchShift(
  status: number,
  respond: (shift: Shift, body: Record<string, unknown>) => JsonBodyType,
  seen: Patch[] = [],
) {
  return http.patch(endpointUrl(endpoints.shifts.update), async ({ request, params }) => {
    const body = (await request.json()) as Record<string, unknown>;
    const shiftId = String(params.shiftId);
    seen.push({ shiftId, body });
    const shift = lenaShift;
    return HttpResponse.json(respond(shift, body), { status });
  });
}

describe('plan grid', () => {
  test('shows the weeks with draft status, the open row, the roster and the shifts', async () => {
    renderPlan({ view: planView() });
    await ready();
    expect(screen.getAllByRole('rowheader', { name: 'Lena Hoffmann' })).toHaveLength(4);
    expect(screen.getAllByRole('rowheader', { name: t('shifts:grid.openShifts') })).toHaveLength(4);
    expect(document.querySelectorAll('[data-week-start]')).toHaveLength(4);
    expect(document.querySelectorAll('[data-plan-status="draft"]')).toHaveLength(1);
    expect(chipIn(`${lena}|2026-12-15`)).toHaveTextContent('09:00–17:00');
  });

  test('a night shift across the spring-forward change shows 7 h', async () => {
    const night = testShift({
      id: testId(2),
      date: '2026-03-28',
      startTime: '22:00',
      endTime: '06:00',
      plannedBreakMinutes: 0,
      assigneeMemberId: lena,
    });
    renderPlan({
      view: planView([night], { from: '2026-03-23', to: '2026-04-19', today: '2026-03-23' }),
      search: '?from=2026-03-23&to=2026-04-19',
    });
    await ready();
    const chip = chipIn(`${lena}|2026-03-28`);
    expect(chip).toHaveTextContent('22:00–06:00 (+1)');
    expect(chip).toHaveTextContent('7 h');
  });

  test('worker sees only published weeks and no edit controls', async () => {
    renderPlan({
      role: 'worker',
      view: planView([{ ...lenaShift, published: true }], {
        canEdit: false,
        plans: [testPlan({ id: testId(300), weekStart: '2026-12-14', status: 'published' })],
      }),
    });
    await readyCalendar();
    expect(document.querySelectorAll('[data-week-start]')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: t('shifts:grid.addShift') })).toBeNull();
    expect(document.querySelector('[data-shift-id][aria-roledescription]')).toBeNull();
  });

  test('locked days are not drop targets and show a lock', async () => {
    installGridLayout();
    const seen: Patch[] = [];
    server.use(patchShift(200, () => ({ shift: lenaShift, warnings: [] }), seen));
    const { user } = renderPlan({
      view: planView([testShift({ id: testId(3), date: '2026-12-16', assigneeMemberId: lena })], {
        today: '2026-12-16',
      }),
    });
    await ready();
    expect(screen.getAllByRole('img', { name: t('shifts:grid.dayLocked') })).toHaveLength(2);
    expect(document.querySelector(`[data-cell-key="${lena}|2026-12-15"]`)).toHaveAttribute(
      'data-locked',
      'true',
    );
    await dragShift(user, testId(3), `${lena}|2026-12-15`);
    expect(seen).toEqual([]);
    expect(await screen.findByText(t('app:shiftPlan.dayLockedRefused'))).toBeVisible();
    expect(chipIn(`${lena}|2026-12-16`)).toBeInTheDocument();
  });

  test('days covered by a running generation refuse a drop before any request', async () => {
    installGridLayout();
    const seen: Patch[] = [];
    server.use(patchShift(200, () => ({ shift: lenaShift, warnings: [] }), seen));
    const { user } = renderPlan({
      view: planView([testShift({ id: testId(3), date: '2026-12-22', assigneeMemberId: lena })], {
        activeRun: {
          id: testId(900),
          status: 'running',
          progress: { phase: 'solving', percent: 40 },
          from: '2026-12-14',
          to: '2026-12-20',
        },
      }),
    });
    await ready();
    await dragShift(user, testId(3), `${lena}|2026-12-17`);
    expect(seen).toEqual([]);
    expect(await screen.findByText(t('app:shiftPlan.dayLockedRefused'))).toBeVisible();
    expect(screen.getByText(t('scheduler:activeRun.banner'))).toBeVisible();
  });

  test('moving a shift sends the new day and person with the version', async () => {
    installGridLayout();
    const seen: Patch[] = [];
    let current = lenaShift;
    server.use(
      http.patch(endpointUrl(endpoints.shifts.update), async ({ request, params }) => {
        const body = (await request.json()) as { date: string; assigneeMemberId: string };
        seen.push({ shiftId: String(params.shiftId), body });
        current = { ...current, ...body, version: 2 };
        return HttpResponse.json({ shift: current, warnings: [] });
      }),
    );
    const { user } = renderPlan({ view: () => planView([current]) });
    await ready();
    await dragShift(user, lenaShift.id, `${sara}|2026-12-16`);
    await waitFor(() => {
      expect(chipIn(`${sara}|2026-12-16`)).toBeInTheDocument();
    });
    expect(chipIn(`${lena}|2026-12-15`)).toBeNull();
    expect(seen).toEqual([
      { shiftId: lenaShift.id, body: { date: '2026-12-16', assigneeMemberId: sara, version: 1 } },
    ]);
  });

  test('version conflict rolls back and shows the message', async () => {
    installGridLayout();
    server.use(
      patchShift(409, () => ({
        code: 'VERSION_CONFLICT',
        message: '',
        details: { currentVersion: 5 },
      })),
    );
    const { user } = renderPlan({ view: planView() });
    await ready();
    await dragShift(user, lenaShift.id, `${sara}|2026-12-16`);
    expect(await screen.findByText(t('shifts:editor.conflict'))).toBeVisible();
    expect(chipIn(`${lena}|2026-12-15`)).toBeInTheDocument();
    expect(chipIn(`${sara}|2026-12-16`)).toBeNull();
  });

  test('a refused move rolls back and lists the violations from the server', async () => {
    installGridLayout();
    server.use(
      patchShift(422, () => ({
        code: 'LABOR_RULE_VIOLATION',
        message: '',
        details: [
          {
            code: 'OVERLAP',
            severity: 'hard',
            limit: null,
            actual: null,
            conflictingShiftId: null,
          },
        ],
      })),
    );
    const { user } = renderPlan({ view: planView() });
    await ready();
    await dragShift(user, lenaShift.id, `${sara}|2026-12-16`);
    expect(await screen.findByText(t('shifts:violations.OVERLAP'))).toBeVisible();
    expect(chipIn(`${lena}|2026-12-15`)).toBeInTheDocument();
  });

  test('labor violation from the server is shown on the chip', async () => {
    renderPlan({
      view: planView([
        {
          ...lenaShift,
          violations: [
            {
              code: 'REST_PERIOD',
              severity: 'hard',
              limit: 660,
              actual: 420,
              conflictingShiftId: null,
            },
          ],
        },
        testShift({
          id: testId(4),
          date: '2026-12-16',
          assigneeMemberId: sara,
          violations: [
            {
              code: 'WEEKLY_AVERAGE',
              severity: 'soft',
              limit: 2880,
              actual: 3000,
              conflictingShiftId: null,
            },
          ],
        }),
      ]),
    });
    await ready();
    const hard = within(chipIn(`${lena}|2026-12-15`) ?? document.body).getByRole('img');
    expect(hard).toHaveAttribute('data-severity', 'hard');
    expect(hard).toHaveAccessibleName(new RegExp(t('shifts:severity.hard')));
    const soft = within(chipIn(`${sara}|2026-12-16`) ?? document.body).getByRole('img');
    expect(soft).toHaveAttribute('data-severity', 'soft');
  });

  test('Enter on a chip opens the editor', async () => {
    const { user } = renderPlan({ view: planView() });
    await ready();
    chipIn(`${lena}|2026-12-15`)?.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: t('shifts:editor.editTitle') })).toBeVisible();
  });

  test('editors see an under-staffed bar in the day header', async () => {
    renderPlan({
      view: planView([
        testShift({
          id: testId(5),
          date: '2026-12-15',
          startTime: '10:00',
          endTime: '15:00',
          assigneeMemberId: lena,
        }),
      ]),
    });
    server.use(
      http.get(endpointUrl(endpoints.staffingRequirements.list), () =>
        HttpResponse.json([
          {
            id: testId(700),
            weekday: 2,
            startTime: '10:00',
            endTime: '15:00',
            headcount: 2,
            description: null,
          },
        ]),
      ),
    );
    await ready();
    const header = await waitFor(() => {
      const found = document.querySelector('[data-date="2026-12-15"] [data-coverage]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(header).toHaveAttribute('data-coverage', 'under');
    expect(header).toHaveAccessibleName(
      t('app:shiftPlan.coverageWindow', { from: '10:00', to: '15:00', planned: 1, required: 2 }),
    );
  });

  test('workers get no coverage bars', async () => {
    renderPlan({
      role: 'worker',
      view: planView([], {
        canEdit: false,
        plans: [testPlan({ id: testId(300), weekStart: '2026-12-14', status: 'published' })],
      }),
    });
    await readyCalendar();
    expect(document.querySelector('[data-coverage]')).toBeNull();
  });

  test('every failed move is reported, also when drags overlap', async () => {
    installGridLayout();
    const first = testShift({ id: testId(1), date: '2026-12-15', assigneeMemberId: lena });
    const second = testShift({ id: testId(2), date: '2026-12-16', assigneeMemberId: lena });
    server.use(
      http.patch(endpointUrl(endpoints.shifts.update), async ({ params }) => {
        if (params.shiftId === first.id) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
          return HttpResponse.json(
            { code: 'VERSION_CONFLICT', message: '', details: { currentVersion: 5 } },
            { status: 409 },
          );
        }
        return HttpResponse.json({
          shift: { ...second, assigneeMemberId: sara, version: 2 },
          warnings: [],
        });
      }),
    );
    const { user } = renderPlan({ view: planView([first, second]) });
    await ready();
    await dragShift(user, first.id, `${sara}|2026-12-15`);
    await dragShift(user, second.id, `${sara}|2026-12-16`);
    expect(
      await screen.findByText(t('shifts:editor.conflict'), {}, { timeout: 3000 }),
    ).toBeVisible();
    expect(chipIn(`${lena}|2026-12-15`, first.id)).toBeInTheDocument();
  }, 15_000);

  test('refetches and realtime echoes wait while shift writes are in flight', async () => {
    installGridLayout();
    const first = testShift({ id: testId(1), date: '2026-12-15', assigneeMemberId: lena });
    const second = testShift({ id: testId(2), date: '2026-12-16', assigneeMemberId: lena });
    let releaseSecond: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      releaseSecond = resolve;
    });
    let reads = 0;
    server.use(
      http.patch(endpointUrl(endpoints.shifts.update), async ({ params }) => {
        if (params.shiftId === second.id) {
          await gate;
          return HttpResponse.json({
            shift: { ...second, assigneeMemberId: sara, version: 2 },
            warnings: [],
          });
        }
        return HttpResponse.json({
          shift: { ...first, assigneeMemberId: sara, version: 2 },
          warnings: [],
        });
      }),
    );
    const { user } = renderPlan({
      view: () => {
        reads += 1;
        return planView([first, second]);
      },
    });
    await ready();
    await dragShift(user, second.id, `${sara}|2026-12-16`);
    await dragShift(user, first.id, `${sara}|2026-12-15`);
    await waitFor(() => {
      expect(chipIn(`${sara}|2026-12-15`, first.id)).toBeInTheDocument();
    });
    const before = reads;
    act(() => {
      lastSocket().receive(realtimeEvents.shiftsChanged, {
        businessId,
        storeId,
        dates: ['2026-12-15', '2026-12-16'],
      });
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(reads).toBe(before);
    expect(chipIn(`${sara}|2026-12-16`, second.id)).toBeInTheDocument();
    releaseSecond();
    await waitFor(() => {
      expect(reads).toBe(before + 1);
    });
  }, 15_000);

  test('a worker does not see unpublished shifts of a published week', async () => {
    renderPlan({
      role: 'worker',
      view: planView(
        [
          { ...lenaShift, published: true },
          { ...lenaShift, id: testId(8), published: false, startTime: '05:00' },
        ],
        {
          canEdit: false,
          plans: [testPlan({ id: testId(300), weekStart: '2026-12-14', status: 'published' })],
        },
      ),
    });
    await readyCalendar();
    expect(document.querySelectorAll('[data-shift-id]')).toHaveLength(1);
  });

  test('empty cells offer a keyboard reachable add button', async () => {
    renderPlan({ view: planView([]) });
    await ready();
    const button = document.querySelector('[data-cell-key] button');
    expect(button).not.toHaveAttribute('tabindex', '-1');
  });
});
