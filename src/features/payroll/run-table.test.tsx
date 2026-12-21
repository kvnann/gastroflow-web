import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { t } from '@/test/translate';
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

  test('the totals row sits under the columns it belongs to', () => {
    render(
      <RunTable
        lines={[testLine()]}
        locale="de"
        totals={{
          grossCents: 33900,
          paidMinutes: 480,
          creditMinutes: 60,
          surchargeCents: 2400,
          taxFreeCents: 2400,
        }}
      />,
    );
    const headers = screen.getAllByRole('columnheader');
    const footer = screen.getByText(t('app:payroll.col.totals')).closest('tr') as HTMLElement;
    // Column index of each footer cell, with colSpans counted.
    const positions = new Map<string, number>();
    let column = 0;
    for (const cell of Array.from(footer.children)) {
      positions.set(cell.textContent, column);
      column += (cell as HTMLTableCellElement).colSpan;
    }
    const index = (label: string): number =>
      headers.findIndex((header) => header.textContent === label);
    expect(column).toBe(headers.length);
    expect(positions.get('339,00\u00a0€')).toBe(index(t('payroll:columns.gross')));
    expect(positions.get('24,00\u00a0€')).toBe(index(t('payroll:columns.taxFree')));
    expect(positions.get('8:00 h')).toBe(index(t('payroll:columns.paid')));
    expect(positions.get('1:00 h')).toBe(index(t('payroll:columns.credits')));
  });

  test('a legal-risk warning makes the chip stand out', () => {
    render(
      <RunTable
        lines={[
          testLine({
            warnings: [
              { code: 'BELOW_MINIMUM_WAGE', details: { rateCents: 1000, minimumCents: 1282 } },
            ],
          }),
        ]}
        locale="de"
      />,
    );
    expect(screen.getByText(/1 Warnung/)).toHaveClass('text-destructive');
  });

  test('severe warnings are listed first in the detail', async () => {
    const user = userEvent.setup();
    render(
      <RunTable
        lines={[
          testLine({
            warnings: [
              { code: 'UNPLANNED_PENDING', details: { minutes: 30 } },
              { code: 'MINIJOB_CAP_EXCEEDED', details: { grossCents: 61800, capCents: 53600 } },
            ],
          }),
        ]}
        locale="de"
      />,
    );
    await user.click(screen.getByRole('button', { name: /Details/ }));
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent(/Minijob-Grenze/);
    expect(items[0]).toHaveTextContent(/Grenze 536,00/);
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
