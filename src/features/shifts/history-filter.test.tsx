import { endpoints } from '@kvnann/gastroflow-contracts';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { endpointUrl, server } from '@/test/msw';
import { renderPlan } from '@/test/plan';
import { location } from '@/test/render';
import { testView } from '@/test/shifts';
import { t } from '@/test/translate';

function requestsOfRange(): { from: string | null; to: string | null }[] {
  const seen: { from: string | null; to: string | null }[] = [];
  server.use(
    http.get(endpointUrl(endpoints.shifts.range), ({ request }) => {
      const url = new URL(request.url);
      seen.push({ from: url.searchParams.get('from'), to: url.searchParams.get('to') });
      return HttpResponse.json(
        testView({
          from: url.searchParams.get('from') ?? '',
          to: url.searchParams.get('to') ?? '',
        }),
      );
    }),
  );
  return seen;
}

describe('history filter', () => {
  test('shows the current four weeks by default without a way back', async () => {
    renderPlan({ view: testView() });
    const seen = requestsOfRange();
    await waitFor(() => {
      expect(seen).toContainEqual({ from: '2026-12-14', to: '2027-01-10' });
    });
    expect(screen.queryByRole('button', { name: t('app:shiftPlan.backToCurrent') })).toBeNull();
  });

  test('an older period is requested from the route search and can be left again', async () => {
    const { user } = renderPlan({ view: testView(), search: '?from=2026-11-02&to=2026-11-29' });
    const seen = requestsOfRange();
    await waitFor(() => {
      expect(seen).toContainEqual({ from: '2026-11-02', to: '2026-11-29' });
    });
    await user.click(await screen.findByRole('button', { name: t('app:shiftPlan.backToCurrent') }));
    await waitFor(() => {
      expect(seen).toContainEqual({ from: '2026-12-14', to: '2027-01-10' });
    });
    expect(location()).not.toContain('from=');
  });

  test('a period longer than 42 days is cut to six weeks', async () => {
    renderPlan({ view: testView(), search: '?from=2026-06-01&to=2026-12-31' });
    const seen = requestsOfRange();
    await waitFor(() => {
      expect(seen).toContainEqual({ from: '2026-06-01', to: '2026-07-12' });
    });
  });

  test('picking a start date writes the route search', async () => {
    renderPlan({ view: testView() });
    const seen = requestsOfRange();
    fireEvent.change(await screen.findByLabelText(t('app:shiftPlan.from')), {
      target: { value: '2026-12-02' },
    });
    await waitFor(() => {
      expect(seen).toContainEqual({ from: '2026-11-30', to: '2027-01-10' });
    });
    expect(location()).toContain('from=2026-11-30');
  });

  test('paging moves the period by a week', async () => {
    const { user } = renderPlan({ view: testView() });
    const seen = requestsOfRange();
    await user.click(await screen.findByRole('button', { name: t('shifts:grid.nextWeek') }));
    await waitFor(() => {
      expect(seen).toContainEqual({ from: '2026-12-21', to: '2027-01-17' });
    });
  });
});
