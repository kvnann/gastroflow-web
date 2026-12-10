'use client';

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

const Toaster = ({ ...props }: ToasterProps) => {
  const { t } = useTranslation('app');
  return (
    <Sonner
      theme="light"
      className="toaster group"
      // The built-in label is English and appends the raw hotkey name ("alt+T").
      customAriaLabel={t('notifications')}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--gf-color-bg)',
          '--normal-text': 'var(--gf-color-text)',
          '--normal-border': 'var(--gf-color-border)',
          '--border-radius': 'var(--gf-radius-lg)',
        } as CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
