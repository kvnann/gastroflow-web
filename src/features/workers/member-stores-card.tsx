import type { Member } from '@kvnann/gastroflow-contracts';
import type { StoreRole } from '@kvnann/gastroflow-domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { errorMessage } from '@/features/auth/auth-errors';
import { useMemberships } from '@/features/context/use-memberships';
import { useInvitableStores } from './use-invitable-stores';
import { useAssignStore, useUnassignStore } from './use-member-queries';

const selectClass =
  'h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs disabled:opacity-50 dark:bg-input/30';

/** The stores a member works in with their role there; the user changes only stores where they may edit workers. */
export function MemberStoresCard({
  businessId,
  member,
  canEdit,
}: {
  businessId: string;
  member: Member;
  canEdit: boolean;
}) {
  const { t } = useTranslation(['workers', 'app']);
  const { data: memberships } = useMemberships();
  const { stores: editable } = useInvitableStores(businessId);
  const assign = useAssignStore(businessId, member.id);
  const unassign = useUnassignStore(businessId, member.id);
  const [error, setError] = useState<string | null>(null);
  const [newStore, setNewStore] = useState('');
  const [newRole, setNewRole] = useState<StoreRole>('worker');

  const storeNames = new Map(
    memberships
      ?.find((membership) => membership.business.id === businessId)
      ?.stores.map((store) => [store.id, store.name]) ?? [],
  );
  const assigned = new Set(member.stores.map((entry) => entry.storeId));
  const free = editable.filter((store) => !assigned.has(store.id));
  const chosen = free.find((store) => store.id === newStore) ?? free[0];
  const roleOptions = (managerAllowed: boolean): StoreRole[] =>
    managerAllowed ? ['worker', 'manager'] : ['worker'];

  const run = async (action: () => Promise<unknown>, done: string): Promise<void> => {
    setError(null);
    try {
      await action();
      toast.success(done);
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('workers:storeAssignments.title')}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {member.isOwner ? (
          <p className="text-sm text-muted-foreground">
            {t('app:workers.detail.stores.ownerNoStores')}
          </p>
        ) : member.stores.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('workers:storeAssignments.empty')}</p>
        ) : (
          <ul className="grid gap-2">
            {member.stores.map((entry) => {
              const name = storeNames.get(entry.storeId) ?? '–';
              const manage = editable.find((store) => store.id === entry.storeId);
              const mayChange = canEdit && manage !== undefined;
              return (
                <li key={entry.storeId} className="flex flex-wrap items-center gap-3">
                  <span className="min-w-40 font-medium">
                    {name}
                    {entry.active ? null : (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {t('workers:storeAssignments.inactive')}
                      </span>
                    )}
                  </span>
                  {mayChange ? (
                    <>
                      <select
                        aria-label={t('app:workers.detail.stores.roleOf', { store: name })}
                        className={selectClass}
                        value={entry.role}
                        disabled={
                          assign.isPending || (entry.role === 'manager' && !manage.canInviteManager)
                        }
                        onChange={(event) => {
                          const role = event.target.value as StoreRole;
                          void run(
                            () => assign.mutateAsync({ storeId: entry.storeId, role }),
                            t('workers:storeAssignments.saved'),
                          );
                        }}
                      >
                        {roleOptions(manage.canInviteManager || entry.role === 'manager').map(
                          (role) => (
                            <option key={role} value={role}>
                              {t(`workers:roles.${role}`)}
                            </option>
                          ),
                        )}
                      </select>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={unassign.isPending}
                        aria-label={`${t('workers:storeAssignments.remove')}: ${name}`}
                        onClick={() => {
                          void run(
                            () => unassign.mutateAsync(entry.storeId),
                            t('app:workers.detail.stores.removed'),
                          );
                        }}
                      >
                        {t('workers:storeAssignments.remove')}
                      </Button>
                    </>
                  ) : (
                    <span>{t(`workers:roles.${entry.role}`)}</span>
                  )}
                  {mayChange && entry.role === 'manager' ? (
                    <p className="basis-full text-xs text-muted-foreground">
                      {t('app:workers.detail.stores.demoteHint')}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {canEdit && !member.isOwner ? (
          chosen ? (
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                const role = chosen.canInviteManager ? newRole : 'worker';
                void run(
                  () => assign.mutateAsync({ storeId: chosen.id, role }),
                  t('workers:storeAssignments.saved'),
                ).then(() => {
                  setNewStore('');
                });
              }}
            >
              <label className="grid gap-1 text-sm">
                {t('app:workers.detail.stores.store')}
                <select
                  className={selectClass}
                  value={chosen.id}
                  onChange={(event) => {
                    setNewStore(event.target.value);
                  }}
                >
                  {free.map((store) => (
                    <option key={store.id} value={store.id}>
                      {store.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                {t('app:workers.detail.stores.role')}
                <select
                  className={selectClass}
                  value={chosen.canInviteManager ? newRole : 'worker'}
                  onChange={(event) => {
                    setNewRole(event.target.value as StoreRole);
                  }}
                >
                  {roleOptions(chosen.canInviteManager).map((role) => (
                    <option key={role} value={role}>
                      {t(`workers:roles.${role}`)}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit" disabled={assign.isPending}>
                {t('workers:storeAssignments.add')}
              </Button>
              {chosen.canInviteManager ? null : (
                <p className="basis-full text-xs text-muted-foreground">
                  {t('app:workers.detail.stores.managerRestricted')}
                </p>
              )}
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t('app:workers.detail.stores.noneLeft')}
            </p>
          )
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
