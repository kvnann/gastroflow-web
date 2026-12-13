import { Loader2Icon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function FullPageSpinner() {
  const { t } = useTranslation('common');
  return (
    <div role="status" aria-label={t('loading')} className="grid min-h-svh place-items-center">
      <Loader2Icon aria-hidden className="size-8 animate-spin text-muted-foreground" />
    </div>
  );
}
