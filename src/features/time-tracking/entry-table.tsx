import type { TimeEntry } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useAccess } from '@/features/access/use-access';
import { formatShortDate } from '@/features/shifts/plan-format';
import { CorrectionDialog } from './correction-dialog';
import type { CorrectionKind } from './correction-form-state';
import { CorrectionsHistory } from './corrections-history';
import { EntryFlags } from './entry-flags';
import { formatClock, formatDuration } from './format';
import { UnplannedActions } from './unplanned-actions';

interface Props {
  businessId: string;
  storeId: string;
  timeZone: string;
  entries: readonly TimeEntry[];
  showMember?: boolean;
  showDate?: boolean;
}

/** Entries of the manager views: rows with flags, unplanned time and the actions the member may use. */
export function EntryTable({
  businessId,
  storeId,
  timeZone,
  entries,
  showMember = true,
  showDate = false,
}: Props) {
  const { t, i18n } = useTranslation(['timeTracking', 'app']);
  const locale = resolveLocale(i18n.language);
  const access = useAccess();
  const canEdit = access.ready && access.can('time_tracking', 'edit');
  // The key, not the row: a refetch after a conflict must give the dialog the new version.
  const [dialog, setDialog] = useState<{ mode: CorrectionKind; entry: TimeEntry } | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const found = dialog ? entries.find((entry) => entry.key === dialog.entry.key) : undefined;
  const current = dialog ? (found ?? dialog.entry) : null;

  const pauses = (entry: TimeEntry): string =>
    entry.breaks.length === 0 ? '–' : formatDuration(entry.breakMinutes);
  const clock = (entry: TimeEntry): string =>
    `${formatClock(entry.startAt, timeZone)}–${
      entry.endAt ? formatClock(entry.endAt, timeZone) : t('timeTracking:entry.open')
    }`;

  return (
    <>
      {/* The table may be empty while its dialog is still open (the entry just left the list). */}
      {entries.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted-foreground">
              <tr>
                {showMember && <th className="p-2 font-medium">{t('app:timeTracking.member')}</th>}
                {showDate && (
                  <th className="p-2 font-medium">{t('timeTracking:entry.workDate')}</th>
                )}
                <th className="p-2 font-medium">{t('app:timeTracking.time')}</th>
                <th className="p-2 font-medium">{t('timeTracking:entry.breaks')}</th>
                <th className="p-2 font-medium">{t('timeTracking:entry.worked')}</th>
                <th className="p-2 font-medium">{t('timeTracking:entry.planned')}</th>
                <th className="p-2 font-medium">{t('timeTracking:unplanned.title')}</th>
                <th className="p-2 font-medium">{t('timeTracking:entry.flags')}</th>
                <th className="p-2 font-medium">
                  <span className="sr-only">{t('app:timeTracking.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {entries.map((entry) => (
                <tr key={entry.key} className="align-top">
                  {showMember && (
                    <td className="p-2 font-medium">
                      {entry.member.firstName} {entry.member.lastName}
                    </td>
                  )}
                  {showDate && <td className="p-2">{formatShortDate(entry.workDate, locale)}</td>}
                  <td className="p-2">
                    {clock(entry)}
                    {entry.corrected && (
                      <span className="ml-2 rounded-full border px-2 py-0.5 text-xs">
                        {t('timeTracking:entry.corrected')}
                      </span>
                    )}
                  </td>
                  <td className="p-2">{pauses(entry)}</td>
                  <td className="p-2">{formatDuration(entry.workedMinutes)}</td>
                  <td className="p-2">{formatDuration(entry.plannedOverlapMinutes)}</td>
                  <td className="p-2">
                    {entry.unplannedMinutes > 0 ? (
                      <>
                        {t('timeTracking:unplanned.minutes', { minutes: entry.unplannedMinutes })}
                        {' · '}
                        {t(`timeTracking:unplanned.${entry.unplanned.status}`)}
                      </>
                    ) : (
                      '–'
                    )}
                  </td>
                  <td className="p-2">
                    <EntryFlags flags={entry.flags} />
                  </td>
                  <td className="p-2">
                    <div className="flex flex-wrap justify-end gap-1">
                      {canEdit && (
                        <>
                          <UnplannedActions
                            businessId={businessId}
                            storeId={storeId}
                            entry={entry}
                          />
                          {(['adjust', 'void'] as const).map((mode) => (
                            <Button
                              key={mode}
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setDialog({ mode, entry });
                              }}
                            >
                              {t(`timeTracking:correction.kind.${mode}`)}
                            </Button>
                          ))}
                        </>
                      )}
                      {entry.corrected && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-expanded={history === entry.key}
                          onClick={() => {
                            setHistory(history === entry.key ? null : entry.key);
                          }}
                        >
                          {t('timeTracking:correction.history')}
                        </Button>
                      )}
                    </div>
                    {history === entry.key && (
                      <CorrectionsHistory
                        businessId={businessId}
                        storeId={storeId}
                        entryKey={entry.key}
                        memberId={entry.memberId}
                        workDate={entry.workDate}
                        timeZone={timeZone}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dialog && current && (
        <CorrectionDialog
          businessId={businessId}
          storeId={storeId}
          timeZone={timeZone}
          mode={dialog.mode}
          entry={current}
          gone={found === undefined}
          onClose={() => {
            setDialog(null);
          }}
        />
      )}
    </>
  );
}
