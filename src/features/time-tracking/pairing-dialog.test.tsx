import { endpoints } from '@kvnann/gastroflow-contracts';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { storePath, testId } from '@/test/fixtures';
import { endpointUrl } from '@/test/msw';
import { renderTimeTracking } from '@/test/time-tracking-page';
import { testDevice } from '@/test/time-tracking';
import { t } from '@/test/translate';

afterEach(() => {
  vi.useRealTimers();
});

function setup(options: { manager?: 'view' | 'edit'; expiresInSeconds?: number } = {}) {
  const created: unknown[] = [];
  const reads = { devices: 0 };
  const state = { paired: false };
  const revoked: string[] = [];
  const now = Date.now();
  renderTimeTracking({
    route: storePath('time-tracking/devices'),
    ...(options.manager ? { manager: options.manager } : {}),
    handlers: [
      http.get(endpointUrl(endpoints.kioskDevices.list), () => {
        reads.devices += 1;
        return HttpResponse.json([
          testDevice(),
          ...(state.paired ? [testDevice({ id: testId(601), name: 'Bar' })] : []),
        ]);
      }),
      http.post(endpointUrl(endpoints.kioskDevices.createPairingCode), async ({ request }) => {
        created.push(await request.json());
        return HttpResponse.json(
          {
            deviceId: testId(601),
            code: '123456',
            expiresAt: new Date(now + (options.expiresInSeconds ?? 600) * 1000).toISOString(),
          },
          { status: 201 },
        );
      }),
      http.post(endpointUrl(endpoints.kioskDevices.revoke), ({ params }) => {
        revoked.push(String(params.deviceId));
        return HttpResponse.json(testDevice({ status: 'revoked' }));
      }),
    ],
  });
  return { created, revoked, state, reads };
}

describe('pairing dialog', () => {
  test('shows the six digit code with a countdown and closes when it expires', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { created, reads } = setup({ expiresInSeconds: 3 });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(await screen.findByRole('button', { name: t('timeTracking:devices.add') }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(t('timeTracking:devices.name')), 'Tresen');
    await user.click(
      within(dialog).getByRole('button', { name: t('app:timeTracking.devices.createCode') }),
    );
    expect(await within(dialog).findByText('123 456')).toBeVisible();
    expect(created).toEqual([{ name: 'Tresen' }]);
    expect(within(dialog).getByRole('timer')).toHaveTextContent('0:03');
    const before = reads.devices;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    // Closing at 0 s refreshes the list.
    await waitFor(() => {
      expect(reads.devices).toBeGreaterThan(before);
    });
    expect(screen.queryByText('123 456')).toBeNull();
  });

  test('closes when the device shows up as active', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { state } = setup();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(await screen.findByRole('button', { name: t('timeTracking:devices.add') }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(t('timeTracking:devices.name')), 'Bar');
    await user.click(
      within(dialog).getByRole('button', { name: t('app:timeTracking.devices.createCode') }),
    );
    expect(await within(dialog).findByText('123 456')).toBeVisible();
    state.paired = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  test('a viewer sees the list but neither pair nor revoke', async () => {
    setup({ manager: 'view' });
    expect(await screen.findByText('Tresen')).toBeVisible();
    expect(screen.queryByRole('button', { name: t('timeTracking:devices.add') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('timeTracking:devices.revoke') })).toBeNull();
  });

  test('revoking asks for confirmation first', async () => {
    const { revoked } = setup();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: t('timeTracking:devices.revoke') }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Tresen/)).toBeVisible();
    expect(revoked).toEqual([]);
    await user.click(
      within(dialog).getByRole('button', { name: t('timeTracking:devices.revoke') }),
    );
    await waitFor(() => {
      expect(revoked).toEqual([testDevice().id]);
    });
  });
});
