import { screen, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';
import { AuditDiff } from './audit-diff';
import { changedFields } from './changed-fields';

describe('changedFields', () => {
  test('lists only keys whose value differs', () => {
    expect(
      changedFields({ name: 'Alt', city: 'Berlin' }, { name: 'Neu', city: 'Berlin', phone: '1' }),
    ).toEqual([
      { key: 'name', before: 'Alt', after: 'Neu' },
      { key: 'phone', before: undefined, after: '1' },
    ]);
  });

  test('descends into nested objects with dotted keys', () => {
    expect(
      changedFields(
        { address: { city: 'Berlin', zip: '1' } },
        { address: { city: 'Köln', zip: '1' } },
      ),
    ).toEqual([{ key: 'address.city', before: 'Berlin', after: 'Köln' }]);
  });

  test('handles a missing side', () => {
    expect(changedFields(null, { a: 1 })).toEqual([{ key: 'a', before: undefined, after: 1 }]);
  });
});

function renderDiff(props: Partial<React.ComponentProps<typeof AuditDiff>> = {}) {
  renderWithProviders(
    <AuditDiff
      before={{ name: 'Alt', city: 'Berlin' }}
      after={{ name: 'Neu', city: 'Berlin' }}
      {...props}
    />,
  );
}

describe('AuditDiff', () => {
  test('shows only changed keys', () => {
    renderDiff();
    expect(screen.getByText('name')).toBeInTheDocument();
    expect(screen.getByText('Alt')).toBeInTheDocument();
    expect(screen.getByText('Neu')).toBeInTheDocument();
    expect(screen.queryByText('city')).not.toBeInTheDocument();
  });

  test('says so when nothing changed', () => {
    renderDiff({ after: { name: 'Alt', city: 'Berlin' } });
    expect(screen.getByText(t('app:audit.noChanges'))).toBeInTheDocument();
  });

  test('redacted pay figures read as hidden, not as zero or empty', () => {
    renderDiff({
      before: { hourlyRateCents: null, weeklyMinutes: 600 },
      after: { hourlyRateCents: null, weeklyMinutes: 1200 },
      payHidden: true,
    });
    const row = screen.getByText('hourlyRateCents').closest('tr');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getAllByText(t('app:audit.hidden'))).toHaveLength(2);
    expect(screen.getByText('weeklyMinutes')).toBeInTheDocument();
  });

  test('pay keys are shown as values when pay is visible', () => {
    renderDiff({
      before: { hourlyRateCents: 1200 },
      after: { hourlyRateCents: 1450 },
      payHidden: false,
    });
    expect(screen.getByText('1450')).toBeInTheDocument();
    expect(screen.queryByText(t('app:audit.hidden'))).not.toBeInTheDocument();
  });
});
