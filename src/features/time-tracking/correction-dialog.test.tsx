import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { endpointUrl } from '@/test/msw';
import { renderTimeTracking } from '@/test/time-tracking-page';
import { testCorrection, testEntry, testEntryList } from '@/test/time-tracking';
import { t } from '@/test/translate';

const entry = testEntry({ version: 5 });
const adjustName = t('timeTracking:correction.kind.adjust');
const reasonLabel = t('timeTracking:correction.reason');

function setup(
  options: {
    manager?: 'edit';
    lockedMonths?: string[];
    entry?: ReturnType<typeof testEntry>;
    answer?: () => Response;
  } = {},
) {
  const bodies: unknown[] = [];
  renderTimeTracking({
    ...(options.manager ? { manager: options.manager } : {}),
    ...(options.lockedMonths ? { lockedMonths: options.lockedMonths } : {}),
    list: testEntryList({ entries: [options.entry ?? entry] }),
    handlers: [
      http.post(endpointUrl(endpoints.timeCorrections.create), async ({ request }) => {
        bodies.push(await request.json());
        return (
          options.answer?.() ??
          HttpResponse.json(
            { correction: testCorrection(), entry: { ...entry, version: 6, corrected: true } },
            { status: 201 },
          )
        );
      }),
    ],
  });
  return { bodies, user: userEvent.setup() };
}

async function openDialog(user: ReturnType<typeof userEvent.setup>, name = adjustName) {
  await user.click(await screen.findByRole('button', { name }));
  return screen.findByRole('dialog');
}

describe('correction dialog', () => {
  test('adjusting sends the entry version, the new end in UTC and the reason', async () => {
    const { bodies, user } = setup();
    const dialog = await openDialog(user);
    const end = within(dialog).getByLabelText(/Ende Uhrzeit/);
    await user.clear(end);
    await user.type(end, '18:30');
    await user.type(within(dialog).getByLabelText(reasonLabel), 'Ausstempeln vergessen');
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(bodies).toEqual([
        {
          kind: 'adjust',
          entryKey: entry.key,
          version: 5,
          startAt: entry.startAt,
          endAt: '2026-12-15T17:30:00.000Z',
          breaks: [],
          reason: 'Ausstempeln vergessen',
        },
      ]);
    });
  });

  test('an end before the start is refused before anything is sent', async () => {
    const { bodies, user } = setup();
    const dialog = await openDialog(user);
    const end = within(dialog).getByLabelText(/Ende Uhrzeit/);
    await user.clear(end);
    await user.type(end, '07:00');
    await user.type(within(dialog).getByLabelText(reasonLabel), 'Tippfehler');
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    expect(await within(dialog).findByText(/Ende muss nach dem Beginn/)).toBeVisible();
    expect(bodies).toEqual([]);
  });

  test('a manager sees a locked month disabled with the lock message', async () => {
    const { bodies, user } = setup({
      manager: 'edit',
      lockedMonths: ['2026-12'],
      entry: testEntry({ locked: true }),
    });
    const dialog = await openDialog(user);
    expect(await within(dialog).findByText(/Monat abgeschlossen/)).toBeVisible();
    expect(within(dialog).getByRole('button', { name: t('common:save') })).toBeDisabled();
    expect(within(dialog).getByLabelText(reasonLabel)).toBeDisabled();
    expect(bodies).toEqual([]);
  });

  test('the owner sees the post-lock warning and the request is sent', async () => {
    const { bodies, user } = setup({
      lockedMonths: ['2026-12'],
      entry: testEntry({ locked: true }),
    });
    const dialog = await openDialog(user);
    expect(
      await within(dialog).findByText(t('timeTracking:correction.postLockWarning')),
    ).toBeVisible();
    await user.type(within(dialog).getByLabelText(reasonLabel), 'Nachtrag Steuerberater');
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
  });

  test('MONTH_LOCKED answered to a manager is shown inline and keeps the input', async () => {
    const { user } = setup({
      manager: 'edit',
      answer: () => HttpResponse.json({ code: 'MONTH_LOCKED', message: 'x' }, { status: 409 }),
    });
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText(reasonLabel), 'Zu spät');
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(t('errors:MONTH_LOCKED'));
    expect(within(dialog).getByLabelText(reasonLabel)).toHaveValue('Zu spät');
  });

  test('a stale version reloads the entry and the retry sends the new version', async () => {
    let reads = 0;
    const bodies: { version?: number }[] = [];
    renderTimeTracking({
      list: () => {
        reads += 1;
        return testEntryList({ entries: [testEntry({ version: reads === 1 ? 5 : 6 })] });
      },
      handlers: [
        http.post(endpointUrl(endpoints.timeCorrections.create), async ({ request }) => {
          bodies.push((await request.json()) as { version?: number });
          return bodies.length === 1
            ? HttpResponse.json(
                { code: 'VERSION_CONFLICT', message: 'x', details: { currentVersion: 6 } },
                { status: 409 },
              )
            : HttpResponse.json({ correction: testCorrection(), entry: null }, { status: 201 });
        }),
      ],
    });
    const user = userEvent.setup();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText(reasonLabel), 'Korrektur');
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/neu geladen/);
    expect(within(dialog).getByLabelText(reasonLabel)).toHaveValue('Korrektur');
    await waitFor(() => {
      expect(reads).toBeGreaterThan(1);
    });
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(bodies.map((body) => body.version)).toEqual([5, 6]);
    });
  });

  test('voiding sends only the key, the version and the reason', async () => {
    const { bodies, user } = setup({
      answer: () =>
        HttpResponse.json(
          { correction: testCorrection({ kind: 'void', after: null }), entry: null },
          { status: 201 },
        ),
    });
    const dialog = await openDialog(user, t('timeTracking:correction.kind.void'));
    await user.type(within(dialog).getByLabelText(reasonLabel), 'Doppelt erfasst');
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(bodies).toEqual([
        { kind: 'void', entryKey: entry.key, version: 5, reason: 'Doppelt erfasst' },
      ]);
    });
  });

  test('an entry another manager already changed closes the dialog instead of retrying', async () => {
    let gone = false;
    renderTimeTracking({
      list: () => testEntryList({ entries: gone ? [] : [entry] }),
      handlers: [
        http.post(endpointUrl(endpoints.timeCorrections.create), () => {
          gone = true;
          return HttpResponse.json(
            { code: 'VERSION_CONFLICT', message: 'x', details: { currentVersion: 6 } },
            { status: 409 },
          );
        }),
      ],
    });
    const user = userEvent.setup();
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText(reasonLabel), 'Auch korrigiert');
    await user.click(within(dialog).getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(await screen.findByText(t('app:timeTracking.entryChanged'))).toBeVisible();
  });

  test('moving the start into a locked month disables only saving', async () => {
    const { user } = setup({
      manager: 'edit',
      lockedMonths: ['2027-01'],
      entry: testEntry({
        workDate: '2027-02-01',
        startAt: '2027-02-01T08:00:00.000Z',
        endAt: '2027-02-01T16:00:00.000Z',
      }),
    });
    const dialog = await openDialog(user);
    const start = within(dialog).getByLabelText(/Beginn Datum/);
    expect(within(dialog).getByRole('button', { name: t('common:save') })).toBeEnabled();
    await user.clear(start);
    await user.type(start, '2027-01-31');
    expect(await within(dialog).findByText(/Monat abgeschlossen/)).toBeVisible();
    expect(within(dialog).getByRole('button', { name: t('common:save') })).toBeDisabled();
    expect(start).toBeEnabled();
    expect(within(dialog).getByLabelText(reasonLabel)).toBeEnabled();
  });
});
