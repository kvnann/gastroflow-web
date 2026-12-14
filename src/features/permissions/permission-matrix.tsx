import {
  ApiError,
  grantNotAllowedDetailsSchema,
  type MemberPermissions,
} from '@kvnann/gastroflow-contracts';
import {
  permissionLevels,
  sections,
  type Grant,
  type GrantRejection,
  type PermissionLevel,
  type Section,
  type StoreRole,
} from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { checkGrantAs, myPermissionsQuery, toActor } from '@/features/access/use-access';
import { errorMessage } from '@/features/auth/auth-errors';
import { useMemberships } from '@/features/context/use-memberships';
import { useStoreContext } from '@/features/context/use-store-context';
import { memberPermissionsQuery, useSavePermissions } from '@/features/workers/use-member-queries';
import { cn } from '@/lib/utils';

type Draft = Record<Section, Grant>;

function toDraft(saved: MemberPermissions | undefined): Draft {
  const draft = Object.fromEntries(
    sections.map((section) => [section, { level: 'none', canGrant: false }]),
  ) as Draft;
  for (const grant of saved?.grants ?? [])
    draft[grant.section] = { level: grant.level, canGrant: grant.canGrant };
  return draft;
}

function sameGrant(a: Grant, b: Grant): boolean {
  return a.level === b.level && a.canGrant === b.canGrant;
}

/** Shows `reason` as a tooltip on a control that is disabled; a disabled input never receives hover itself. */
function Explained({ reason, children }: { reason: string | null; children: React.ReactNode }) {
  if (!reason) return <span className="inline-flex">{children}</span>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex cursor-not-allowed rounded-sm opacity-60">
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}

/**
 * The grants of one member in one store: a level per section (none, view, edit) and whether they
 * may pass it on. A control is enabled only if the shared domain rules would let the signed-in
 * user make that change; the API decides in the end and its per-section refusals mark the rows.
 */
export function PermissionMatrix({
  memberId,
  storeId,
  targetRole,
}: {
  memberId: string;
  storeId: string;
  targetRole: StoreRole;
}) {
  const { t } = useTranslation(['permissions', 'common', 'app']);
  const businessId = useStoreContext()?.businessId ?? '';
  const { data: memberships } = useMemberships();
  const { data: mine } = useQuery({
    ...myPermissionsQuery(businessId, storeId),
    enabled: businessId !== '',
  });
  const { data: saved, error: loadError } = useQuery({
    ...memberPermissionsQuery(businessId, storeId, memberId),
    enabled: businessId !== '',
  });
  const save = useSavePermissions(businessId, storeId, memberId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [rejections, setRejections] = useState<Map<Section, GrantRejection>>(new Map());
  const [failure, setFailure] = useState<string | null>(null);

  const granterMemberId =
    memberships?.find((membership) => membership.business.id === businessId)?.memberId ?? '';
  const isSelf = granterMemberId === memberId;
  const actor = mine ? toActor(mine) : null;
  const stored = toDraft(saved);
  const values = draft ?? stored;
  const dirty = sections.some((section) => !sameGrant(values[section], stored[section]));

  const verdict = (section: Section, requested: Grant): string | null => {
    if (!actor) return t('common:loading');
    const result = checkGrantAs(
      actor,
      granterMemberId,
      { memberId, role: targetRole },
      section,
      requested,
      stored[section],
    );
    return result.ok ? null : t(`permissions:rejections.${result.reason}`);
  };

  const change = (section: Section, next: Grant): void => {
    setDraft({ ...values, [section]: next });
  };

  const submit = async (): Promise<void> => {
    setFailure(null);
    setRejections(new Map());
    try {
      await save.mutateAsync({
        // Sections left alone are not sent, so a change made meanwhile by someone else survives.
        grants: sections
          .filter((section) => !sameGrant(values[section], stored[section]))
          .map((section) => ({
            section,
            level: values[section].level,
            canGrant: values[section].level === 'none' ? false : values[section].canGrant,
          })),
      });
      setDraft(null);
      toast.success(t('permissions:saved'));
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'GRANT_NOT_ALLOWED') {
        const details = grantNotAllowedDetailsSchema.safeParse(caught.details);
        setRejections(
          new Map(details.success ? details.data.map((e) => [e.section, e.reason]) : []),
        );
        setFailure(t('app:permissions.rejected'));
        return;
      }
      setFailure(errorMessage(t, caught));
    }
  };

  if (loadError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t('app:permissions.loadError')}
      </p>
    );
  }
  if (!saved || !mine) return <p className="text-muted-foreground">{t('common:loading')}</p>;

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {isSelf ? (
        <p className="text-sm text-muted-foreground">{t('permissions:ownGrantsLocked')}</p>
      ) : null}
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b">
            <th scope="col" className="py-2 pr-4 font-medium">
              {t('app:permissions.section')}
            </th>
            {permissionLevels.map((level) => (
              <th key={level} scope="col" className="px-3 py-2 text-center font-medium">
                {t(`permissions:levels.${level}`)}
              </th>
            ))}
            <th scope="col" className="px-3 py-2 text-center font-medium">
              {t('permissions:canGrant')}
            </th>
          </tr>
        </thead>
        <tbody>
          {sections.map((section) => {
            const value = values[section];
            const rejection = rejections.get(section);
            const name = t(`permissions:sections.${section}.name`);
            const toggled = { level: value.level, canGrant: !value.canGrant };
            const toggleReason =
              value.level === 'none'
                ? t('permissions:rejections.CANNOT_DELEGATE_WITHOUT_ACCESS')
                : verdict(section, toggled);
            return (
              <tr
                key={section}
                aria-label={name}
                {...(rejection ? { 'aria-invalid': true } : {})}
                className={cn('border-b align-top', rejection && 'bg-destructive/5')}
              >
                <th scope="row" className="py-2 pr-4 font-normal">
                  <div className="font-medium">{name}</div>
                  <div className="text-xs text-muted-foreground">
                    {t(`permissions:sections.${section}.description`)}
                  </div>
                  {rejection ? (
                    <p className="mt-1 text-xs text-destructive">
                      {t(`permissions:rejections.${rejection}`)}
                    </p>
                  ) : null}
                </th>
                {permissionLevels.map((level: PermissionLevel) => {
                  const requested = { level, canGrant: level === 'none' ? false : value.canGrant };
                  const reason = verdict(section, requested);
                  return (
                    <td key={level} className="px-3 py-2 text-center">
                      <Explained reason={reason}>
                        <input
                          type="radio"
                          name={`${storeId}-${section}`}
                          aria-label={t('app:permissions.cell', {
                            section: name,
                            level: t(`permissions:levels.${level}`),
                          })}
                          checked={value.level === level}
                          disabled={reason !== null}
                          onChange={() => {
                            change(section, requested);
                          }}
                        />
                      </Explained>
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-center">
                  <Explained reason={toggleReason}>
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={t('app:permissions.canGrantFor', { section: name })}
                      checked={value.canGrant && value.level !== 'none'}
                      disabled={toggleReason !== null}
                      onChange={() => {
                        change(section, toggled);
                      }}
                    />
                  </Explained>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {failure ? (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={!dirty || isSelf || save.isPending}>
          {t('common:save')}
        </Button>
      </div>
    </form>
  );
}
