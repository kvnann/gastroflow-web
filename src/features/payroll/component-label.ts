import type { Locale } from '@kvnann/gastroflow-i18n';
import type { TFunction } from 'i18next';
import { formatBasisPoints } from './format';

/** Readable name of a pay component key such as `base` or `surcharge:night:2500`. */
export function componentLabel(t: TFunction, key: string, locale: Locale): string {
  const [component, kind, basisPoints] = key.split(':');
  if (component === 'surcharge' && kind && basisPoints) {
    return `${t(`payroll:surchargeKinds.${kind}`, { defaultValue: kind })} ${formatBasisPoints(Number(basisPoints), locale)}`;
  }
  return t(`payroll:components.${key}`, { defaultValue: key });
}
