import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** The page's h1. Route changes move focus here, so it is focusable from script but not by Tab. */
export function PageHeading({ className, ...props }: ComponentProps<'h1'>) {
  return (
    <h1 tabIndex={-1} className={cn('text-xl font-semibold outline-none', className)} {...props} />
  );
}
