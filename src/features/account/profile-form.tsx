import {
  localeSchema,
  type Locale,
  type Me,
  type UpdateMeRequest,
} from '@kvnann/gastroflow-contracts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/features/auth/auth-errors';
import { TextField } from '@/features/auth/text-field';
import { useAuthForm } from '@/features/auth/use-auth-form';
import { useUpdateProfile } from './use-update-profile';

const profileSchema = z.object({
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  locale: localeSchema,
});

const locales: readonly Locale[] = localeSchema.options;

/** Name and language of the signed-in user; only changed fields are sent. */
export function ProfileForm({ me }: { me: Me }) {
  const { t } = useTranslation(['account', 'common']);
  const { updateProfile } = useUpdateProfile();
  const [error, setError] = useState<string | null>(null);
  const saved = { firstName: me.firstName, lastName: me.lastName, locale: me.locale };
  const form = useAuthForm(profileSchema, saved);
  const { reset } = form;

  // Follows profile changes made elsewhere (user menu) without discarding what is being typed.
  useEffect(() => {
    reset(
      { firstName: me.firstName, lastName: me.lastName, locale: me.locale },
      { keepDirtyValues: true },
    );
  }, [reset, me.firstName, me.lastName, me.locale]);

  const submit = form.handleSubmit(async (values) => {
    const body: UpdateMeRequest = {};
    const dirty = form.formState.dirtyFields;
    if (dirty.firstName) body.firstName = values.firstName;
    if (dirty.lastName) body.lastName = values.lastName;
    if (dirty.locale) body.locale = values.locale;
    if (Object.keys(body).length === 0) return;
    setError(null);
    const result = await updateProfile(body);
    if (result.status === 'failed') {
      setError(errorMessage(t, result.error));
    } else if (result.status === 'saved') {
      const { me: next } = result;
      reset({ firstName: next.firstName, lastName: next.lastName, locale: next.locale });
    }
  });

  return (
    <Form {...form}>
      <form noValidate className="grid max-w-md gap-4" onSubmit={(event) => void submit(event)}>
        <TextField
          control={form.control}
          name="firstName"
          label={t('account:profile.firstName')}
          autoComplete="given-name"
        />
        <TextField
          control={form.control}
          name="lastName"
          label={t('account:profile.lastName')}
          autoComplete="family-name"
        />
        <div className="grid gap-2">
          <label htmlFor="profile-email" className="text-sm font-medium">
            {t('account:profile.email')}
          </label>
          <Input id="profile-email" type="email" value={me.email} readOnly />
        </div>
        <FormField
          control={form.control}
          name="locale"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t('common:language')}</FormLabel>
              <FormControl>
                <select
                  {...field}
                  className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
                >
                  {locales.map((locale) => (
                    <option key={locale} value={locale}>
                      {t(`common:languages.${locale}`)}
                    </option>
                  ))}
                </select>
              </FormControl>
            </FormItem>
          )}
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button
          type="submit"
          className="justify-self-start"
          disabled={!form.formState.isDirty || form.formState.isSubmitting}
        >
          {t('common:save')}
        </Button>
      </form>
    </Form>
  );
}
