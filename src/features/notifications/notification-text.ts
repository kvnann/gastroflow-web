import type { Notification } from '@kvnann/gastroflow-contracts';
import { toInstant } from '@kvnann/gastroflow-domain';
import type { Locale } from '@kvnann/gastroflow-i18n';
import type { TFunction } from 'i18next';

type TypeAndPayload<N> = N extends { type: infer T; payload: infer P }
  ? { type: T; payload: P }
  : never;

/** Type and payload of a notification; the type decides which payload fields exist. */
export type RenderableNotification = TypeAndPayload<Notification>;

const DAYS_PER_WEEK = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** A calendar date in the store's zone, formatted at noon there so it cannot slip to a neighbouring day. */
function formatDate(isoDate: string, locale: Locale, timeZone: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    timeZone,
  }).format(toInstant(isoDate, '12:00', timeZone));
}

const formatTime = (slot: { startTime: string; endTime: string }): string =>
  `${slot.startTime}–${slot.endTime}`;

function formatWeeks(weekStarts: string[], locale: Locale): string {
  const format = new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  });
  return weekStarts
    .map((weekStart) => {
      const first = Date.parse(`${weekStart}T00:00:00Z`);
      const last = first + (DAYS_PER_WEEK - 1) * MS_PER_DAY;
      return `${format.format(first)} – ${format.format(last)}`;
    })
    .join(', ');
}

/**
 * Title and body of a notification in the current language, with the same keys as the server's
 * push texts.
 *
 * @param t - i18next translate function.
 * @param n - Stored notification.
 * @param locale - Language of the date formats.
 * @param timeZone - IANA zone of the store; dates are calendar days there.
 */
export function notificationText(
  t: TFunction,
  n: RenderableNotification,
  locale: Locale,
  timeZone: string,
): { title: string; body: string } {
  const key = (suffix: string): string => `notifications:types.${n.type}.${suffix}`;
  const storeName = n.payload.storeName;
  if (n.type === 'shift_plan.published') {
    return {
      title: t(key('title'), { storeName }),
      body: t(key('body'), {
        storeName,
        weeks: formatWeeks(n.payload.weekStarts, locale),
        count: n.payload.shiftCount,
      }),
    };
  }
  const slot = n.payload;
  const common = {
    storeName,
    date: formatDate(slot.date, locale, timeZone),
    time: formatTime(slot),
  };
  const title = t(key('title'), common);
  switch (n.type) {
    case 'shift.changed': {
      const previous = n.payload.previous;
      return {
        title,
        body: previous
          ? t(key('body'), {
              ...common,
              previousDate: formatDate(previous.date, locale, timeZone),
              previousTime: formatTime(previous),
            })
          : t(key('body_noPrevious'), common),
      };
    }
    case 'shift_claim.created':
      return { title, body: t(key('body'), { ...common, claimantName: n.payload.claimantName }) };
    case 'shift_claim.rejected': {
      const { reasonCode, reason } = n.payload;
      if (reasonCode === 'taken') return { title, body: t(key('body_taken'), common) };
      return {
        title,
        body: reason
          ? t(key('body_managerWithReason'), { ...common, reason })
          : t(key('body_manager'), common),
      };
    }
    default:
      return { title, body: t(key('body'), common) };
  }
}
