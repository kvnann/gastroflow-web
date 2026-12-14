import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { WindowDraft } from './staffing-window';

/** The four inputs of one staffing window, shared by the week popover and the exception dialog. */
export function WindowFields({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string;
  value: WindowDraft;
  onChange: (next: WindowDraft) => void;
}) {
  const { t } = useTranslation(['scheduling', 'app']);
  const set = (patch: Partial<WindowDraft>) => {
    onChange({ ...value, ...patch });
  };
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-start`}>{t('app:staffing.start')}</Label>
        <Input
          id={`${idPrefix}-start`}
          type="time"
          step={300}
          value={value.startTime}
          onChange={(event) => {
            set({ startTime: event.target.value });
          }}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-end`}>{t('app:staffing.end')}</Label>
        <Input
          id={`${idPrefix}-end`}
          type="time"
          step={300}
          value={value.endTime}
          onChange={(event) => {
            set({ endTime: event.target.value });
          }}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-headcount`}>{t('scheduling:staffing.headcount')}</Label>
        <Input
          id={`${idPrefix}-headcount`}
          type="number"
          inputMode="numeric"
          min={1}
          max={50}
          value={value.headcount}
          onChange={(event) => {
            set({ headcount: event.target.value });
          }}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-description`}>{t('scheduling:staffing.description')}</Label>
        <Input
          id={`${idPrefix}-description`}
          maxLength={120}
          value={value.description}
          onChange={(event) => {
            set({ description: event.target.value });
          }}
        />
      </div>
    </div>
  );
}
