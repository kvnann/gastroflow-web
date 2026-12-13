import { ApiError, createInvitationRequestSchema } from '@kvnann/gastroflow-contracts';
import { useEffect, useState } from 'react';
import { useFieldArray, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Form } from '@/components/ui/form';
import { errorMessage } from '@/features/auth/auth-errors';
import { SelectField } from '@/lib/form/select-field';
import { TextField } from '@/lib/form/text-field';
import type { MessageOverride } from '@/lib/form/validation-message';
import { useZodForm } from '@/lib/form/use-zod-form';
import type { TFunction } from 'i18next';
import { useInvitableStores, type InvitableStore } from './use-invitable-stores';
import { useCreateInvitation } from './use-worker-queries';

const inviteSchema = createInvitationRequestSchema.refine(
  ({ stores }) => new Set(stores.map((entry) => entry.storeId)).size === stores.length,
  { path: ['stores'], error: 'duplicate-store' },
);

const inviteMessages: MessageOverride = (t, issue) => {
  if (issue.code === 'custom') return t('app:workers.invite.duplicateStore');
  if (issue.code === 'too_small' && issue.path?.[0] === 'stores') {
    return t('app:workers.invite.storeRequired');
  }
  return undefined;
};

function inviteError(t: TFunction, error: unknown): string {
  if (error instanceof ApiError && error.code === 'CONFLICT') {
    return t('app:workers.invite.emailTaken');
  }
  if (error instanceof ApiError && error.code === 'RATE_LIMITED') {
    return t('app:workers.invite.rateLimited');
  }
  return errorMessage(t, error);
}

function StoreRow({
  index,
  stores,
  usedElsewhere,
  control,
  setRole,
  onRemove,
  canRemove,
}: {
  index: number;
  stores: InvitableStore[];
  usedElsewhere: Set<string>;
  control: ReturnType<typeof useInviteForm>['control'];
  setRole: (role: 'worker') => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const { t } = useTranslation(['workers', 'app', 'invitations']);
  const at = String(index) as `${number}`;
  const storeId = useWatch({ control, name: `stores.${at}.storeId` });
  const role = useWatch({ control, name: `stores.${at}.role` });
  const managerAllowed = stores.find((store) => store.id === storeId)?.canInviteManager ?? false;

  useEffect(() => {
    // The store changed to one where managers cannot be invited; a stale manager role would be refused.
    if (role === 'manager' && !managerAllowed) setRole('worker');
  }, [role, managerAllowed, setRole]);

  const storeOptions = stores
    .filter((store) => store.id === storeId || !usedElsewhere.has(store.id))
    .map((store) => ({ value: store.id, label: store.name }));
  const roleOptions = [
    { value: 'worker', label: t('workers:roles.worker') },
    ...(managerAllowed ? [{ value: 'manager', label: t('workers:roles.manager') }] : []),
  ];
  return (
    <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
      <SelectField
        control={control}
        name={`stores.${at}.storeId`}
        label={t('app:workers.invite.store')}
        options={storeOptions}
      />
      <SelectField
        control={control}
        name={`stores.${at}.role`}
        label={t('app:workers.invite.role')}
        options={roleOptions}
      />
      <Button
        type="button"
        variant="outline"
        disabled={!canRemove}
        aria-label={t('invitations:removeStore')}
        onClick={onRemove}
      >
        {t('invitations:removeStore')}
      </Button>
    </div>
  );
}

function useInviteForm(firstStoreId: string) {
  return useZodForm(
    inviteSchema,
    {
      email: '',
      firstName: '',
      lastName: '',
      stores: [{ storeId: firstStoreId, role: 'worker' }],
    },
    inviteMessages,
  );
}

function InviteForm({
  businessId,
  stores,
  onDone,
}: {
  businessId: string;
  stores: InvitableStore[];
  onDone: () => void;
}) {
  const { t } = useTranslation(['invitations', 'app', 'workers']);
  const [error, setError] = useState<string | null>(null);
  const create = useCreateInvitation(businessId);
  const form = useInviteForm(stores[0]?.id ?? '');
  const rows = useFieldArray({ control: form.control, name: 'stores' });
  const chosen = useWatch({ control: form.control, name: 'stores' });
  const used = new Set(chosen.map((entry) => entry.storeId));
  const nextStore = stores.find((store) => !used.has(store.id));
  const restricted = stores.some((store) => !store.canInviteManager);

  const submit = async (values: Parameters<typeof create.mutateAsync>[0]): Promise<void> => {
    setError(null);
    try {
      await create.mutateAsync(values);
      toast.success(t('invitations:sent'));
      onDone();
    } catch (caught) {
      setError(inviteError(t, caught));
    }
  };

  return (
    <Form {...form}>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => void form.handleSubmit(submit)(event)}
      >
        <TextField
          control={form.control}
          name="email"
          label={t('invitations:fields.email')}
          type="email"
          autoComplete="off"
        />
        <div className="grid grid-cols-2 gap-2">
          <TextField
            control={form.control}
            name="firstName"
            label={t('invitations:fields.firstName')}
            autoComplete="off"
          />
          <TextField
            control={form.control}
            name="lastName"
            label={t('invitations:fields.lastName')}
            autoComplete="off"
          />
        </div>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">{t('invitations:fields.stores')}</legend>
          {rows.fields.map((field, index) => (
            <StoreRow
              key={field.id}
              index={index}
              stores={stores}
              usedElsewhere={new Set(chosen.filter((_, i) => i !== index).map((e) => e.storeId))}
              control={form.control}
              setRole={(role) => {
                form.setValue(`stores.${String(index) as `${number}`}.role`, role);
              }}
              onRemove={() => {
                rows.remove(index);
              }}
              canRemove={rows.fields.length > 1}
            />
          ))}
          {form.formState.errors.stores?.message ? (
            <p role="alert" className="text-sm text-destructive">
              {form.formState.errors.stores.message}
            </p>
          ) : null}
          {restricted ? (
            <p className="text-xs text-muted-foreground">
              {t('app:workers.invite.managerRestricted')}
            </p>
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            disabled={!nextStore}
            onClick={() => {
              if (nextStore) rows.append({ storeId: nextStore.id, role: 'worker' });
            }}
          >
            {t('invitations:addStore')}
          </Button>
        </fieldset>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {t('invitations:actions.create')}
        </Button>
      </form>
    </Form>
  );
}

/** Button and dialog to invite someone into the stores where the user holds `workers: edit`. */
export function InviteDialog({ businessId }: { businessId: string }) {
  const { t } = useTranslation(['workers', 'app']);
  const [open, setOpen] = useState(false);
  const { stores, ready } = useInvitableStores(businessId);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={!ready || stores.length === 0}>{t('workers:actions.invite')}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('app:workers.invite.title')}</DialogTitle>
          <DialogDescription>{t('app:workers.invite.description')}</DialogDescription>
        </DialogHeader>
        {stores.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('app:workers.invite.noStores')}</p>
        ) : (
          <InviteForm
            businessId={businessId}
            stores={stores}
            onDone={() => {
              setOpen(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
