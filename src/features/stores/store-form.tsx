import { addressSchema, createStoreRequestSchema, regions } from '@kvnann/gastroflow-contracts';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { SelectField } from '@/lib/form/select-field';
import { TextField } from '@/lib/form/text-field';
import { useZodForm } from '@/lib/form/use-zod-form';
import { DEFAULT_TIMEZONE, timezoneOptions } from './timezone-options';

const shape = createStoreRequestSchema.shape;

const storeFormSchema = z.object({
  name: shape.name,
  address: addressSchema,
  region: shape.region,
  timezone: shape.timezone,
  // An emptied phone clears it; the contract's rule applies to what remains.
  phone: z
    .string()
    .transform((value): string | null | undefined => value.trim() || undefined)
    .pipe(shape.phone as z.ZodType<string | null | undefined, string | null | undefined>)
    .transform((value) => value ?? null),
});

/** Validated store fields; an empty phone is `null`. */
export type StoreFormValues = z.output<typeof storeFormSchema>;

export interface StoreFormInitial {
  name: string;
  address: { street: string; postalCode: string; city: string };
  region: (typeof regions)[number];
  timezone: string;
  phone: string | null;
}

const emptyValues = {
  name: '',
  address: { street: '', postalCode: '', city: '' },
  region: '',
  timezone: DEFAULT_TIMEZONE,
  phone: '',
};

/** The store's editable fields; `readOnly` disables every field and hides the submit button. */
export function StoreForm({
  initial,
  readOnly = false,
  submitLabel,
  error,
  onSubmit,
}: {
  initial?: StoreFormInitial;
  readOnly?: boolean;
  submitLabel: string;
  error?: string | null;
  onSubmit: (values: StoreFormValues) => Promise<void>;
}) {
  const { t } = useTranslation(['stores', 'common']);
  const form = useZodForm(
    storeFormSchema,
    initial ? { ...initial, phone: initial.phone ?? '' } : (emptyValues as never),
  );
  const zones = useMemo(() => timezoneOptions(initial?.timezone ?? ''), [initial?.timezone]);
  const regionOptions = regions.map((region) => ({
    value: region,
    label: t(`stores:regions.${region}`),
  }));
  const submit = form.handleSubmit(onSubmit);

  return (
    <Form {...form}>
      <form noValidate className="grid max-w-md gap-4" onSubmit={(event) => void submit(event)}>
        <fieldset disabled={readOnly} className="m-0 grid min-w-0 gap-4 border-0 p-0">
          <TextField control={form.control} name="name" label={t('stores:fields.name')} />
          <TextField
            control={form.control}
            name="address.street"
            label={t('stores:fields.street')}
          />
          <TextField
            control={form.control}
            name="address.postalCode"
            label={t('stores:fields.postalCode')}
          />
          <TextField control={form.control} name="address.city" label={t('stores:fields.city')} />
          <SelectField
            control={form.control}
            name="region"
            label={t('stores:fields.region')}
            options={regionOptions}
            {...(initial ? {} : { placeholder: '' })}
          />
          <SelectField
            control={form.control}
            name="timezone"
            label={t('stores:fields.timezone')}
            options={zones}
          />
          <TextField
            control={form.control}
            name="phone"
            label={t('stores:fields.phone')}
            type="tel"
            autoComplete="tel"
          />
        </fieldset>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {readOnly ? null : (
          <Button
            type="submit"
            className="justify-self-start"
            disabled={form.formState.isSubmitting}
          >
            {submitLabel}
          </Button>
        )}
      </form>
    </Form>
  );
}
