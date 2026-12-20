import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { AppRouter } from '@/router';
import { okStoreGet, storeId, storePath, testStore } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

interface Seen {
  from: string | null;
  to: string | null;
}

function myShifts(shifts: unknown[] = [], seen: Seen[] = []) {
  return http.get(endpointUrl(endpoints.me.shifts), ({ request }) => {
    const url = new URL(request.url);
    seen.push({ from: url.searchParams.get('from'), to: url.searchParams.get('to') });
    return HttpResponse.json(shifts);
  });
}

function renderPage(seen: Seen[] = []) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
  server.use(
    okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
    myShifts([], seen),
  );
  return {
    ...renderWithProviders(<AppRouter />, {
      route: storePath('my-shifts'),
      session: 'authenticated',
    }),
    user: userEvent.setup(),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('my shifts page', () => {
  test('shows the heading and one section per week of the default range', async () => {
    renderPage();
    expect(
      await screen.findByRole('heading', { level: 1, name: t('app:myShifts.title') }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(document.querySelectorAll('[data-week-start]')).toHaveLength(4);
    });
  });

  test('fetches the whole weeks around the default range', async () => {
    const seen: Seen[] = [];
    renderPage(seen);
    await waitFor(() => {
      expect(seen).toHaveLength(1);
    });
    expect(seen[0]).toEqual({ from: '2026-12-14', to: '2027-01-10' });
  });

  test('a new from date refetches the whole weeks it touches', async () => {
    const seen: Seen[] = [];
    const { user } = renderPage(seen);
    const from = await screen.findByLabelText(t('app:shiftPlan.from'));
    await user.clear(from);
    await user.type(from, '2026-12-16');
    await waitFor(() => {
      expect(seen.at(-1)).toEqual({ from: '2026-12-14', to: '2027-01-10' });
    });
  });

  test('renders weeks without shifts with the empty-day text', async () => {
    renderPage();
    await waitFor(() => {
      expect(document.querySelectorAll('[data-week-start]')).toHaveLength(4);
    });
    expect(screen.getAllByText(t('app:shiftPlan.calendar.noWork')).length).toBeGreaterThan(0);
  });
});
