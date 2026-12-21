import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { storePath, storeId } from '@/test/fixtures';
import { endpointUrl } from '@/test/msw';
import { renderTimeTracking } from '@/test/time-tracking-page';
import { t } from '@/test/translate';

function setup(options: { manager?: 'view' | 'edit'; conflict?: boolean } = {}) {
  const bodies: { version?: number; punctualityToleranceMinutes?: number }[] = [];
  let version = 2;
  renderTimeTracking({
    route: storePath('time-tracking/settings'),
    ...(options.manager ? { manager: options.manager } : {}),
    handlers: [
      http.get(endpointUrl(endpoints.timeTrackingSettings.get), () =>
        HttpResponse.json({
          storeId,
          missingClockOutGraceMinutes: 120,
          punctualityToleranceMinutes: 5,
          version,
        }),
      ),
      http.put(endpointUrl(endpoints.timeTrackingSettings.put), async ({ request }) => {
        const body = (await request.json()) as {
          version: number;
          punctualityToleranceMinutes: number;
        };
        bodies.push(body);
        if (options.conflict && bodies.length === 1) {
          version = 3;
          return HttpResponse.json(
            { code: 'VERSION_CONFLICT', message: 'x', details: { currentVersion: 3 } },
            { status: 409 },
          );
        }
        return HttpResponse.json({
          storeId,
          ...body,
          missingClockOutGraceMinutes: 120,
          version: body.version + 1,
        });
      }),
    ],
  });
  return { bodies, user: userEvent.setup() };
}

const toleranceLabel = () => t('timeTracking:settings.punctualityTolerance');

describe('settings form', () => {
  test('refuses a tolerance of 31 and sends nothing', async () => {
    const { bodies, user } = setup();
    const field = await screen.findByLabelText(toleranceLabel());
    await user.clear(field);
    await user.type(field, '31');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    expect(await screen.findByText(t('app:timeTracking.settings.toleranceInvalid'))).toBeVisible();
    expect(bodies).toEqual([]);
  });

  test('sends the version with the new values', async () => {
    const { bodies, user } = setup();
    const field = await screen.findByLabelText(toleranceLabel());
    await user.clear(field);
    await user.type(field, '10');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(bodies).toEqual([
        { missingClockOutGraceMinutes: 120, punctualityToleranceMinutes: 10, version: 2 },
      ]);
    });
  });

  test('a conflict reloads the version and keeps the input for the retry', async () => {
    const { bodies, user } = setup({ conflict: true });
    const field = await screen.findByLabelText(toleranceLabel());
    await user.clear(field);
    await user.type(field, '15');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/neu geladen/);
    expect(field).toHaveValue(15);
    await waitFor(async () => {
      await user.click(screen.getByRole('button', { name: t('common:save') }));
      expect(bodies.at(-1)?.version).toBe(3);
    });
    expect(bodies.at(-1)?.punctualityToleranceMinutes).toBe(15);
  });

  test('a viewer cannot edit', async () => {
    setup({ manager: 'view' });
    expect(await screen.findByLabelText(toleranceLabel())).toBeDisabled();
    expect(screen.queryByRole('button', { name: t('common:save') })).toBeNull();
  });
});
