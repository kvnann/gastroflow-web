import { screen, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { renderPlan } from '@/test/plan';
import { testPlan, testRoster, testShift, testView } from '@/test/shifts';
import { t } from '@/test/translate';

const me = testId(900);
const lena = testId(401);
const roster = [testRoster({ memberId: lena, firstName: 'Lena', lastName: 'Hoffmann' })];

const own = testShift({ id: testId(1), date: '2026-12-14', assigneeMemberId: me });
const open = testShift({ id: testId(2), date: '2026-12-15', assigneeMemberId: null });
const other = testShift({ id: testId(3), date: '2026-12-15', assigneeMemberId: lena });

function calendarView(
  shifts = [own, open, other],
  status: 'draft' | 'published' = 'draft',
  extra: Parameters<typeof testView>[0] = {},
) {
  return testView({
    from: '2026-12-14',
    to: '2026-12-20',
    today: '2026-12-14',
    plans: [testPlan({ id: testId(300), weekStart: '2026-12-14', status })],
    roster,
    shifts,
    ...extra,
  });
}

async function readyCalendar(): Promise<void> {
  await waitFor(() => {
    expect(document.querySelectorAll('[data-week-start]').length).toBeGreaterThan(0);
  });
}

describe('week calendar', () => {
  test('tints the column of today only', async () => {
    renderPlan({ view: calendarView(), planView: 'calendar' });
    await readyCalendar();
    expect(document.querySelector('[data-date="2026-12-14"][data-today]')).not.toBeNull();
    expect(document.querySelector('[data-date="2026-12-15"][data-today]')).toBeNull();
  });

  test('draws own, open and other shifts with their tone and lines', async () => {
    renderPlan({ view: calendarView(), planView: 'calendar' });
    await readyCalendar();
    const ownCard = document.querySelector(`[data-shift-id="${own.id}"]`);
    expect(ownCard).toHaveAttribute('data-tone', 'own');
    expect(ownCard).toHaveTextContent(t('app:shiftPlan.calendar.you'));
    expect(ownCard).toHaveTextContent('09:00–17:00');
    const openCard = document.querySelector(`[data-shift-id="${open.id}"]`);
    expect(openCard).toHaveAttribute('data-tone', 'open');
    expect(openCard).toHaveTextContent(t('app:shiftPlan.calendar.openShift'));
    expect(document.querySelector(`[data-shift-id="${other.id}"]`)).toHaveAttribute(
      'data-tone',
      'other',
    );
  });

  test('marks an unpublished shift as a draft', async () => {
    renderPlan({ view: calendarView(), planView: 'calendar' });
    await readyCalendar();
    expect(document.querySelector(`[data-shift-id="${own.id}"]`)).toHaveAttribute(
      'data-published',
      'false',
    );
  });

  test('a coming empty day of an unpublished week says not published', async () => {
    renderPlan({ view: calendarView(), planView: 'calendar' });
    await readyCalendar();
    expect(screen.getAllByText(t('app:shiftPlan.calendar.notPublished')).length).toBeGreaterThan(0);
  });

  test('an empty day of a published week says no work', async () => {
    renderPlan({ view: calendarView([own], 'published'), planView: 'calendar' });
    await readyCalendar();
    expect(screen.getAllByText(t('app:shiftPlan.calendar.noWork')).length).toBeGreaterThan(0);
  });

  test('a worker sees no unpublished week and no drafts', async () => {
    renderPlan({
      role: 'worker',
      planView: 'calendar',
      view: calendarView([own], 'draft', { canEdit: false }),
    });
    await waitFor(() => {
      expect(screen.getByText(t('app:shiftPlan.noPublishedWeeks'))).toBeInTheDocument();
    });
  });

  test('an editor opens the shift editor from a card', async () => {
    const { user } = renderPlan({ view: calendarView(), planView: 'calendar' });
    await readyCalendar();
    const card = document.querySelector<HTMLElement>(`[data-shift-id="${own.id}"]`);
    if (!card) throw new Error('card missing');
    await user.click(card);
    expect(
      await screen.findByRole('dialog', { name: t('shifts:editor.editTitle') }),
    ).toBeInTheDocument();
  });

  test('an editor adds a shift from a day column that is not past', async () => {
    const { user } = renderPlan({ view: calendarView(), planView: 'calendar' });
    await readyCalendar();
    const buttons = document.querySelectorAll('[role="gridcell"] button[aria-label]');
    expect(buttons).toHaveLength(7);
    await user.click(buttons[0] as HTMLElement);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  test('a worker gets no add buttons and no interactive cards', async () => {
    renderPlan({
      role: 'worker',
      planView: 'calendar',
      view: calendarView([own], 'published', { canEdit: false }),
    });
    await readyCalendar();
    expect(screen.queryByRole('button', { name: t('shifts:grid.addShift') })).toBeNull();
    expect(document.querySelector(`[data-shift-id="${own.id}"]`)?.tagName).not.toBe('BUTTON');
  });
});
