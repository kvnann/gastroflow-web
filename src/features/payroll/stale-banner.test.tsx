import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { testRun } from '@/test/payroll';
import { t } from '@/test/translate';
import { StaleBanner } from './stale-banner';

describe('StaleBanner', () => {
  test('a stale finalized run points to a correction run', () => {
    render(<StaleBanner run={testRun({ status: 'finalized', stale: true })} />);
    expect(screen.getByRole('status')).toHaveTextContent(t('app:payroll.stale.active'));
  });

  test('a run that is not stale shows nothing', () => {
    render(<StaleBanner run={testRun({ status: 'finalized' })} />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
