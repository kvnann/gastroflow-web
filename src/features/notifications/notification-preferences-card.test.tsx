import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

test('saves the push toggle and the email choice at once', async () => {
  const saved: unknown[] = [];
  server.use(
    http.put(endpointUrl(endpoints.notifications.putPreferences), async ({ request }) => {
      const body = await request.json();
      saved.push(body);
      return HttpResponse.json(body);
    }),
  );
  const user = userEvent.setup();
  renderWithProviders(<AppRouter />, { route: '/account', session: 'authenticated' });
  await user.click(
    await screen.findByRole('checkbox', { name: new RegExp(t('notifications:preferences.push')) }),
  );
  await waitFor(() => {
    expect(saved).toEqual([{ push: false, email: 'fallback' }]);
  });
  await user.click(
    await screen.findByRole('radio', { name: t('notifications:preferences.emailAlways') }),
  );
  await waitFor(() => {
    expect(saved).toEqual([
      { push: false, email: 'fallback' },
      { push: false, email: 'always' },
    ]);
  });
  expect(screen.getByText(t('app:notificationPreferences.pushHint'))).toBeVisible();
});
