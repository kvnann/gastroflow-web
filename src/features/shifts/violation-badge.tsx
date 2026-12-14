import type { LaborViolation } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { OctagonAlert, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatViolation } from '@/lib/time-format';
import { cn } from '@/lib/utils';

/** Red when a hard rule is broken, amber for warnings only; nothing for a shift without findings. */
export function ViolationBadge({
  violations,
  className,
}: {
  violations: readonly LaborViolation[];
  className?: string;
}) {
  const { t, i18n } = useTranslation('shifts');
  if (violations.length === 0) return null;
  const hard = violations.some((violation) => violation.severity === 'hard');
  const locale = resolveLocale(i18n.language);
  const text = violations.map((violation) => formatViolation(t, violation, locale)).join(' ');
  const Icon = hard ? OctagonAlert : TriangleAlert;
  return (
    <span
      role="img"
      data-severity={hard ? 'hard' : 'soft'}
      aria-label={`${t(hard ? 'severity.hard' : 'severity.soft')}: ${text}`}
      title={text}
      className={cn(
        'inline-flex items-center gap-0.5 rounded px-1 text-xs font-medium',
        hard
          ? 'bg-destructive/15 text-destructive'
          : 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
        className,
      )}
    >
      <Icon aria-hidden className="size-3" />
      {violations.length}
    </span>
  );
}
