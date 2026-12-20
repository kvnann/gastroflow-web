import { requestAbsenceSchema } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/features/auth/auth-errors';
import { useMemberships } from '@/features/context/use-memberships';
import { storeQuery } from '@/features/stores/use-store-queries';
import { formatDays } from '@/lib/days-format';
import { useMyAbsenceWrites } from './use-absence-queries';
import { VacationPreviewNote } from './vacation-preview-note';

const selectClass =
  'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30';

/** The member asks for vacation or reports sick in one of their stores. */
export function RequestAbsenceDialog({
  businessId,
  type,
}: {
  businessId: string;
  type: 'vacation' | 'sick';
}) {
  const { t, i18n } = useTranslation(['absences', 'app', 'common', 'errors']);
  const locale = resolveLocale(i18n.language);
  const { data: memberships } = useMemberships();
  const membership = memberships?.find((candidate) => candidate.business.id === businessId);
  const stores = membership?.stores.filter((store) => store.status === 'active') ?? [];
  const [open, setOpen] = useState(false);
  const [chosenStore, setChosenStore] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const storeId = chosenStore || (stores[0]?.id ?? '');
  const { data: store } = useQuery({ ...storeQuery(businessId, storeId), enabled: storeId !== '' });
  const { request } = useMyAbsenceWrites(businessId, storeId);
  const vacation = type === 'vacation';

  const submit = async (): Promise<void> => {
    setFailure(null);
    const body = { storeId, type, from, to, note: note.trim() === '' ? null : note.trim() };
    if (!requestAbsenceSchema.safeParse(body).success) {
      setFailure(t('errors:VALIDATION_FAILED'));
      return;
    }
    try {
      const saved = await request.mutateAsync(body);
      setOpen(false);
      toast.success(
        vacation ? t('app:absences.requested') : t('absences:reportSick.done'),
        // The server's count replaces the preview shown while typing.
        saved.vacationDays === null
          ? {}
          : {
              description: t('app:absences.counted', {
                days: formatDays(saved.vacationDays, locale),
              }),
            },
      );
    } catch (caught) {
      setFailure(errorMessage(t, caught));
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant={vacation ? 'default' : 'outline'}>
          {vacation ? t('absences:dialog.request') : t('absences:reportSick.action')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {vacation ? t('absences:dialog.request') : t('absences:reportSick.title')}
            </DialogTitle>
          </DialogHeader>
          {stores.length > 1 && (
            <div className="grid gap-2">
              <Label htmlFor="request-store">{t('app:absences.store')}</Label>
              <select
                id="request-store"
                className={selectClass}
                value={storeId}
                onChange={(event) => {
                  setChosenStore(event.target.value);
                }}
              >
                {stores.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="request-from">{t('absences:dialog.from')}</Label>
              <Input
                id="request-from"
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="request-to">{t('absences:dialog.to')}</Label>
              <Input
                id="request-to"
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value);
                }}
              />
            </div>
          </div>
          {vacation && (
            <VacationPreviewNote
              businessId={businessId}
              memberId={membership?.memberId ?? null}
              region={store?.region}
              from={from}
              to={to}
            />
          )}
          {!vacation && (
            <p className="text-sm text-muted-foreground">{t('absences:reportSick.confirm')}</p>
          )}
          <div className="grid gap-2">
            <Label htmlFor="request-note">{t('absences:dialog.note')}</Label>
            <Input
              id="request-note"
              value={note}
              maxLength={500}
              onChange={(event) => {
                setNote(event.target.value);
              }}
            />
          </div>
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOpen(false);
              }}
            >
              {t('common:cancel')}
            </Button>
            <Button type="submit" disabled={request.isPending || storeId === ''}>
              {vacation ? t('absences:dialog.request') : t('absences:reportSick.action')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
