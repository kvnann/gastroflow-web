import type { AvailabilityRequest } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { errorMessage } from '@/features/auth/auth-errors';
import { formatShortDate } from '@/features/shifts/plan-format';
import { isVersionConflict } from '@/features/shifts/shift-errors';
import { formatDeadline } from '@/lib/days-format';
import { RequestDialog } from './request-dialog';
import {
  availabilityRequestsQuery,
  myAvailabilityRequestsQuery,
  useAvailabilityRequestMutations,
} from './use-availability-queries';

/**
 * The store's availability requests. Members with `availability: view` see all of them with the
 * response counts; everyone else sees the requests they have to answer.
 */
export function RequestList({
  businessId,
  storeId,
  storeZone,
  canView,
  canEdit,
}: {
  businessId: string;
  storeId: string;
  storeZone: string;
  canView: boolean;
  canEdit: boolean;
}) {
  const { t, i18n } = useTranslation(['availability', 'app', 'common', 'errors']);
  const locale = resolveLocale(i18n.language);
  const all = useQuery({
    ...availabilityRequestsQuery(businessId, storeId, undefined),
    enabled: canView,
  });
  const mine = useQuery({ ...myAvailabilityRequestsQuery(businessId), enabled: !canView });
  const { close } = useAvailabilityRequestMutations(businessId, storeId);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AvailabilityRequest | null>(null);
  const [closing, setClosing] = useState<AvailabilityRequest | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const query = canView ? all : mine;
  const requests: AvailabilityRequest[] | undefined = canView
    ? all.data
    : mine.data?.filter((request) => request.storeId === storeId);

  const closeRequest = (request: AvailabilityRequest): void => {
    close.mutate(request, {
      onSuccess: () => {
        setClosing(null);
      },
      onError: (error) => {
        setClosing(null);
        setFailure(
          isVersionConflict(error) ? t('app:availability.errors.conflict') : errorMessage(t, error),
        );
      },
    });
  };

  return (
    <section aria-labelledby="availability-requests" className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="availability-requests" className="text-lg font-semibold">
          {t('availability:requests.title')}
        </h2>
        {canEdit && (
          <Button
            type="button"
            onClick={() => {
              setCreating(true);
            }}
          >
            <Plus aria-hidden />
            {t('availability:requests.create')}
          </Button>
        )}
      </div>
      {query.isError && <p role="alert">{errorMessage(t, query.error)}</p>}
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
      {requests?.length === 0 && (
        <p className="text-muted-foreground">{t('availability:requests.empty')}</p>
      )}
      {requests && requests.length > 0 && (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="py-2 pr-3 font-medium">{t('app:availability.list.period')}</th>
              <th className="py-2 pr-3 font-medium">{t('app:availability.list.deadline')}</th>
              <th className="py-2 pr-3 font-medium">{t('app:availability.list.status')}</th>
              {canView && (
                <th className="py-2 pr-3 font-medium">{t('app:availability.list.responses')}</th>
              )}
              <th className="py-2 font-medium">
                <span className="sr-only">{t('app:availability.list.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {requests.map((request) => (
              <tr key={request.id} className="border-b">
                <td className="py-2 pr-3">
                  {formatShortDate(request.from, locale)} – {formatShortDate(request.to, locale)}
                </td>
                <td className="py-2 pr-3">{formatDeadline(request.deadline, storeZone, locale)}</td>
                <td className="py-2 pr-3">{t(`availability:status.${request.status}`)}</td>
                {canView && (
                  <td className="py-2 pr-3">
                    {request.responseCount}/{request.memberCount}
                  </td>
                )}
                <td className="py-2">
                  <span className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link
                        to="/b/$businessId/s/$storeId/availability/$requestId/my-response"
                        params={{ businessId, storeId, requestId: request.id }}
                      >
                        {t('app:availability.list.fill')}
                      </Link>
                    </Button>
                    {canView && (
                      <Button asChild size="sm" variant="outline">
                        <Link
                          to="/b/$businessId/s/$storeId/availability/$requestId"
                          params={{ businessId, storeId, requestId: request.id }}
                        >
                          {t('app:availability.list.overview')}
                        </Link>
                      </Button>
                    )}
                    {canEdit && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditing(request);
                        }}
                      >
                        {t('app:availability.list.edit')}
                      </Button>
                    )}
                    {canEdit && request.status === 'open' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setClosing(request);
                        }}
                      >
                        {t('availability:requests.close')}
                      </Button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {canEdit && creating && (
        <RequestDialog
          businessId={businessId}
          storeId={storeId}
          storeZone={storeZone}
          open
          onClose={() => {
            setCreating(false);
          }}
        />
      )}
      {canEdit && editing && (
        <RequestDialog
          key={editing.id + String(editing.version)}
          businessId={businessId}
          storeId={storeId}
          storeZone={storeZone}
          request={editing}
          open
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
      <AlertDialog
        open={closing !== null}
        onOpenChange={(next) => {
          if (!next) setClosing(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('availability:requests.close')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('app:availability.list.closeConfirm')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common:cancel')}</AlertDialogCancel>
            <Button
              type="button"
              disabled={close.isPending}
              onClick={() => {
                if (closing) closeRequest(closing);
              }}
            >
              {t('availability:requests.close')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
