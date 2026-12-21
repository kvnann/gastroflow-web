import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { storePath } from '@/test/fixtures';
import { endpointUrl } from '@/test/msw';
import { renderTimeTracking } from '@/test/time-tracking-page';
import { lena, paul, testCorrection, testEntry, testEntryList } from '@/test/time-tracking';
import { testId } from '@/test/fixtures';
import { testRoster, testView } from '@/test/shifts';
import { t } from '@/test/translate';

describe('worker, flags and day views', () => {
  test('the workers page totals each member and the worker page shows day totals', async () => {
    const entries = [
      testEntry({
        key: testId(1),
        workDate: '2026-12-14',
        workedMinutes: 480,
        plannedOverlapMinutes: 480,
      }),
      testEntry({
        key: testId(2),
        workDate: '2026-12-15',
        workedMinutes: 450,
        plannedOverlapMinutes: 420,
      }),
      testEntry({
        key: testId(3),
        memberId: paul,
        member: { firstName: 'Paul', lastName: 'Becker' },
        workedMinutes: 60,
        plannedOverlapMinutes: 0,
      }),
    ];
    const user = userEvent.setup();
    renderTimeTracking({
      route: storePath('time-tracking/workers?month=2026-12'),
      list: testEntryList({ entries }),
    });
    const lenaRow = (await screen.findByRole('link', { name: /Lena Hoffmann/ })).closest(
      'tr',
    ) as HTMLElement;
    expect(within(lenaRow).getByText('15:30 h')).toBeVisible();
    expect(screen.getByText('Dezember 2026')).toBeVisible();
    await user.click(within(lenaRow).getByRole('link', { name: /Lena Hoffmann/ }));
    expect(
      await screen.findByRole('list', { name: t('app:timeTracking.dayTotals') }),
    ).toBeVisible();
    expect(screen.getByText(/8:00 h/, { selector: 'li' })).toBeVisible();
    expect(lena).toBeDefined();
  });

  test('the flags view asks for flagged entries of the current month, newest first', async () => {
    const queries: URLSearchParams[] = [];
    renderTimeTracking({
      route: storePath('time-tracking/flags'),
      list: testEntryList({
        entries: [
          testEntry({ key: testId(1), startAt: '2026-12-10T08:00:00.000Z', flags: ['late_start'] }),
          testEntry({
            key: testId(2),
            memberId: paul,
            member: { firstName: 'Paul', lastName: 'Becker' },
            startAt: '2026-12-12T08:00:00.000Z',
            flags: ['missing_break'],
          }),
        ],
      }),
      handlers: [
        http.get(endpointUrl(endpoints.timeEntries.list), ({ request }) => {
          queries.push(new URL(request.url).searchParams);
          return HttpResponse.json(
            testEntryList({
              entries: [
                testEntry({
                  key: testId(1),
                  startAt: '2026-12-10T08:00:00.000Z',
                  flags: ['late_start'],
                }),
                testEntry({
                  key: testId(2),
                  member: { firstName: 'Paul', lastName: 'Becker' },
                  startAt: '2026-12-12T08:00:00.000Z',
                  flags: ['missing_break'],
                }),
              ],
            }),
          );
        }),
      ],
    });
    await screen.findByText(/Paul Becker/);
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Paul Becker');
    expect(rows[1]).toHaveTextContent('Lena Hoffmann');
    expect(queries[0]?.get('flagged')).toBe('true');
    expect(queries[0]?.get('from')).toBe('2026-12-01');
    expect(queries[0]?.get('to')).toBe('2026-12-31');
  });

  test('Add time opens the dialog in add mode and sends a member and no entry key', async () => {
    const bodies: unknown[] = [];
    const user = userEvent.setup();
    renderTimeTracking({
      handlers: [
        http.get(endpointUrl(endpoints.shifts.range), () =>
          HttpResponse.json(
            testView({
              roster: [testRoster({ memberId: lena, firstName: 'Lena', lastName: 'Hoffmann' })],
            }),
          ),
        ),
        http.post(endpointUrl(endpoints.timeCorrections.create), async ({ request }) => {
          bodies.push(await request.json());
          return HttpResponse.json(
            { correction: testCorrection({ kind: 'add' }), entry: null },
            { status: 201 },
          );
        }),
      ],
    });
    await user.click(await screen.findByRole('button', { name: t('app:timeTracking.addTime') }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(dialog).getByRole('option', { name: 'Lena Hoffmann' })).toBeInTheDocument();
    });
    await user.selectOptions(
      within(dialog).getByLabelText(t('app:timeTracking.correction.member')),
      lena,
    );
    await user.type(within(dialog).getByLabelText(/Beginn Uhrzeit/), '09:00');
    await user.type(within(dialog).getByLabelText(/Ende Uhrzeit/), '12:00');
    await user.type(
      within(dialog).getByLabelText(t('timeTracking:correction.reason')),
      'Vergessen',
    );
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(bodies).toEqual([
        {
          kind: 'add',
          memberId: lena,
          startAt: '2026-12-15T08:00:00.000Z',
          endAt: '2026-12-15T11:00:00.000Z',
          breaks: [],
          reason: 'Vergessen',
        },
      ]);
    });
  });

  test('the month status is only requested for a real year', async () => {
    const years: string[] = [];
    renderTimeTracking({
      route: storePath('time-tracking'),
      handlers: [
        http.get(endpointUrl(endpoints.monthCloses.list), ({ request }) => {
          years.push(new URL(request.url).searchParams.get('year') ?? '');
          return HttpResponse.json(
            Array.from({ length: 12 }, (_, index) => ({
              month: `2026-${String(index + 1).padStart(2, '0')}`,
              status: 'open',
              lockDueAt: '2027-01-31T23:00:00.000Z',
              lockedAt: null,
              postLockCorrectionCount: 0,
            })),
          );
        }),
      ],
    });
    await screen.findByText(/Offen · schließt am/);
    expect(years.length).toBeGreaterThan(0);
    expect(years.every((year) => Number(year) >= 2020)).toBe(true);
  });
});
