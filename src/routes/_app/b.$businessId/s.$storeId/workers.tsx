import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireSection } from '@/features/access/guards';
import { useAccess } from '@/features/access/use-access';
import { InvitationsTable } from '@/features/workers/invitations-table';
import { InviteDialog } from '@/features/workers/invite-dialog';
import { WorkersTable } from '@/features/workers/workers-table';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/workers')({
  beforeLoad: ({ context, params }) => requireSection(context, params, 'workers', 'view'),
  staticData: { titleKey: 'nav:workers' },
  component: Page,
});

type Tab = 'team' | 'invitations';

function Page() {
  const { t } = useTranslation(['nav', 'workers', 'app']);
  const { businessId, storeId } = Route.useParams();
  const access = useAccess();
  const [tab, setTab] = useState<Tab>('team');
  const canEdit = access.can('workers', 'edit');
  return (
    <div className="grid gap-4 p-5">
      <div className="flex items-center justify-between gap-4">
        <PageHeading>{t('nav:workers')}</PageHeading>
        {canEdit ? <InviteDialog businessId={businessId} /> : null}
      </div>
      <div role="tablist" aria-label={t('app:workers.tablist')} className="flex gap-1 border-b">
        {(['team', 'invitations'] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`workers-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="workers-panel"
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm font-medium',
              tab === id ? 'border-primary' : 'border-transparent text-muted-foreground',
            )}
            onClick={() => {
              setTab(id);
            }}
          >
            {t(`workers:tabs.${id}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="workers-panel" aria-labelledby={`workers-tab-${tab}`}>
        {tab === 'team' ? (
          <WorkersTable businessId={businessId} storeId={storeId} />
        ) : (
          <InvitationsTable businessId={businessId} canEdit={canEdit} />
        )}
      </div>
    </div>
  );
}
