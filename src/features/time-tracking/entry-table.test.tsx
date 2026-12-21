import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { t } from '@/test/translate';
import { renderTimeTracking } from '@/test/time-tracking-page';
import { lena, paul, testEntry, testEntryList } from '@/test/time-tracking';
import { endpoints } from '@kvnann/gastroflow-contracts';
import { endpointUrl } from '@/test/msw';

describe('entry table', () => {
  test('renders the missing clock-out flag and drops a flag it does not know', async () => {
    const entry = testEntry({ endAt: null, state: 'working', flags: ['missing_clock_out'] });
    renderTimeTracking({
      list: testEntryList({ entries: [entry] }),
      handlers: [
        // A newer server may send flags this client has no text for.
        http.get(endpointUrl(endpoints.timeEntries.list), () =>
          HttpResponse.json({
            ...testEntryList({ entries: [entry] }),
            entries: [{ ...entry, flags: ['missing_clock_out', 'brand_new_flag'] }],
          }),
        ),
      ],
    });
    const row = (await screen.findByText(/Lena Hoffmann/)).closest('tr') as HTMLElement;
    expect(within(row).getByText('Ausstempeln fehlt')).toBeVisible();
    expect(within(row).getAllByRole('listitem')).toHaveLength(1);
    expect(within(row).getByText(/09:00–läuft/)).toBeVisible();
  });

  test('shows durations as hours and minutes and the corrected marker', async () => {
    renderTimeTracking({
      list: testEntryList({
        entries: [testEntry({ workedMinutes: 450, plannedOverlapMinutes: 420, corrected: true })],
      }),
    });
    const row = (await screen.findByText(/Lena Hoffmann/)).closest('tr') as HTMLElement;
    expect(within(row).getByText('7:30 h')).toBeVisible();
    expect(within(row).getByText('7:00 h')).toBeVisible();
    expect(within(row).getByText(t('timeTracking:entry.corrected'))).toBeVisible();
  });

  test('lists no-shows and rejected submissions with the translated reject code', async () => {
    const list = testEntryList({
      noShows: [
        {
          shiftId: testId(5),
          memberId: paul,
          member: { firstName: 'Paul', lastName: 'Becker' },
          date: '2026-12-15',
          startTime: '09:00',
          endTime: '17:00',
        },
      ],
      rejected: [
        {
          id: testId(6),
          deviceId: testId(600),
          deviceName: 'Tresen',
          clockCode: 4711,
          member: { memberId: lena, firstName: 'Lena', lastName: 'Hoffmann' },
          type: 'start',
          occurredAt: '2026-12-15T07:55:00.000Z',
          receivedAt: '2026-12-15T07:55:01.000Z',
          code: 'CREDENTIALS_INVALID',
        },
      ],
    });
    // The contracts never carry a PIN; the board must not invent a field for one.
    expect(JSON.stringify(list).toLowerCase()).not.toContain('pin');
    renderTimeTracking({ list });
    expect(await screen.findByText(/Paul Becker/)).toBeVisible();
    expect(
      screen.getByText(new RegExp(t('timeTracking:reject.CREDENTIALS_INVALID'))),
    ).toBeVisible();
    expect(screen.queryByText(/4711/)).toBeNull();
  });

  test('a viewer sees no action buttons', async () => {
    renderTimeTracking({
      manager: 'view',
      list: testEntryList({
        entries: [
          testEntry({
            unplanned: {
              status: 'pending',
              approvedMinutes: 0,
              rejectedMinutes: 0,
              pendingMinutes: 30,
            },
            unplannedMinutes: 30,
          }),
        ],
      }),
    });
    await screen.findByText(/Lena Hoffmann/);
    expect(
      screen.queryByRole('button', { name: t('timeTracking:correction.kind.adjust') }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: t('timeTracking:unplanned.approve') })).toBeNull();
  });
});
