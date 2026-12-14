import { auditActions, type AuditEntry } from '@kvnann/gastroflow-contracts';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAccess } from '@/features/access/use-access';
import { errorMessage } from '@/features/auth/auth-errors';
import { storeQuery } from '@/features/stores/use-store-queries';
import { AuditDiff } from './audit-diff';
import { auditQuery, type AuditFilter } from './use-audit-queries';

const noEntries: AuditEntry[] = [];
const noFilter: AuditFilter = { action: '', from: '', to: '' };
const payActionPattern = /^(pay_override|contract)\./;

/** The label of a known action; entries from a newer server keep their raw action code. */
function useActionLabel(): (action: string) => string {
  const { i18n } = useTranslation('audit');
  return (action) => {
    const label: unknown = i18n.getResource(i18n.language, 'audit', `actions.${action}`);
    return typeof label === 'string' ? label : action;
  };
}

/** Activities of the current store: filterable by action and day, each entry expandable to what changed. */
export function AuditList({ businessId, storeId }: { businessId: string; storeId: string }) {
  const { t, i18n } = useTranslation(['audit', 'app', 'common']);
  const actionLabel = useActionLabel();
  const access = useAccess();
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const [filter, setFilter] = useState<AuditFilter>(noFilter);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const invalidRange = filter.from !== '' && filter.to !== '' && filter.from > filter.to;
  const { data, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isPending } =
    useInfiniteQuery({
      ...auditQuery(businessId, storeId, filter),
      enabled: !invalidRange,
    });
  const entries = useMemo(() => data?.pages.flatMap((page) => page.items) ?? noEntries, [data]);
  const time = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language, {
        dateStyle: 'short',
        timeStyle: 'medium',
        ...(store ? { timeZone: store.timezone } : {}),
      }),
    [i18n.language, store],
  );

  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver((seen) => {
      if (seen.some((entry) => entry.isIntersecting)) void fetchNextPage();
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, entries.length]);

  const toggle = (id: string) => {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  // Mirrors the API: pay is blanked for readers without payroll access in the entry's store.
  const payHidden = (entry: AuditEntry) =>
    payActionPattern.test(entry.action) &&
    !(access.isOwner || (entry.storeId === storeId && access.can('payroll', 'view')));

  const selectClass =
    'h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30';
  const filtered = filter.action !== '' || filter.from !== '' || filter.to !== '';

  return (
    <div className="grid gap-4">
      <div
        role="group"
        aria-label={t('app:audit.filtersLabel')}
        className="flex flex-wrap items-end gap-3"
      >
        <label className="grid gap-1 text-sm">
          {t('audit:filters.action')}
          <select
            value={filter.action}
            onChange={(event) => {
              setFilter({ ...filter, action: event.target.value });
            }}
            className={selectClass}
          >
            <option value="">{t('app:audit.allActions')}</option>
            {auditActions.map((action) => (
              <option key={action} value={action}>
                {actionLabel(action)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          {t('audit:filters.from')}
          <Input
            type="date"
            value={filter.from}
            onChange={(event) => {
              setFilter({ ...filter, from: event.target.value });
            }}
          />
        </label>
        <label className="grid gap-1 text-sm">
          {t('audit:filters.to')}
          <Input
            type="date"
            value={filter.to}
            onChange={(event) => {
              setFilter({ ...filter, to: event.target.value });
            }}
          />
        </label>
        {filtered ? (
          <Button
            variant="outline"
            onClick={() => {
              setFilter(noFilter);
            }}
          >
            {t('audit:filters.reset')}
          </Button>
        ) : null}
      </div>
      {invalidRange ? (
        <p role="alert" className="text-sm text-destructive">
          {t('app:audit.invalidRange')}
        </p>
      ) : error ? (
        <div role="alert" className="grid justify-items-start gap-2 text-sm text-destructive">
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
      ) : isPending ? (
        <p className="text-muted-foreground">{t('common:loading')}</p>
      ) : entries.length === 0 ? (
        <p className="text-muted-foreground">{t('audit:empty')}</p>
      ) : (
        <>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="py-2 pr-4 font-medium">{t('audit:columns.time')}</th>
                <th className="py-2 pr-4 font-medium">{t('audit:columns.actor')}</th>
                <th className="py-2 pr-4 font-medium">{t('audit:columns.action')}</th>
                <th className="py-2 pr-4 font-medium">{t('audit:columns.entity')}</th>
                <th className="py-2 font-medium">{t('audit:columns.details')}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const expanded = open.has(entry.id);
                const detailsId = `audit-details-${entry.id}`;
                return (
                  <Fragment key={entry.id}>
                    <tr className="border-b align-top">
                      <td className="py-2 pr-4 whitespace-nowrap">
                        {time.format(new Date(entry.createdAt))}
                      </td>
                      <td className="py-2 pr-4">{entry.actor.name}</td>
                      <td className="py-2 pr-4">{actionLabel(entry.action)}</td>
                      <td className="py-2 pr-4">
                        <EntityCell entry={entry} businessId={businessId} storeId={storeId} />
                      </td>
                      <td className="py-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-expanded={expanded}
                          aria-controls={detailsId}
                          onClick={() => {
                            toggle(entry.id);
                          }}
                        >
                          {expanded ? t('app:audit.hideChanges') : t('app:audit.showChanges')}
                        </Button>
                      </td>
                    </tr>
                    {expanded ? (
                      <tr className="border-b bg-muted/30">
                        <td colSpan={5} className="px-2 py-3">
                          <div id={detailsId} className="grid gap-2">
                            {entry.reason ? (
                              <p className="text-sm">
                                {t('app:audit.reason', { reason: entry.reason })}
                              </p>
                            ) : null}
                            <AuditDiff
                              before={entry.before}
                              after={entry.after}
                              payHidden={payHidden(entry)}
                            />
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          {hasNextPage ? (
            <div ref={sentinel} className="flex justify-center">
              <Button
                variant="outline"
                disabled={isFetchingNextPage}
                onClick={() => {
                  void fetchNextPage();
                }}
              >
                {isFetchingNextPage ? t('common:loading') : t('app:audit.loadMore')}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function EntityCell({
  entry,
  businessId,
  storeId,
}: {
  entry: AuditEntry;
  businessId: string;
  storeId: string;
}) {
  const { t, i18n } = useTranslation('app');
  const key = `audit.entityTypes.${entry.entityType}`;
  const label = i18n.exists(key, { ns: 'app' }) ? t(key) : entry.entityType;
  if (entry.entityType === 'member') {
    return (
      <Link
        to="/b/$businessId/s/$storeId/workers/$memberId"
        params={{ businessId, storeId, memberId: entry.entityId }}
        className="underline-offset-2 hover:underline"
      >
        {label}
      </Link>
    );
  }
  return <span>{label}</span>;
}
