import type { ScheduleRun } from '@kvnann/gastroflow-contracts';
import { screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';
import { RunSummary } from './run-summary';

function run(spec: Partial<ScheduleRun> = {}): ScheduleRun {
  return {
    id: testId(900),
    storeId: testId(11),
    availabilityRequestId: testId(800),
    from: '2026-12-21',
    to: '2027-01-03',
    status: 'succeeded',
    progress: null,
    options: {
      availabilityRequestId: testId(800),
      replaceDraftShifts: false,
      overtimeMinutesPerWeek: 0,
    },
    summary: {
      solverStatus: 'optimal',
      solveSeconds: 3,
      demandMinutes: 10000,
      coveredMinutes: 9870,
      coveragePermille: 987,
      shiftCount: 42,
      openShiftCount: 3,
      droppedAssignments: 2,
      nonResponderCount: 1,
      pendingAbsenceCount: 0,
      unfilled: [
        { date: '2026-12-22', startTime: '18:00', endTime: '22:00', missing: 1 },
        { date: '2026-12-22', startTime: '10:00', endTime: '12:00', missing: 2 },
      ],
      workers: [
        {
          memberId: testId(401),
          firstName: 'Lena',
          lastName: 'Hoffmann',
          plannedMinutes: 2400,
          targetMinutes: 2400,
          maxMinutes: 2700,
        },
        {
          memberId: testId(402),
          firstName: 'Paul',
          lastName: 'Becker',
          plannedMinutes: 1200,
          targetMinutes: 2400,
          maxMinutes: null,
        },
      ],
    },
    errorCode: null,
    requestedBy: { memberId: testId(900), name: 'Jonas Weber' },
    createdAt: '2026-12-10T08:00:00.000Z',
    finishedAt: '2026-12-10T08:01:00.000Z',
    ...spec,
  };
}

describe('run summary', () => {
  test('shows the coverage with one decimal and the non-responder count', () => {
    renderWithProviders(<RunSummary run={run()} open onClose={() => undefined} />);
    expect(screen.getByText(t('scheduler:result.coverage', { percent: '98,7' }))).toBeVisible();
    const term = screen.getByText(t('scheduler:result.nonResponders'));
    expect(term.nextElementSibling).toHaveTextContent('1');
  });

  test('groups unfilled slots by date and highlights the deviation per worker', () => {
    renderWithProviders(<RunSummary run={run()} open onClose={() => undefined} />);
    expect(screen.getAllByText(/18:00–22:00/)).toHaveLength(1);
    const paul = screen.getByText('Paul Becker').closest('tr');
    expect(paul).toHaveAttribute('data-deviation', 'under');
    expect(within(paul as HTMLElement).getByText('20 h')).toBeVisible();
    expect(screen.getByText('Lena Hoffmann').closest('tr')).not.toHaveAttribute('data-deviation');
  });

  test('a failed run shows the translated error code', () => {
    renderWithProviders(
      <RunSummary
        run={run({ status: 'failed', summary: null, errorCode: 'SOLVER_ERROR' })}
        open
        onClose={() => undefined}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(t('scheduler:errors.SOLVER_ERROR'));
  });
});
