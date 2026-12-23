export { parseDateTimeRangeInput } from './date-time-range-parser.ts';
export type {
  DateTimeRangeParserOptions,
  DateTimeRangeParseFailureReason,
  ParseDateTimeRangeResult,
} from './date-time-range-parser.ts';
export type {
  DateTimeRange,
  AbsoluteOrRelativeDateTime,
  RelativeDateTime,
  RelativeAnchor,
  RelativeOffset,
  RelativeUnit,
} from './date-time-range.ts';
import { parseDateTime, type DateFormatOptions } from './date-format.ts';
export {
  formatDate,
  formatDateTime,
  formatTime,
  parseDateTime,
  type DateFormat,
  type DateFormatOptions,
  type DateTimeFormatOptions,
} from './date-format.ts';
import { dateTimeFormat, numberFormat } from './intl-cache.ts';

/** Shared `Intl` formatters, created once per locale and options, for code that
 * formats many values, such as a chart's ticks and labels. */
export { dateTimeFormat, numberFormat };

/**
 * Date and number formatting with explicit units and missing-value behavior.
 * @module @altertable/data-app/format
 */
type CommonOptions = { locale?: string; missing?: string };

/** Compact, unambiguous calendar dates for labels and request status. */
export function formatDateRange(
  { start, end }: { start: string; end: string },
  options: DateFormatOptions = {}
): string {
  const first = parseDateTime(`${start}T00:00:00Z`);
  const last = parseDateTime(`${end}T00:00:00Z`);
  if (!first || !last || start > end) return options.missing ?? '—';
  if (options.locale && options.locale !== 'en-US') {
    try {
      return dateTimeFormat(options.locale, {
        dateStyle: 'medium',
        timeZone: 'UTC',
      }).formatRange(first, last);
    } catch {
      return options.missing ?? '—';
    }
  }

  function format(date: Date, options: Intl.DateTimeFormatOptions) {
    return dateTimeFormat('en-US', {
      ...options,
      timeZone: 'UTC',
    }).format(date);
  }

  function formatFullDate(date: Date) {
    return format(date, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  if (start === end) return formatFullDate(first);
  if (first.getUTCFullYear() !== last.getUTCFullYear())
    return `${formatFullDate(first)}–${formatFullDate(last)}`;
  const firstMonth = format(first, { month: 'short' });
  const lastMonth = format(last, { month: 'short' });
  const firstDay = first.getUTCDate();
  const lastDay = last.getUTCDate();

  return firstMonth === lastMonth
    ? `${firstMonth} ${firstDay}–${lastDay}, ${last.getUTCFullYear()}`
    : `${firstMonth} ${firstDay}–${lastMonth} ${lastDay}, ${last.getUTCFullYear()}`;
}

export type MetricFormat =
  | { kind: 'count'; compact?: boolean; locale?: string }
  | {
      kind: 'ratio';
      maximumFractionDigits?: number;
      /** Prefixes gains with `+`, for a change rather than a level. */
      signed?: boolean;
      locale?: string;
    }
  | {
      kind: 'currency';
      currency: string;
      /** Writes large amounts short, as `$1.2K`. */
      compact?: boolean;
      maximumFractionDigits?: number;
      locale?: string;
    };

export function formatMetric(value: number, format: MetricFormat): string {
  if (format.kind === 'count') return formatCount(value, format);
  if (format.kind === 'ratio') return formatPercent(value, format);

  const { compact = false, maximumFractionDigits } = format;
  return formatNumber(value, {
    style: 'currency',
    currency: format.currency,
    locale: format.locale,
    ...(compact && { notation: 'compact', maximumFractionDigits: 1 }),
    ...(maximumFractionDigits !== undefined && {
      maximumFractionDigits,
      minimumFractionDigits: Math.min(2, maximumFractionDigits),
    }),
  });
}

/** Missing and non-finite values use the `missing` label; negative zero renders as zero. */
export function formatNumber(
  value: number | null | undefined,
  options: CommonOptions & Intl.NumberFormatOptions = {}
): string {
  const { locale = 'en-US', missing = '—', ...numberOptions } = options;

  return value === null || value === undefined || !Number.isFinite(value)
    ? missing
    : numberFormat(locale, numberOptions).format(
        Object.is(value, -0) ? 0 : value
      );
}

/** Negative counts render as missing. Compact notation is opt-in. */
export function formatCount(
  value: number | null | undefined,
  options: CommonOptions & { compact?: boolean } = {}
): string {
  const { compact = false, ...common } = options;
  if (typeof value === 'number' && value < 0) {
    return common.missing ?? '—';
  }

  return formatNumber(value, {
    ...common,
    ...(compact && { notation: 'compact', maximumFractionDigits: 1 }),
  });
}

const pluralRules = new Intl.PluralRules('en-US');

export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`
): string {
  return pluralRules.select(count) === 'one' ? singular : plural;
}

/** Accepts a ratio (0.116), not a percentage (11.6). `signed` prefixes gains
 * with `+`, for a change such as `+2.4%`. */
export function formatPercent(
  ratio: number | null | undefined,
  options: CommonOptions & {
    maximumFractionDigits?: number;
    signed?: boolean;
  } = {}
): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) {
    return options.missing ?? '—';
  }
  const digits =
    options.maximumFractionDigits ?? (Math.abs(ratio) < 0.01 ? 2 : 1);
  const percentOptions = {
    locale: options.locale,
    style: 'percent' as const,
    maximumFractionDigits: digits,
  };
  const smallestVisibleRatio = 10 ** -digits / 100;
  if (ratio !== 0 && Math.round(Math.abs(ratio) / smallestVisibleRatio) === 0) {
    const boundary = formatNumber(smallestVisibleRatio, percentOptions);

    return ratio > 0
      ? `<${options.signed ? '+' : ''}${boundary}`
      : `>−${boundary}`;
  }

  return formatNumber(ratio, {
    ...percentOptions,
    ...(options.signed && { signDisplay: 'exceptZero' }),
  });
}

export { formatDateTimeRange } from './date-time-range-value.ts';
