import { endpoints, type MemberPermissions } from '@kvnann/gastroflow-contracts';
import type { PermissionLevel, Section } from '@kvnann/gastroflow-domain';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  memberPermissions,
  storeId,
  storePath,
  testId,
  testMember,
  testMembership,
} from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

const targetId = testId(500);

type Held = Partial<Record<Section, { level: PermissionLevel; canGrant?: boolean }>>;

interface Setup {
  /** What the signed-in user holds in the store; `owner` for an owner. */
  actor: 'owner' | ReturnType<typeof memberPermissions>;
  held?: Held;
  targetRole?: 'manager' | 'worker';
  /** The member the page shows; defaults to a worker in the store. */
  memberId?: string;
}

function renderMatrix({ actor, held = {}, targetRole = 'worker', memberId = targetId }: Setup) {
  const puts: unknown[] = [];
  const stored: MemberPermissions = {
    memberId,
    storeId,
    role: targetRole,
    grants: Object.entries(held).map(([section, grant]) => ({
      section: section as Section,
      level: grant.level,
      canGrant: grant.canGrant ?? false,
    })),
  };
  server.use(
    http.get(endpointUrl(endpoints.vacationBalances.get), () =>
      HttpResponse.json({
        memberId,
        year: 2026,
        allowance: 24,
        carriedOver: 0,
        carryOverUsed: 0,
        carryOverExpired: 0,
        carryOverExpiresOn: null,
        adjustments: 0,
        taken: 0,
        planned: 0,
        requested: 0,
        remaining: 24,
      }),
    ),
    http.get(endpointUrl(endpoints.vacationAdjustments.list), () => HttpResponse.json([])),
    http.get(endpointUrl(endpoints.members.get), () =>
      HttpResponse.json(
        testMember({ id: memberId, stores: [{ storeId, role: targetRole, active: true }] }),
      ),
    ),
    http.get(endpointUrl(endpoints.permissions.getForMember), () => HttpResponse.json(stored)),
    http.get(endpointUrl(endpoints.contracts.list), () => HttpResponse.json([])),
    http.get(endpointUrl(endpoints.payOverrides.get), () =>
      HttpResponse.json({ payOverride: null }),
    ),
    http.put(endpointUrl(endpoints.permissions.putForMember), async ({ request }) => {
      const body = (await request.json()) as { grants: MemberPermissions['grants'] };
      puts.push(body);
      return HttpResponse.json({ ...stored, grants: body.grants });
    }),
  );
  const isOwner = actor === 'owner';
  renderWithProviders(<AppRouter />, {
    route: storePath(`workers/${memberId}`),
    session: 'authenticated',
    memberships: [
      testMembership({
        businessId,
        name: 'Schneider Gastro',
        owner: isOwner,
        stores: [{ id: storeId, name: 'Stammhaus', role: isOwner ? 'owner' : 'manager' }],
      }),
    ],
    permissions: isOwner ? { isOwner: true, role: null, grants: [] } : actor,
  });
  return { puts, user: userEvent.setup() };
}

const sectionName = (section: Section) => t(`permissions:sections.${section}.name`);

async function cell(section: Section, level: PermissionLevel) {
  return screen.findByRole('radio', {
    name: t('app:permissions.cell', {
      section: sectionName(section),
      level: t(`permissions:levels.${level}`),
    }),
  });
}

const manager = (grants: Parameters<typeof memberPermissions>[1]) =>
  memberPermissions('manager', { workers: 'edit', ...grants });

describe('permission matrix', () => {
  test('manager cannot pick a level above their own', async () => {
    renderMatrix({ actor: manager({ shifts: { level: 'view', canGrant: true } }) });
    expect(await cell('shifts', 'edit')).toBeDisabled();
    expect(await cell('shifts', 'view')).toBeEnabled();
    expect(await cell('shifts', 'none')).toBeEnabled();
  });

  test('cells of a section without the right to grant are disabled', async () => {
    renderMatrix({ actor: manager({ shifts: { level: 'edit', canGrant: true } }) });
    expect(await cell('absences', 'view')).toBeDisabled();
    expect(await cell('absences', 'none')).toBeDisabled();
    expect(await cell('shifts', 'edit')).toBeEnabled();
  });

  test('manager-only sections are locked for workers', async () => {
    renderMatrix({ actor: 'owner' });
    expect(await cell('payroll', 'view')).toBeDisabled();
    expect(await cell('time_tracking', 'edit')).toBeDisabled();
    expect(await cell('shifts', 'edit')).toBeEnabled();
  });

  test('manager-only sections are open for managers', async () => {
    renderMatrix({ actor: 'owner', targetRole: 'manager' });
    expect(await cell('payroll', 'view')).toBeEnabled();
  });

  test('a grant above the manager own level cannot be changed (ADR 0007)', async () => {
    renderMatrix({
      actor: manager({ shifts: { level: 'view', canGrant: true } }),
      held: { shifts: { level: 'edit' } },
    });
    expect(await cell('shifts', 'none')).toBeDisabled();
    expect(await cell('shifts', 'view')).toBeDisabled();
    expect(await cell('shifts', 'edit')).toBeDisabled();
  });

  test('a disabled cell explains why in a tooltip', async () => {
    const { user } = renderMatrix({
      actor: manager({ shifts: { level: 'view', canGrant: true } }),
    });
    const disabled = await cell('shifts', 'edit');
    await user.hover(defined(disabled.parentElement));
    expect(
      (await screen.findAllByText(t('permissions:rejections.EXCEEDS_OWN_LEVEL'))).length,
    ).toBeGreaterThan(0);
  });

  test('the matrix shows the saved grants and saves only the changed sections', async () => {
    const { user, puts } = renderMatrix({
      actor: 'owner',
      held: { shifts: { level: 'view', canGrant: true } },
    });
    expect(await cell('shifts', 'view')).toBeChecked();
    expect(await cell('absences', 'none')).toBeChecked();
    await user.click(await cell('absences', 'edit'));
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    const body = puts[0] as { grants: { section: string; level: string; canGrant: boolean }[] };
    expect(body.grants).toEqual([{ section: 'absences', level: 'edit', canGrant: false }]);
  });

  test('server rejection highlights each refused row with its reason and saves nothing', async () => {
    const { user } = renderMatrix({ actor: 'owner' });
    server.use(
      http.put(endpointUrl(endpoints.permissions.putForMember), () =>
        HttpResponse.json(
          {
            code: 'GRANT_NOT_ALLOWED',
            message: 'GRANT_NOT_ALLOWED',
            details: [
              { section: 'shifts', reason: 'EXCEEDS_OWN_LEVEL' },
              { section: 'absences', reason: 'NO_GRANT_RIGHT' },
            ],
          },
          { status: 403 },
        ),
      ),
    );
    await user.click(await cell('shifts', 'edit'));
    await user.click(await cell('absences', 'view'));
    await user.click(await cell('availability', 'view'));
    await user.click(screen.getByRole('button', { name: t('common:save') }));

    const shiftsRow = defined(screen.getByRole('row', { name: new RegExp(sectionName('shifts')) }));
    expect(
      await within(shiftsRow).findByText(t('permissions:rejections.EXCEEDS_OWN_LEVEL')),
    ).toBeVisible();
    const absencesRow = screen.getByRole('row', { name: new RegExp(sectionName('absences')) });
    expect(within(absencesRow).getByText(t('permissions:rejections.NO_GRANT_RIGHT'))).toBeVisible();
    const availabilityRow = screen.getByRole('row', {
      name: new RegExp(sectionName('availability')),
    });
    expect(within(availabilityRow).queryByText(/./, { selector: '[data-rejection]' })).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent(t('app:permissions.rejected'));
    expect(shiftsRow).toHaveAttribute('aria-invalid', 'true');
    expect(availabilityRow).not.toHaveAttribute('aria-invalid');
  });

  test('the can-grant switch is off-limits at none and untouched sections are not sent', async () => {
    const { user, puts } = renderMatrix({
      actor: 'owner',
      held: { absences: { level: 'none', canGrant: true } },
    });
    const name = t('app:permissions.canGrantFor', { section: sectionName('absences') });
    expect(await screen.findByRole('switch', { name })).toBeDisabled();
    expect(screen.getByRole('switch', { name })).not.toBeChecked();
    await user.click(await cell('shifts', 'view'));
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    const body = puts[0] as { grants: { section: string; canGrant: boolean }[] };
    expect(body.grants).toEqual([{ section: 'shifts', level: 'view', canGrant: false }]);
  });

  test('own permissions are read-only', async () => {
    renderMatrix({ actor: 'owner', memberId: testId(900) });
    expect(await cell('shifts', 'view')).toBeDisabled();
    expect(await cell('shifts', 'none')).toBeDisabled();
    expect(screen.getByText(t('permissions:ownGrantsLocked'))).toBeVisible();
    expect(screen.getByRole('button', { name: t('common:save') })).toBeDisabled();
  });
});

function defined<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('Expected a value');
  return value;
}
