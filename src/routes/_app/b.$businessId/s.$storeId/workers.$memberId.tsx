import { ApiError } from '@kvnann/gastroflow-contracts';
import { hasAccess, type Section } from '@kvnann/gastroflow-domain';
import { useQueries, useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MemberVacation } from '@/features/absences/member-vacation';
import { myPermissionsQuery, toActor, useAccess } from '@/features/access/use-access';
import { ContractForm } from '@/features/contracts/contract-form';
import { ContractHistory } from '@/features/contracts/contract-history';
import { PayOverrideForm } from '@/features/contracts/pay-override-form';
import { errorMessage } from '@/features/auth/auth-errors';
import { useMemberships } from '@/features/context/use-memberships';
import { PermissionMatrix } from '@/features/permissions/permission-matrix';
import { LeaveDialog } from '@/features/workers/leave-dialog';
import { MemberProfileCard } from '@/features/workers/member-profile-card';
import { MemberStoresCard } from '@/features/workers/member-stores-card';
import { OwnerActions } from '@/features/workers/owner-actions';
import { memberQuery } from '@/features/workers/use-member-queries';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/workers/$memberId')({
  staticData: { titleKey: 'nav:workers' },
  component: Page,
});

function BackLink() {
  const { t } = useTranslation('app');
  const { businessId, storeId } = Route.useParams();
  return (
    <Link
      to="/b/$businessId/s/$storeId/workers"
      params={{ businessId, storeId }}
      className="text-sm underline"
    >
      {t('workers.detail.back')}
    </Link>
  );
}

/** Whether the signed-in user holds `level` on `section` in each store, by that store's own permissions. */
function useStoreRights(businessId: string, storeIds: string[]) {
  const results = useQueries({
    queries: storeIds.map((id) => myPermissionsQuery(businessId, id)),
  });
  return (storeId: string, section: Section, level: 'view' | 'edit'): boolean => {
    const data = results[storeIds.indexOf(storeId)]?.data;
    return data ? hasAccess(toActor(data), section, level) : false;
  };
}

function Page() {
  const { t } = useTranslation(['app', 'common', 'permissions', 'workers']);
  const { businessId, storeId, memberId } = Route.useParams();
  const access = useAccess();
  const { data: memberships } = useMemberships();
  const { data: member, error, refetch } = useQuery(memberQuery(businessId, memberId));
  const canIn = useStoreRights(
    businessId,
    (member?.stores ?? []).filter((entry) => entry.active).map((entry) => entry.storeId),
  );

  if (error instanceof ApiError && error.status === 404) {
    return (
      <div className="grid justify-items-start gap-3 p-5">
        <PageHeading>{t('app:workers.detail.notFoundTitle')}</PageHeading>
        <p className="text-muted-foreground">{t('app:workers.detail.notFoundDescription')}</p>
        <BackLink />
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="grid justify-items-start gap-2 p-5 text-sm text-destructive">
        {errorMessage(t, error)}
        <Button
          variant="outline"
          onClick={() => {
            void refetch();
          }}
        >
          {t('common:retry')}
        </Button>
      </div>
    );
  }
  if (!member) return <p className="p-5 text-muted-foreground">{t('common:loading')}</p>;

  const active = member.status === 'active';
  const canEdit = access.can('workers', 'edit') && active;
  const mine = memberships?.find((membership) => membership.business.id === businessId);
  const visibleStores = new Set(mine?.stores.map((store) => store.id));
  const storeNames = new Map(mine?.stores.map((store) => [store.id, store.name]));
  const matrices = member.isOwner
    ? []
    : member.stores.filter((entry) => entry.active && visibleStores.has(entry.storeId));

  return (
    <div className="grid gap-4 p-5">
      <BackLink />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeading>
          {member.firstName} {member.lastName}
        </PageHeading>
        <div className="flex gap-2">
          {access.isOwner && active ? (
            <OwnerActions businessId={businessId} member={member} />
          ) : null}
          {canEdit ? (
            <LeaveDialog businessId={businessId} storeId={storeId} member={member} />
          ) : null}
        </div>
      </div>
      <MemberProfileCard member={member} />
      <MemberStoresCard businessId={businessId} member={member} canEdit={canEdit} />
      {access.can('workers', 'view') ? (
        <ContractHistory businessId={businessId} memberId={member.id} />
      ) : null}
      {active && access.can('absences', 'view') ? (
        <MemberVacation
          businessId={businessId}
          storeId={storeId}
          memberId={member.id}
          canEdit={access.can('absences', 'edit')}
        />
      ) : null}
      {canEdit && access.can('payroll', 'edit') ? (
        <ContractForm businessId={businessId} memberId={member.id} />
      ) : null}
      {member.stores
        .filter(
          (entry) =>
            entry.active &&
            visibleStores.has(entry.storeId) &&
            canIn(entry.storeId, 'payroll', 'view'),
        )
        .map((entry) => (
          <PayOverrideForm
            key={entry.storeId}
            businessId={businessId}
            memberId={member.id}
            storeId={entry.storeId}
            storeName={storeNames.get(entry.storeId) ?? '–'}
            canEdit={canEdit && canIn(entry.storeId, 'payroll', 'edit')}
          />
        ))}
      {member.isOwner ? (
        <p className="text-sm text-muted-foreground">{t('permissions:ownerImplicit')}</p>
      ) : (
        matrices.map((entry) => (
          <Card key={entry.storeId}>
            <CardHeader>
              <CardTitle>
                {t('app:permissions.title', { store: storeNames.get(entry.storeId) ?? '–' })}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {canIn(entry.storeId, 'workers', 'view') ? (
                <PermissionMatrix
                  memberId={member.id}
                  storeId={entry.storeId}
                  targetRole={entry.role}
                />
              ) : null}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
