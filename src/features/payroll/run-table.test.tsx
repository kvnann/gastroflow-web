import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { testLine } from '@/test/payroll';
import { RunTable } from './run-table';

describe('RunTable', () => {
  test('shows gross and paid hours; the expanded row lists the items with tax-free amounts', async () => {
    const user = userEvent.setup();
    render(<RunTable lines={[testLine()]} locale="de" />);
    const row = screen.getByText(/Lena Hoffmann/).closest('tr') as HTMLElement;
    expect(within(row).getAllByText(/339,00\s€/).length).toBeGreaterThan(0);
    expect(within(row).getByText('8:00 h', { selector: '[data-col="paid"]' })).toBeVisible();
    await user.click(within(row).getByRole('button', { name: /Details/ }));
    const night = screen.getByText('Nachtzuschlag 40 %').closest('tr') as HTMLElement;
    expect(within(night).getAllByText(/24,00\s€/)).toHaveLength(2);
  });

  test('credits are grouped by kind with their dates and sources', async () => {
    const user = userEvent.setup();
    const dates = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'];
    const line = testLine({
      creditMinutes: { vacation: 1920, sick: 0, holiday: 0, other_paid: 0 },
      credits: dates.map((date, index) => ({
        kind: 'vacation' as const,
        date,
        minutes: 480,
        source: index < 2 ? ('shift' as const) : ('average' as const),
        absenceId: null,
      })),
    });
    render(<RunTable lines={[line]} locale="de" />);
    await user.click(screen.getByRole('button', { name: /Details/ }));
    expect(screen.getAllByText(/nach Schicht/)).toHaveLength(2);
    expect(screen.getAllByText(/nach Tagesdurchschnitt/)).toHaveLength(2);
    expect(screen.getByText(/05\.11\.2026/)).toBeVisible();
  });

  test('a warning code this client does not know is not rendered', async () => {
    const user = userEvent.setup();
    const line = testLine({
      warnings: [
        { code: 'UNPLANNED_PENDING', details: { minutes: 30 } },
        // A newer server may send codes the client has no text for.
        { code: 'BRAND_NEW' as 'OPEN_ENTRY', details: null },
      ],
    });
    render(<RunTable lines={[line]} locale="de" />);
    await user.click(screen.getByRole('button', { name: /Details/ }));
    expect(screen.getByText(/30 ungeplante Minuten/)).toBeVisible();
    expect(screen.queryByText(/BRAND_NEW/)).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  test('half-day vacation warning and dated warnings read as sentences', async () => {
    const user = userEvent.setup();
    const line = testLine({
      warnings: [
        { code: 'VACATION_DAYS_ADJUSTED', details: { absenceId: 'a' } },
        { code: 'OPEN_ENTRY', details: { dates: ['2026-11-03', '2026-11-09'] } },
        { code: 'BELOW_MINIMUM_WAGE', details: { rateCents: 1100, minimumCents: 1282 } },
      ],
    });
    render(<RunTable lines={[line]} locale="de" />);
    await user.click(screen.getByRole('button', { name: /Details/ }));
    expect(screen.getByText(/Urlaubstage dieser Abwesenheit wurden neu gezählt/)).toBeVisible();
    expect(screen.getByText(/halbe Urlaubstage/i)).toBeVisible();
    expect(screen.getByText(/03\.11\.2026, 09\.11\.2026/)).toBeVisible();
    expect(screen.getByText(/11,00\s€ liegt unter dem Mindestlohn von 12,82\s€/)).toBeVisible();
  });
});
