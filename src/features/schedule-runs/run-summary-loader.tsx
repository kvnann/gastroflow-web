import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { RunSummary } from './run-summary';
import { scheduleRunQuery } from './use-schedule-runs';

/**
 * Shows the summary of a run read from the API. A realtime event only carries status and progress,
 * so a run that just succeeded is shown as loading until the read that includes its summary lands.
 */
export function RunSummaryLoader({
  businessId,
  storeId,
  runId,
  onClose,
}: {
  businessId: string;
  storeId: string;
  runId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation(['scheduler', 'common']);
  const { data: run } = useQuery({
    ...scheduleRunQuery(businessId, storeId, runId),
    // The cached copy may come from an event; the read always confirms it.
    refetchOnMount: 'always',
  });
  if (!run || (run.status === 'succeeded' && run.summary === null)) {
    return (
      <Dialog
        open
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('scheduler:result.title')}</DialogTitle>
          </DialogHeader>
          <p role="status" className="text-muted-foreground">
            {t('common:loading')}
          </p>
        </DialogContent>
      </Dialog>
    );
  }
  return <RunSummary run={run} open onClose={onClose} />;
}
