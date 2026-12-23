import {
  formatDateTimeRange,
  parseDateTimeRange,
  type AbsoluteOrRelativeDateTime,
  type DateTimeRange,
  type RelativeDateTime,
} from '@altertable/data-app/contract';
import {
  formatDateRange,
  formatDateTime,
  formatTime,
  type DateFormatOptions,
} from '@altertable/data-app/format';
import {
  dateTimeFormat,
  fixedUnitMilliseconds,
  relativeUnits,
} from '@altertable/data-app/internal';

const { MINUTE, HOUR, DAY } = fixedUnitMilliseconds;

/** Rebased timestamps are wall-clock fields; never convert them through the display timezone. */
export function dateTimeRangeLabel(
  value: DateTimeRange,
  options: DateFormatOptions = {}
) {
  const { from, to } = parseDateTimeRange(value);
  if (!(from instanceof Date) || !(to instanceof Date))
    return formatDateTimeRange(value);
  if (coversWholeDays(from, to))
    return formatDateRange(
      {
        start: from.toISOString().slice(0, 10),
        end: new Date(to.getTime() - 1).toISOString().slice(0, 10),
      },
      options
    );
  const rebased = { ...options, timeZone: 'UTC' };
  return `${formatDateTime(from, rebased)} – ${formatDateTime(to, rebased)}`;
}

export function coversWholeDays(from: Date, to: Date) {
  return from.getTime() % DAY === 0 && to.getTime() % DAY === 0;
}

/** Name a range by what it means: "Past 7 days", "Month to date", or its dates. */
export function describeDateTimeRange(
  value: DateTimeRange,
  options: DateFormatOptions = {}
): string {
  const { from, to } = value;
  if (from instanceof Date) {
    if (to instanceof Date) return dateTimeRangeLabel(value, options);
    return to
      ? formatDateTimeRange(value)
      : `Since ${formatDateTime(from, { ...options, timeZone: 'UTC' })}`;
  }
  const rolling = rollingLength(value);
  if (rolling) {
    const { amount, unit } = rolling;
    if (amount > 1) return `Past ${amount} ${unit.toLowerCase()}s`;
    return unit === 'DAY' ? 'Past 24 hours' : `Past ${unit.toLowerCase()}`;
  }
  return calendarPeriod(value)?.label ?? formatDateTimeRange(value);
}

/** The compact form of a range, which readers can type. Named periods are capital initials
 * such as "MTD"; lengths are lowercase such as "1mo". */
export function dateTimeRangeBadge(value: DateTimeRange): string | undefined {
  const rolling = rollingLength(value);
  if (rolling)
    return rolling.unit === 'DAY' && rolling.amount === 1
      ? '24h'
      : `${rolling.amount}${relativeUnits[rolling.unit]}`;
  const period = calendarPeriod(value);
  if (period) return period.badge;
  // The length of an open-ended range, such as "since July 1", keeps changing.
  return value.from instanceof Date && value.to instanceof Date
    ? durationBadge(value.from, value.to)
    : undefined;
}

function durationBadge(from: Date, to: Date) {
  const months = wholeMonths(from, to);
  if (months) return months % 12 === 0 ? `${months / 12}y` : `${months}mo`;
  const duration = to.getTime() - from.getTime();
  if (duration >= DAY) return `${Math.round(duration / DAY)}d`;
  if (duration >= HOUR) return `${Math.round(duration / HOUR)}h`;
  return `${Math.max(1, Math.round(duration / MINUTE))}m`;
}

/** Months between two month starts, or 0 when a bound falls inside a month. */
export function wholeMonths(from: Date, to: Date) {
  if (
    !coversWholeDays(from, to) ||
    from.getUTCDate() !== 1 ||
    to.getUTCDate() !== 1
  )
    return 0;
  return (
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    to.getUTCMonth() -
    from.getUTCMonth()
  );
}

/** The dates a resolved range covers, short enough to sit beside its label. */
export function dateTimeRangeDates(
  { from, to }: { from: Date; to: Date },
  now: Date,
  { locale = 'en-US' }: DateFormatOptions = {}
) {
  if (to.getTime() - from.getTime() < DAY && !coversWholeDays(from, to)) {
    const times = `${formatTime(from, { locale, timeZone: 'UTC' })} – ${formatTime(to, { locale, timeZone: 'UTC' })}`;
    // Times alone mean the day in progress, so an earlier one is named.
    if (to.getTime() > Math.floor(now.getTime() / DAY) * DAY) return times;
    const day = dateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    return `${day.format(from)}, ${times}`;
  }
  // The end is exclusive, so the last covered day is the one just before it.
  const last = new Date(to.getTime() - 1);
  const year = now.getUTCFullYear();
  const day = dateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
    ...((from.getUTCFullYear() !== year || last.getUTCFullYear() !== year) && {
      year: 'numeric',
    }),
  });
  return day.formatRange(from, last);
}

/** Months vary in days, so a calendar length keeps its own unit. */
export type PeriodLength = { days: number } | { months: number };

type CalendarPeriod = { label: string; badge: string; length: PeriodLength };

/** Periods that run from their start through now, shortest first. */
export const periodsToDate: readonly (CalendarPeriod & {
  range: { from: RelativeDateTime };
})[] = [
  {
    label: 'Today',
    badge: 'TD',
    length: { days: 1 },
    range: { from: { anchor: 'RELATIVE_ANCHOR_START_OF_TODAY', offset: [] } },
  },
  {
    label: 'Week to date',
    badge: 'WTD',
    length: { days: 7 },
    range: { from: { anchor: 'RELATIVE_ANCHOR_START_OF_WEEK', offset: [] } },
  },
  {
    label: 'Month to date',
    badge: 'MTD',
    length: { months: 1 },
    range: { from: { anchor: 'RELATIVE_ANCHOR_START_OF_MONTH', offset: [] } },
  },
  {
    label: 'Year to date',
    badge: 'YTD',
    length: { months: 12 },
    range: { from: { anchor: 'RELATIVE_ANCHOR_START_OF_YEAR', offset: [] } },
  },
];

const previousPeriods: Partial<Record<string, CalendarPeriod>> = {
  WEEK: { label: 'Previous week', badge: 'PW', length: { days: 7 } },
  MONTH: { label: 'Previous month', badge: 'PM', length: { months: 1 } },
  YEAR: { label: 'Previous year', badge: 'PY', length: { months: 12 } },
};

const yesterday: CalendarPeriod = {
  label: 'Yesterday',
  badge: 'YD',
  length: { days: 1 },
};

/** The named calendar period a relative range selects, such as "Month to date". */
export function calendarPeriod({
  from,
  to,
}: DateTimeRange): CalendarPeriod | undefined {
  if (!from || from instanceof Date || to instanceof Date) return undefined;
  const [offset, ...rest] = from.offset;
  if (!offset) {
    if (!to)
      return periodsToDate.find(
        ({ range }) => range.from.anchor === from.anchor
      );
    return from.anchor === 'RELATIVE_ANCHOR_START_OF_YESTERDAY' &&
      to.anchor === 'RELATIVE_ANCHOR_START_OF_TODAY' &&
      to.offset.length === 0
      ? yesterday
      : undefined;
  }
  return offset.amount === -1 &&
    rest.length === 0 &&
    to?.anchor === from.anchor &&
    to.offset.length === 0 &&
    from.anchor === `RELATIVE_ANCHOR_START_OF_${offset.unit}`
    ? previousPeriods[offset.unit]
    : undefined;
}

/** The length of a range that ends now, such as 7 days. */
function rollingLength({ from, to }: DateTimeRange) {
  if (
    to ||
    !from ||
    from instanceof Date ||
    from.anchor !== 'RELATIVE_ANCHOR_NOW'
  )
    return undefined;
  const [offset, ...rest] = from.offset;
  return offset && rest.length === 0 && offset.amount < 0
    ? { amount: -offset.amount, unit: offset.unit }
    : undefined;
}

/** Equal for ranges that always select the same dates, such as "24h" and "1d". */
export function dateTimeRangeKey({ from, to }: DateTimeRange) {
  return `${from ? boundKey(from) : 'any'} ${to ? boundKey(to) : NOW_KEY}`;
}

const NOW_KEY = 'RELATIVE_ANCHOR_NOW 0';

function boundKey(bound: AbsoluteOrRelativeDateTime) {
  if (bound instanceof Date) return bound.toISOString();
  let total = 0;
  for (const { amount, unit } of bound.offset) {
    const length = fixedUnitMilliseconds[unit];
    // Months and years vary in length, so their order and size stay as written.
    if (length === undefined)
      return `${bound.anchor} ${JSON.stringify(bound.offset)}`;
    total += amount * length;
  }
  return `${bound.anchor} ${total}`;
}
