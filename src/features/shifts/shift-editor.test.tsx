import { endpoints, type Shift } from '@kvnann/gastroflow-contracts';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { businessId, storeId, testId } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { chipIn, renderPlan } from '@/test/plan';
import { testPlan, testRoster, testShift, testView } from '@/test/shifts';
import { t } from '@/test/translate';

const lena = testId(401);
const sara = testId(402);
const roster = [
  testRoster({ memberId: lena, firstName: 'Lena', lastName: 'Hoffmann' }),
  testRoster({ memberId: sara, firstName: 'Sara', lastName: 'Becker' }),
];

function planView(shifts: Shift[]) {
  return testView({
    plans: [testPlan({ id: testId(300), weekStart: '2026-12-14', status: 'draft' })],
    roster,
    shifts,
  });
}

const lenaShift = testShift({
  id: testId(1),
  date: '2026-12-15',
  startTime: '08:00',
  endTime: '18:00',
  plannedBreakMinutes: 0,
  assigneeMemberId: lena,
});

async function ready(): Promise<void> {
  await screen.findAllByRole('rowheader');
}

async function openEditor(user: ReturnType<typeof renderPlan>['user'], shift: Shift) {
  await ready();
  chipIn(`${shift.assigneeMemberId ?? 'open'}|${shift.date}`, shift.id)?.focus();
  await user.keyboard('{Enter}');
  return screen.findByRole('dialog', { name: t('shifts:editor.editTitle') });
}

describe('shift editor', () => {
  test('creates a shift from an empty cell with the minimum length', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(endpointUrl(endpoints.shifts.create), async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        bodies.push(body);
        return HttpResponse.json({
          shift: testShift({
            id: testId(9),
            date: '2026-12-16',
            assigneeMemberId: lena,
            startTime: '09:00',
            endTime: '13:00',
          }),
          warnings: [],
        });
      }),
    );
    const { user } = renderPlan({ view: planView([]) });
    await ready();
    const cell =
      document.querySelector<HTMLElement>(`[data-cell-key="${lena}|2026-12-16"]`) ?? document.body;
    await user.click(within(cell).getByRole('button', { name: t('shifts:grid.addShift') }));
    const dialog = await screen.findByRole('dialog', { name: t('shifts:editor.createTitle') });
    expect(
      within(dialog).getByLabelText(t('shifts:editor.start'), { selector: 'input' }),
    ).toHaveValue('09:00');
    expect(
      within(dialog).getByLabelText(t('shifts:editor.end'), { selector: 'input' }),
    ).toHaveValue('13:00');
    expect(within(dialog).getByLabelText(t('shifts:editor.member'))).toHaveValue(lena);
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(bodies).toEqual([
      {
        date: '2026-12-16',
        startTime: '09:00',
        endTime: '13:00',
        plannedBreakMinutes: 0,
        description: null,
        assigneeMemberId: lena,
      },
    ]);
  });

  test('suggested break fills 45 minutes for a 10-hour span', async () => {
    const { user } = renderPlan({ view: planView([lenaShift]) });
    const dialog = await openEditor(user, lenaShift);
    await user.click(
      within(dialog).getByRole('button', {
        name: t('shifts:editor.suggestedBreak', { minutes: 45 }),
      }),
    );
    expect(within(dialog).getByLabelText(t('shifts:editor.break'))).toHaveValue(45);
  });

  test('unassigning sends a null assignee with the version', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.patch(endpointUrl(endpoints.shifts.update), async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({
          shift: { ...lenaShift, assigneeMemberId: null, version: 2 },
          warnings: [],
        });
      }),
    );
    const { user } = renderPlan({ view: planView([lenaShift]) });
    const dialog = await openEditor(user, lenaShift);
    await user.selectOptions(
      within(dialog).getByLabelText(t('shifts:editor.member')),
      t('shifts:editor.openShift'),
    );
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(bodies).toEqual([{ assigneeMemberId: null, version: 1 }]);
  });

  test('lists the rule violations of the draft while editing', async () => {
    const saras = testShift({
      id: testId(2),
      date: '2026-12-15',
      startTime: '10:00',
      endTime: '14:00',
      assigneeMemberId: sara,
    });
    const { user } = renderPlan({ view: planView([lenaShift, saras]) });
    const dialog = await openEditor(user, lenaShift);
    await user.selectOptions(
      within(dialog).getByLabelText(t('shifts:editor.member')),
      'Sara Becker',
    );
    expect(await within(dialog).findByText(t('shifts:violations.OVERLAP'))).toBeVisible();
  });

  test('deleting asks first and sends the version', async () => {
    const seen: string[] = [];
    let remaining = [lenaShift];
    server.use(
      http.delete(endpointUrl(endpoints.shifts.remove), ({ request }) => {
        seen.push(new URL(request.url).search);
        remaining = [];
        return HttpResponse.json({});
      }),
    );
    const { user } = renderPlan({ view: () => planView(remaining) });
    const dialog = await openEditor(user, lenaShift);
    await user.click(within(dialog).getByRole('button', { name: t('shifts:editor.delete') }));
    const confirm = await screen.findByRole('alertdialog');
    await user.click(within(confirm).getByRole('button', { name: t('shifts:editor.delete') }));
    await waitFor(() => {
      expect(chipIn(`${lena}|2026-12-15`)).toBeNull();
    });
    expect(seen).toEqual(['?version=1']);
  });

  test('a version conflict keeps the editor open and shows the other manager version', async () => {
    let stored = lenaShift;
    server.use(
      http.patch(endpointUrl(endpoints.shifts.update), () => {
        stored = { ...stored, startTime: '10:00', version: 5 };
        return HttpResponse.json(
          { code: 'VERSION_CONFLICT', message: '', details: { currentVersion: 5 } },
          { status: 409 },
        );
      }),
    );
    const { user } = renderPlan({ view: () => planView([stored]) });
    const dialog = await openEditor(user, lenaShift);
    const note = within(dialog).getByLabelText(t('shifts:editor.note'));
    await user.type(note, 'Lieferung');
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    expect(await within(dialog).findByText(t('shifts:editor.conflict'))).toBeVisible();
    expect(within(dialog).getByLabelText(t('shifts:editor.note'))).toHaveValue('Lieferung');
    await user.click(within(dialog).getByRole('button', { name: t('app:shiftPlan.loadLatest') }));
    expect(
      within(dialog).getByLabelText(t('shifts:editor.start'), { selector: 'input' }),
    ).toHaveValue('10:00');
    expect(within(dialog).getByLabelText(t('shifts:editor.note'))).toHaveValue('');
  });

  test('a newer server version keeps unsaved input and the save carries the old version', async () => {
    let stored = lenaShift;
    const bodies: Record<string, unknown>[] = [];
    server.use(
      http.patch(endpointUrl(endpoints.shifts.update), async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>);
        return HttpResponse.json(
          { code: 'VERSION_CONFLICT', message: '', details: { currentVersion: 2 } },
          { status: 409 },
        );
      }),
    );
    const { user, queryClient } = renderPlan({ view: () => planView([stored]) });
    const dialog = await openEditor(user, lenaShift);
    const note = within(dialog).getByLabelText(t('shifts:editor.note'));
    await user.type(note, 'Lieferung');
    stored = { ...stored, startTime: '10:00', version: 2 };
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'shifts'] });
    });
    expect(await within(dialog).findByText(t('shifts:editor.conflict'))).toBeVisible();
    expect(within(dialog).getByLabelText(t('shifts:editor.note'))).toHaveValue('Lieferung');
    expect(
      within(dialog).getByLabelText(t('shifts:editor.start'), { selector: 'input' }),
    ).toHaveValue('08:00');
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ description: 'Lieferung', version: 1 });
  });

  test('a clean form takes the values of a newer server version', async () => {
    let stored = lenaShift;
    const { user, queryClient } = renderPlan({ view: () => planView([stored]) });
    const dialog = await openEditor(user, lenaShift);
    stored = { ...stored, startTime: '10:00', version: 2 };
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'shifts'] });
    });
    await waitFor(() => {
      expect(
        within(dialog).getByLabelText(t('shifts:editor.start'), { selector: 'input' }),
      ).toHaveValue('10:00');
    });
    expect(within(dialog).queryByText(t('shifts:editor.conflict'))).toBeNull();
  });

  test('a time in the daylight saving gap is explained', async () => {
    const { user } = renderPlan({ view: planView([lenaShift]) });
    const dialog = await openEditor(user, lenaShift);
    fireEvent.change(within(dialog).getByLabelText(t('shifts:editor.date')), {
      target: { value: '2026-03-29' },
    });
    fireEvent.change(
      within(dialog).getByLabelText(t('shifts:editor.start'), { selector: 'input' }),
      {
        target: { value: '02:30' },
      },
    );
    fireEvent.change(within(dialog).getByLabelText(t('shifts:editor.end'), { selector: 'input' }), {
      target: { value: '03:00' },
    });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      t('app:shiftPlan.invalidTime'),
    );
    expect(within(dialog).getByRole('button', { name: t('common:save') })).toBeDisabled();
  });
});
