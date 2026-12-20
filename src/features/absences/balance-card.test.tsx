import type { VacationBalance } from '@kvnann/gastroflow-contracts';
import { screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';
import { BalanceCard } from './balance-card';

const balance: VacationBalance = {
  memberId: testId(500),
  year: 2026,
  allowance: 24,
  carriedOver: 2.5,
  carryOverUsed: 0,
  carryOverExpired: 0,
  carryOverExpiresOn: '2026-03-31',
  adjustments: 0,
  taken: 4,
  planned: 3,
  requested: 1,
  remaining: 19.5,
};

describe('balance card', () => {
  test('shows the carried over days with locale decimals and the expiry date', () => {
    renderWithProviders(
      <BalanceCard balance={balance} year={2026} onYearChange={() => undefined} />,
    );
    expect(screen.getByText('2,5 Tage')).toBeVisible();
    expect(screen.getByText('19,5 Tage')).toBeVisible();
    expect(
      screen.getByText(t('absences:balance.carryOverExpires', { date: '31.03.2026' })),
    ).toBeVisible();
  });
});
