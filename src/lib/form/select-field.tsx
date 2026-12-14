import type { ComponentProps } from 'react';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';

/** Labelled native select bound to a form field. */
export function SelectField<T extends FieldValues, O = T>({
  control,
  name,
  label,
  options,
  placeholder,
  ...selectProps
}: {
  control: Control<T, unknown, O>;
  name: FieldPath<T>;
  label: string;
  options: readonly { value: string; label: string }[];
  /** Label of an empty first option, for fields without a default. */
  placeholder?: string;
} & Omit<ComponentProps<'select'>, 'name' | 'value' | 'onChange' | 'onBlur' | 'ref'>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <select
              {...selectProps}
              {...field}
              value={field.value ?? ''}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
            >
              {placeholder === undefined ? null : <option value="">{placeholder}</option>}
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
