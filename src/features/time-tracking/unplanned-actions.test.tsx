import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { endpointUrl } from '@/test/msw';
import { t } from '@/test/translate';
import { renderTimeTracking } from '@/test/time-tracking-page';
import { testEntry, testEntryList } from '@/test/time-tracking';

const pending = testEntry({
  version: 7,
  unplannedMinutes: 90,
  unplanned: { status: 'pending', approvedMinutes: 0, rejectedMinutes: 0, pendingMinutes: 90 },
});
const approved = testEntry({
  version: 8,
  unplannedMinutes: 90,
  unplanned: { status: 'approved', approvedMinutes: 90, rejectedMinutes: 0, pendingMinutes: 0 },
});

function setup(onDecision: (body: unknown) => Response | undefined = () => undefined) {
  const bodies: unknown[] = [];
  let decided = false;
  renderTimeTracking({
    list: () => testEntryList({ entries: [decided ? approved : pending] }),
    handlers: [
      http.post(endpointUrl(endpoints.timeEntries.decideUnplanned), async ({ request }) => {
        const body: unknown = await request.json();
        bodies.push(body);
        const answer = onDecision(body);
        if (answer) return answer;
        decided = true;
        return HttpResponse.json(approved);
      }),
    ],
  });
  return { bodies, user: userEvent.setup() };
}

describe('unplanned actions', () => {
  test('approving sends the entry version and the row then reads approved', async () => {
    const { bodies, user } = setup();
    await user.click(
      await screen.findByRole('button', { name: t('timeTracking:unplanned.approve') }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/90 Min\./)).toBeVisible();
    await user.click(
      within(dialog).getByRole('button', { name: t('timeTracking:unplanned.approve') }),
    );
    await waitFor(() => {
      expect(bodies).toEqual([{ decision: 'approve', version: 7, reason: null }]);
    });
    expect(await screen.findByText(/Genehmigt/)).toBeVisible();
    expect(screen.queryByRole('button', { name: t('timeTracking:unplanned.approve') })).toBeNull();
  });

  test('rejecting without a reason is impossible; with one it is sent', async () => {
    const { bodies, user } = setup(() => HttpResponse.json(pending));
    await user.click(
      await screen.findByRole('button', { name: t('timeTracking:unplanned.reject') }),
    );
    const dialog = await screen.findByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: t('timeTracking:unplanned.reject') });
    expect(submit).toBeDisabled();
    await user.type(within(dialog).getByLabelText(t('timeTracking:unplanned.reasonLabel')), '   ');
    expect(submit).toBeDisabled();
    await user.type(
      within(dialog).getByLabelText(t('timeTracking:unplanned.reasonLabel')),
      'Nicht angeordnet',
    );
    await user.click(submit);
    await waitFor(() => {
      expect(bodies).toEqual([{ decision: 'reject', version: 7, reason: 'Nicht angeordnet' }]);
    });
  });

  test('a stale version keeps the dialog and the reason and says the entry was reloaded', async () => {
    const { user } = setup(() =>
      HttpResponse.json(
        { code: 'VERSION_CONFLICT', message: 'x', details: { currentVersion: 8 } },
        { status: 409 },
      ),
    );
    await user.click(
      await screen.findByRole('button', { name: t('timeTracking:unplanned.reject') }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(t('timeTracking:unplanned.reasonLabel')), 'Nein');
    await user.click(
      within(dialog).getByRole('button', { name: t('timeTracking:unplanned.reject') }),
    );
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/neu geladen/);
    expect(within(dialog).getByLabelText(t('timeTracking:unplanned.reasonLabel'))).toHaveValue(
      'Nein',
    );
  });
});
