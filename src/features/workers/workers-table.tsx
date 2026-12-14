import type { Member } from '@kvnann/gastroflow-contracts';
import { Link } from '@tanstack/react-router';
import { createColumnHelper, tableFeatures, useTable } from '@tanstack/react-table';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/features/auth/auth-errors';
import { membersQuery, type MemberFilter } from './use-worker-queries';

const searchDelayMs = 300;
const features = tableFeatures({});
const helper = createColumnHelper<typeof features, Member>();
const noMembers: Member[] = [];

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => {
      clearTimeout(timer);
    };
  }, [value, delayMs]);
  return debounced;
}

/** The store's team: searchable, filterable by status, loading further pages as the end scrolls into view. */
export function WorkersTable({ businessId, storeId }: { businessId: string; storeId: string }) {
  const { t } = useTranslation(['workers', 'app', 'common']);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<MemberFilter['status']>('all');
  const filter: MemberFilter = { search: useDebounced(search.trim(), searchDelayMs), status };
  const { data, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isPending } =
    useInfiniteQuery(membersQuery(businessId, storeId, filter));
  const members = useMemo(() => data?.pages.flatMap((page) => page.items) ?? noMembers, [data]);

  const columns = useMemo(
    () =>
      helper.columns([
        helper.display({
          id: 'name',
          header: t('app:workers.name'),
          cell: ({ row }) => (
            <div>
              <Link
                to="/b/$businessId/s/$storeId/workers/$memberId"
                params={{ businessId, storeId, memberId: row.original.id }}
                className="font-medium underline-offset-2 hover:underline"
              >
                {row.original.firstName} {row.original.lastName}
              </Link>
              <div className="text-xs text-muted-foreground">{row.original.email}</div>
            </div>
          ),
        }),
        helper.accessor('clockCode', { header: t('workers:fields.clockCode') }),
        helper.display({
          id: 'role',
          header: t('workers:fields.role'),
          cell: ({ row }) => {
            const assignment = row.original.stores.find((entry) => entry.storeId === storeId);
            return (
              <span className="flex items-center gap-2">
                {assignment ? t(`workers:roles.${assignment.role}`) : t('app:workers.noRole')}
                {row.original.isOwner ? (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">
                    {t('workers:roles.owner')}
                  </span>
                ) : null}
              </span>
            );
          },
        }),
        helper.display({
          id: 'status',
          header: t('workers:fields.status'),
          cell: ({ row }) => t(`workers:status.${row.original.status}`),
        }),
      ]),
    [t, businessId, storeId],
  );
  const table = useTable({ features, columns, data: members, getRowId: (member) => member.id });

  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void fetchNextPage();
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, members.length]);

  const filtered = filter.search !== '' || status !== 'all';

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          className="max-w-sm"
          value={search}
          placeholder={t('workers:search')}
          aria-label={t('workers:search')}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
        <select
          aria-label={t('app:workers.statusFilter')}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as MemberFilter['status']);
          }}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30"
        >
          <option value="all">{t('app:workers.allStatuses')}</option>
          <option value="active">{t('workers:status.active')}</option>
          <option value="left">{t('workers:status.left')}</option>
        </select>
      </div>
      {error ? (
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
      ) : members.length === 0 ? (
        <p className="text-muted-foreground">
          {filtered ? t('workers:noMatches') : t('workers:empty')}
        </p>
      ) : (
        <>
          <table className="w-full text-left text-sm">
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id} className="border-b">
                  {group.headers.map((header) => (
                    <th key={header.id} className="py-2 pr-4 font-medium">
                      {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id} className="border-b">
                  {row.getAllCells().map((cell) => (
                    <td key={cell.id} className="py-2 pr-4">
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              ))}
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
                {isFetchingNextPage ? t('common:loading') : t('app:workers.loadMore')}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
