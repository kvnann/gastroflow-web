import { endpoints, realtimeEvents, type ScheduleRun } from '@kvnann/gastroflow-contracts';
import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  memberPermissions,
  okStoreGet,
  storeId,
  storePath,
  testId,
  testStore,
} from '@/test/fixtures';
import { lastSocket } from '@/test/fake-io';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { okEmptyDashboard, okPlanView, testView } from '@/test/shifts';
import { t } from '@/test/translate';
import { pollConfig } from './use-schedule-runs';

const runId = testId(900);
const range = { from: '2026-12-21', to: '2027-01-03' };

function run(spec: Partial<ScheduleRun>): ScheduleRun {
  return {
    id: runId,
    storeId,
    availabilityRequestId: testId(800),
    ...range,
    status: 'running',
    progress: { phase: 'solving', percent: 30 },
    options: {
      availabilityRequestId: testId(800),
      replaceDraftShifts: false,
      overtimeMinutesPerWeek: 0,
    },
    summary: null,
    errorCode: null,
    requestedBy: { memberId: testId(900), name: 'Jonas Weber' },
    createdAt: '2026-12-10T08:00:00.000Z',
    finishedAt: null,
    ...spec,
  };
}

const finished = run({
  status: 'succeeded',
  progress: null,
  finishedAt: '2026-12-10T08:01:00.000Z',
  summary: {
    solverStatus: 'optimal',
    solveSeconds: 3,
    demandMinutes: 1000,
    coveredMinutes: 987,
    coveragePermille: 987,
    shiftCount: 4,
    openShiftCount: 0,
    droppedAssignments: 0,
    nonResponderCount: 1,
    pendingAbsenceCount: 0,
    unfilled: [],
    workers: [],
  },
});

const originalInterval = pollConfig.intervalMs;
beforeEach(() => {
  pollConfig.intervalMs = 50;
});
afterEach(() => {
  pollConfig.intervalMs = originalInterval;
});

function setup(getRun: () => ScheduleRun) {
  server.use(
    okStoreGet([testStore({ id: storeId })]),
    okPlanView(
      testView({
        activeRun: {
          id: runId,
          status: 'running',
          progress: { phase: 'solving', percent: 30 },
          ...range,
        },
      }),
    ),
    ...okEmptyDashboard(),
    http.get(endpointUrl(endpoints.scheduleRuns.get), () => HttpResponse.json(getRun())),
    http.get(endpointUrl(endpoints.scheduleRuns.list), () => HttpResponse.json([])),
  );
  return renderWithProviders(<AppRouter />, {
    route: storePath('shifts'),
    session: 'authenticated',
    permissions: memberPermissions('manager', { shifts: 'edit' }),
  });
}

describe('generation flow', () => {
  test('a polling-only run finishes and opens the summary', async () => {
    let reads = 0;
    setup(() => {
      reads += 1;
      return reads < 3 ? run({}) : finished;
    });
    expect(
      await screen.findByText(t('scheduler:result.coverage', { percent: '98,7' }), undefined, {
        timeout: 4000,
      }),
    ).toBeVisible();
  });

  test('a realtime event without summary still ends with the full result', async () => {
    let done = false;
    setup(() => (done ? finished : run({})));
    await screen.findByRole('progressbar');
    await waitFor(() => {
      expect(lastSocket()).toBeDefined();
    });
    done = true;
    act(() => {
      lastSocket().receive(realtimeEvents.scheduleRunUpdated, {
        businessId,
        storeId,
        run: { id: runId, status: 'succeeded', progress: null, errorCode: null, ...range },
      });
    });
    expect(
      await screen.findByText(t('scheduler:result.coverage', { percent: '98,7' }), undefined, {
        timeout: 4000,
      }),
    ).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
