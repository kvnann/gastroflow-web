import {
  addressSchema,
  createBusinessRequestSchema,
  endpoints,
  regions,
  regionSchema,
  type CreateBusinessRequest,
} from '@kvnann/gastroflow-contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { errorMessage } from '@/features/auth/auth-errors';
import { membershipsQuery } from '@/features/context/use-memberships';
import { writeLastContext } from '@/features/context/resolve-context';
import { api } from '@/lib/api';
import { SelectField } from '@/lib/form/select-field';
import { TextField } from '@/lib/form/text-field';
import { useZodForm } from '@/lib/form/use-zod-form';

const DEFAULT_TIMEZONE = 'Europe/Berlin';

const requestShape = createBusinessRequestSchema.shape;
const storeShape = requestShape.store.shape;

/** An empty optional input counts as absent before the contract's rule for the value applies. */
function optionalText(schema: z.ZodType<string | null | undefined, string | null | undefined>) {
  return z
    .string()
    .transform((value): string | null | undefined => value.trim() || undefined)
    .pipe(schema);
}

/**
 * Every rule sits on its field, so each step reports its own errors; a rule behind a final
 * `.pipe` would stay hidden until all fields of both steps are valid.
 */
const formSchema = z
  .object({
    displayName: requestShape.displayName,
    legalName: requestShape.legalName,
    address: addressSchema,
    taxNumber: optionalText(requestShape.taxNumber),
    store: z.object({
      name: storeShape.name,
      address: addressSchema,
      region: regionSchema,
      timezone: storeShape.timezone,
      phone: optionalText(storeShape.phone),
    }),
  })
  .transform(({ taxNumber, store: { phone, ...store }, ...business }): CreateBusinessRequest => ({
    ...business,
    ...(taxNumber ? { taxNumber } : {}),
    store: { ...store, ...(phone ? { phone } : {}) },
  }));

const emptyAddress = { street: '', postalCode: '', city: '' };

const defaultValues = {
  displayName: '',
  legalName: '',
  address: emptyAddress,
  taxNumber: '',
  store: { name: '', address: emptyAddress, timezone: DEFAULT_TIMEZONE, phone: '' },
};

const businessFields = [
  'displayName',
  'legalName',
  'address.street',
  'address.postalCode',
  'address.city',
  'taxNumber',
] as const;

function timezoneOptions(): { value: string; label: string }[] {
  const zones = new Set<string>(Intl.supportedValuesOf('timeZone'));
  zones.add(DEFAULT_TIMEZONE);
  return [...zones].sort().map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') }));
}

/** Two steps: the business, then its first store with the address prefilled from the business. */
export function CreateBusinessForm() {
  const { t } = useTranslation(['business', 'stores', 'common']);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<'business' | 'store'>('business');
  const [error, setError] = useState<string | null>(null);
  // Set once the business exists; from then on only the navigation may be retried.
  const [createdId, setCreatedId] = useState<string | null>(null);
  const form = useZodForm(formSchema, defaultValues);
  const zones = useMemo(() => timezoneOptions(), []);
  const regionOptions = regions.map((region) => ({
    value: region,
    label: t(`stores:regions.${region}`),
  }));

  const next = async (): Promise<void> => {
    if (!(await form.trigger(businessFields))) return;
    const { address, store } = form.getValues();
    // Only a store address the user has not touched follows the business address.
    if (!store.address.street && !store.address.postalCode && !store.address.city) {
      form.setValue('store.address', { ...address });
    }
    setStep('store');
  };

  const finish = async (businessId: string): Promise<void> => {
    setError(null);
    try {
      // The response carries no store id; the memberships do.
      const memberships = await queryClient.query({ ...membershipsQuery, staleTime: 0 });
      const store = memberships
        .find((membership) => membership.business.id === businessId)
        ?.stores.find((candidate) => candidate.status === 'active');
      if (!store) {
        await router.navigate({ to: '/dashboard' });
        return;
      }
      const context = { businessId, storeId: store.id };
      writeLastContext(context);
      await router.navigate({ to: '/b/$businessId/s/$storeId/dashboard', params: context });
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  };

  const submit = form.handleSubmit(async (body: CreateBusinessRequest) => {
    if (createdId !== null) return;
    setError(null);
    let businessId: string;
    try {
      ({ id: businessId } = await api.call(endpoints.businesses.create, { body }));
    } catch (caught) {
      setError(errorMessage(t, caught));
      return;
    }
    setCreatedId(businessId);
    await finish(businessId);
  });

  return (
    <Form {...form}>
      <form noValidate className="grid max-w-md gap-4" onSubmit={(event) => void submit(event)}>
        <h2 className="text-lg font-medium">{t(`business:onboarding.steps.${step}`)}</h2>
        {createdId !== null ? (
          <>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button
              type="button"
              className="justify-self-start"
              onClick={() => void finish(createdId)}
            >
              {t('common:retry')}
            </Button>
          </>
        ) : step === 'business' ? (
          <>
            <TextField
              control={form.control}
              name="displayName"
              label={t('business:fields.displayName')}
              autoComplete="organization"
            />
            <TextField
              control={form.control}
              name="legalName"
              label={t('business:fields.legalName')}
            />
            <TextField
              control={form.control}
              name="address.street"
              label={t('stores:fields.street')}
              autoComplete="street-address"
            />
            <TextField
              control={form.control}
              name="address.postalCode"
              label={t('stores:fields.postalCode')}
              autoComplete="postal-code"
            />
            <TextField control={form.control} name="address.city" label={t('stores:fields.city')} />
            <TextField
              control={form.control}
              name="taxNumber"
              label={t('business:fields.taxNumber')}
            />
            <Button type="button" className="justify-self-start" onClick={() => void next()}>
              {t('business:onboarding.next')}
            </Button>
          </>
        ) : (
          <>
            <TextField control={form.control} name="store.name" label={t('stores:fields.name')} />
            <TextField
              control={form.control}
              name="store.address.street"
              label={t('stores:fields.street')}
            />
            <TextField
              control={form.control}
              name="store.address.postalCode"
              label={t('stores:fields.postalCode')}
            />
            <TextField
              control={form.control}
              name="store.address.city"
              label={t('stores:fields.city')}
            />
            <SelectField
              control={form.control}
              name="store.region"
              label={t('stores:fields.region')}
              options={regionOptions}
              placeholder=""
            />
            <SelectField
              control={form.control}
              name="store.timezone"
              label={t('stores:fields.timezone')}
              options={zones}
            />
            <TextField
              control={form.control}
              name="store.phone"
              label={t('stores:fields.phone')}
              type="tel"
              autoComplete="tel"
            />
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <div className="flex gap-2">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {t('business:create.submit')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={form.formState.isSubmitting}
                onClick={() => {
                  setStep('business');
                }}
              >
                {t('common:back')}
              </Button>
            </div>
          </>
        )}
      </form>
    </Form>
  );
}
