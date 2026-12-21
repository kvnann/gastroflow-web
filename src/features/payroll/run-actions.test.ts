import { describe, expect, test } from 'vitest';
import { testRun } from '@/test/payroll';
import { runActions } from './run-actions';

const none = { calculate: null, finalize: false, exports: false, createExports: false };

describe('runActions', () => {
  test.each([
    ['no run, locked', null, true, true, { ...none, calculate: 'calculate' }],
    ['draft', testRun(), true, true, { ...none, calculate: 'recalculate', finalize: true }],
    [
      'finalized',
      testRun({ status: 'finalized' }),
      true,
      true,
      { calculate: 'correction', finalize: false, exports: true, createExports: true },
    ],
    [
      'stale finalized',
      testRun({ status: 'finalized', stale: true }),
      true,
      true,
      { calculate: 'correction', finalize: false, exports: true, createExports: true },
    ],
    [
      'exported',
      testRun({ status: 'exported' }),
      true,
      true,
      { calculate: 'correction', finalize: false, exports: true, createExports: true },
    ],
    ['not locked', null, false, true, none],
    ['not locked with draft', testRun(), false, true, none],
    ['superseded', testRun({ status: 'superseded' }), true, true, none],
    ['no edit, draft', testRun(), true, false, none],
    [
      'no edit, finalized',
      testRun({ status: 'finalized' }),
      true,
      false,
      { ...none, exports: true },
    ],
  ] as const)('%s', (_name, run, monthLocked, canEdit, expected) => {
    expect(runActions({ run, monthLocked, canEdit })).toEqual(expected);
  });
});
