import {
  fromDate,
  parseDate,
  toCalendarDateTime,
  today,
} from '@internationalized/date';

import type { DateTimeRangeSelection } from './date-time-filter.ts';
import {
  parseDateTimeRange,
  resolveDateTimeRange,
} from './date-time-range-value.ts';
import type {
  DateTimeRange,
  ResolvedDateTimeRange,
} from './date-time-range.ts';
import { assertAuthoring, assertInput } from './invariant.ts';
import { fixedUnitMilliseconds } from './time-units.ts';

export type DateTimeRangeBaseline = NonNullable<
  DateTimeRangeSelection['comparison']
>;

const week = 7 * 86_400_000;

/** What an operation receives for a date filter: resolved bounds, `from` inclusive and
 * `to` exclusive, and an earlier window of equal length while the comparison is on. */
export type DateTimeRangeInput = {
  range: ResolvedDateTimeRange;
  comparison: ResolvedDateTimeRange | null;
  /** Original selection, retained so relative bounds can be resolved when a query runs. */
  selection?: DateTimeRangeSelection;
  /** The instant the browser resolved `range` from; queries resolve `selection` from
   * it too, so the page's sections share one window. */
  reference?: string;
};

export type DateTimeRangePolicyOptions = {
  minDate?: string;
  maxDate?: string | (() => string);
  maxRangeDays?: number;
  timeZone: string;
  completeDays?: boolean;
};

/** A date filter's coverage, duration limit, and reporting time zone. Parsing preserves relative values. */
export type DateTimeRangePolicy = ReturnType<typeof createDateTimeRangePolicy>;

export function createDateTimeRangePolicy({
  minDate,
  maxDate: sourceMaxDate,
  maxRangeDays,
  timeZone,
  completeDays = false,
}: DateTimeRangePolicyOptions) {
  assertAuthoring(
    maxRangeDays === undefined ||
      (Number.isInteger(maxRangeDays) && maxRangeDays > 0),
    'maxRangeDays must be a positive integer.'
  );
  if (minDate) parseDate(minDate);
  if (typeof sourceMaxDate === 'string') parseDate(sourceMaxDate);
  today(timeZone);
  function reference(now: Date) {
    assertInput(Number.isFinite(now.getTime()), 'Invalid reference date.');
    // Resolve symbolic anchors using reporting-zone wall-clock fields, not browser-local fields.
    return toCalendarDateTime(fromDate(now, timeZone)).toDate('UTC');
  }
  function bounds(now = new Date()) {
    const date = reference(now).toISOString().slice(0, 10);
    const latest = parseDate(date)
      .subtract({ days: completeDays ? 1 : 0 })
      .toString();
    const sourceMax =
      typeof sourceMaxDate === 'function' ? sourceMaxDate() : sourceMaxDate;
    if (sourceMax) parseDate(sourceMax);
    return {
      minDate,
      maxDate: sourceMax && sourceMax < latest ? sourceMax : latest,
      maxRangeDays,
      timeZone,
    };
  }
  function resolve(value: unknown, now = new Date()): ResolvedDateTimeRange {
    // Resolving parses the value first.
    const range = resolveDateTimeRange(value as DateTimeRange, reference(now));
    const limits = bounds(now);
    assertInput(range.from, 'Choose a bounded datetime range.');
    assertInput(
      maxRangeDays === undefined ||
        range.to.getTime() - range.from.getTime() <=
          maxRangeDays * fixedUnitMilliseconds.DAY,
      `Choose a range of at most ${maxRangeDays} days.`
    );
    assertInput(
      !minDate || range.from >= parseDate(minDate).toDate('UTC'),
      'Range starts before available source coverage.'
    );
    assertInput(
      range.to <= parseDate(limits.maxDate).add({ days: 1 }).toDate('UTC'),
      'Range ends after available source coverage.'
    );
    return { from: range.from, to: range.to };
  }
  function parse(value: unknown, now = new Date()): DateTimeRange {
    const range = parseDateTimeRange(value);
    resolve(range, now);
    return range;
  }
  /** Hours that have not happened yet hold no data; ending there keeps comparisons equal. */
  function endAtNow(
    range: ResolvedDateTimeRange,
    now = new Date()
  ): ResolvedDateTimeRange {
    const current = reference(now);
    if (range.to <= current) return range;
    return {
      from: range.from,
      to: range.from > current ? range.from : current,
    };
  }
  /** The same window earlier, ending as far before now as the range does: by one selected
   * length, or by a week so a day meets the same weekday. */
  function comparison(
    value: unknown,
    now = new Date(),
    base: DateTimeRangeBaseline = 'previous'
  ): ResolvedDateTimeRange | null {
    const selected = resolve(value, now);
    const length = selected.to.getTime() - selected.from.getTime();
    // A range longer than a week would overlap the one a week before.
    const shift = base === 'week' ? Math.max(length, week) : length;
    const range = endAtNow(selected, now);
    const previous = {
      from: new Date(range.from.getTime() - shift),
      to: new Date(range.to.getTime() - shift),
    };
    try {
      return resolve(previous, now);
    } catch {
      return null;
    }
  }
  return {
    timeZone,
    bounds,
    /** Validate coverage and duration while preserving symbolic relative bounds. */
    parse,
    /** Resolve to UTC-rebased bounds using reporting-zone wall-clock fields, then validate policy. */
    resolve,
    /** Return the comparison window, or null when source coverage excludes it. */
    comparison,
    /** End a resolved range at the reference time when it runs past it. */
    endAtNow,
    /** Resolve both periods against one reference instant, ending the range at now. */
    request(
      value: unknown,
      compare?: DateTimeRangeBaseline,
      now = new Date()
    ): DateTimeRangeInput {
      const range = endAtNow(resolve(value, now), now);
      const previous = compare ? comparison(value, now, compare) : null;
      assertInput(
        !compare || previous,
        'Comparison is outside available source coverage.'
      );
      return { range, comparison: previous };
    },
  };
}

/** Round `now` down to `step` milliseconds of wall-clock time in `timeZone`, so page loads
 * within one step resolve relative ranges to the same bounds, never before the start of
 * the current day. Subtracting from the instant keeps the offset across DST changes. */
export function floorReference(
  now: Date,
  step: number,
  timeZone: string
): Date {
  const zoned = fromDate(now, timeZone);
  const sinceMidnight =
    ((zoned.hour * 60 + zoned.minute) * 60 + zoned.second) * 1000 +
    zoned.millisecond;
  const sinceDayStart =
    now.getTime() -
    zoned
      .set({ hour: 0, minute: 0, second: 0, millisecond: 0 })
      .toDate()
      .getTime();
  return new Date(
    now.getTime() - Math.min(sinceMidnight % step, sinceDayStart)
  );
}
