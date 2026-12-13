import { describe, expect, test } from 'vitest';
import { memberPermissions, ownerPermissions, testId } from '@/test/fixtures';
import { checkGrantAs, toActor } from './use-access';

const worker = { memberId: testId(77), role: 'worker' } as const;
const manager = toActor(
  memberPermissions('manager', { workers: { level: 'view', canGrant: true } }),
);
const none = { level: 'none', canGrant: false } as const;
const view = { level: 'view', canGrant: false } as const;
const edit = { level: 'edit', canGrant: false } as const;

describe('toActor', () => {
  test('maps the grant list to a record by section', () => {
    expect(manager).toEqual({
      isOwner: false,
      role: 'manager',
      grants: { workers: { level: 'view', canGrant: true } },
    });
  });

  test('owners carry no grants of their own', () => {
    expect(toActor(ownerPermissions)).toEqual({ isOwner: true, role: null, grants: {} });
  });
});

describe('checkGrantAs', () => {
  test('allows a grant within the manager level', () => {
    expect(checkGrantAs(manager, testId(1), worker, 'workers', view, none)).toEqual({ ok: true });
  });

  test('passes the current grant: a manager cannot lower what is above their own level', () => {
    expect(checkGrantAs(manager, testId(1), worker, 'workers', view, edit)).toEqual({
      ok: false,
      reason: 'EXCEEDS_OWN_LEVEL',
    });
  });

  test('without a current grant the same change would look allowed', () => {
    expect(checkGrantAs(manager, testId(1), worker, 'workers', view)).toEqual({ ok: true });
  });

  test('workers never get manager-only sections', () => {
    const owner = toActor(ownerPermissions);
    expect(checkGrantAs(owner, testId(1), worker, 'payroll', view, none)).toEqual({
      ok: false,
      reason: 'MANAGER_ONLY_SECTION',
    });
  });
});
