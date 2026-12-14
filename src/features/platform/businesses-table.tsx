import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/features/auth/auth-errors';
import { i18n } from '@/lib/i18n';
import { SuspendDialog } from './suspend-dialog';
import { platformBusinessesQuery, useUnsuspendBusiness } from './use-platform-queries';

const searchDelayMs = 300;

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

/** All businesses for platform staff: searchable, with suspend and unsuspend per row. */
export function BusinessesTable() {
  const { t } = useTranslation(['platform', 'business', 'common', 'app']);
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim(), searchDelayMs);
  const { data, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isPending } =
    useInfiniteQuery(platformBusinessesQuery(term));
  const unsuspend = useUnsuspendBusiness();
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);
  const businesses = useMemo(() => data?.pages.flatMap((page) => page.items) ?? [], [data]);
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' });

  const lift = async (id: string): Promise<void> => {
    setRowError(null);
    try {
      await unsuspend.mutateAsync(id);
      toast.success(t('platform:unsuspend.done'));
    } catch (caught) {
      setRowError({ id, message: errorMessage(t, caught) });
    }
  };

  return (
    <div className="grid gap-4">
      <Input
        type="search"
        className="max-w-sm"
        value={search}
        placeholder={t('platform:businesses.search')}
        aria-label={t('platform:businesses.search')}
        onChange={(event) => {
          setSearch(event.target.value);
        }}
      />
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
      ) : businesses.length === 0 ? (
        <p className="text-muted-foreground">
          {term === '' ? t('platform:businesses.empty') : t('app:platform.noMatches')}
        </p>
      ) : (
        <>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="py-2 pr-4 font-medium">{t('platform:businesses.columns.name')}</th>
                <th className="py-2 pr-4 font-medium">{t('platform:businesses.columns.status')}</th>
                <th className="py-2 pr-4 font-medium">{t('platform:businesses.columns.stores')}</th>
                <th className="py-2 pr-4 font-medium">
                  {t('platform:businesses.columns.members')}
                </th>
                <th className="py-2 pr-4 font-medium">{t('platform:businesses.columns.owners')}</th>
                <th className="py-2 pr-4 font-medium">
                  {t('platform:businesses.columns.created')}
                </th>
                <th className="py-2">
                  <span className="sr-only">{t('app:platform.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {businesses.map((business) => (
                <tr key={business.id} className="border-b align-top">
                  <td className="py-2 pr-4">
                    <div className="font-medium">{business.displayName}</div>
                    <div className="text-xs text-muted-foreground">{business.legalName}</div>
                  </td>
                  <td className="py-2 pr-4">{t(`business:status.${business.status}`)}</td>
                  <td className="py-2 pr-4">{business.storeCount}</td>
                  <td className="py-2 pr-4">{business.memberCount}</td>
                  <td className="py-2 pr-4">
                    <ul>
                      {business.owners.map((owner) => (
                        <li key={owner.email}>
                          {owner.name}
                          <span className="block text-xs text-muted-foreground">{owner.email}</span>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="py-2 pr-4">{date.format(new Date(business.createdAt))}</td>
                  <td className="py-2 text-right">
                    {business.status === 'active' ? (
                      <SuspendDialog business={business} />
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={unsuspend.isPending}
                        onClick={() => void lift(business.id)}
                      >
                        {t('platform:unsuspend.action')}
                      </Button>
                    )}
                    {rowError?.id === business.id ? (
                      <p role="alert" className="mt-1 text-sm text-destructive">
                        {rowError.message}
                      </p>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {hasNextPage ? (
            <div className="flex justify-center">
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
