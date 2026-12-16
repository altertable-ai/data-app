import {
  formatDate,
  formatDateTime,
  parseDateTime,
} from '@altertable/data-app/format';
import { dateTimeFormat } from '@altertable/data-app/internal';

import { utcTicks } from './time-interval.ts';

const day = 86_400_000;
const calendarDatePattern = /^\d{4}-\d{2}-\d{2}$/;
function isCalendarDate(value: unknown): value is string {
  return typeof value === 'string' && calendarDatePattern.test(value);
}
/** Only ISO calendar dates and zoned instants are inferred. Numbers require scale="utc". */
export function chartTimestamp(value: unknown, numeric = false): number | null {
  if (isCalendarDate(value)) {
    return parseDateTime(`${value}T00:00:00Z`)?.getTime() ?? null;
  }
  if (
    value instanceof Date ||
    typeof value === 'string' ||
    (numeric && typeof value === 'number')
  ) {
    return parseDateTime(value)?.getTime() ?? null;
  }
  return null;
}

type ChartTimeModel = {
  start: number;
  end: number;
  times: readonly number[];
  /** Smallest gap in milliseconds; a single instant uses a one-day extent. */
  minimumInterval: number;
  tooltip: (value: unknown) => string;
};

export function timeModel(
  values: readonly unknown[],
  numeric = false
): ChartTimeModel | null {
  const timestamps = new Set<number>();
  for (const value of values) {
    const timestamp = chartTimestamp(value, numeric);
    if (timestamp == null) return null;
    timestamps.add(timestamp);
  }
  const times = [...timestamps].sort((a, b) => a - b);
  const start = times[0];
  const end = times.at(-1);
  if (start == null || end == null) return null;
  let minimumInterval = Infinity;
  let previous: number | undefined;
  for (const time of times) {
    if (previous !== undefined)
      minimumInterval = Math.min(minimumInterval, time - previous);
    previous = time;
  }
  if (times.length === 1) minimumInterval = day;
  const dateOnly = values.every(isCalendarDate);
  const seconds =
    times.some(value => value % 60_000 !== 0) || minimumInterval < 60_000;
  const milliseconds =
    times.some(value => value % 1_000 !== 0) || minimumInterval < 1_000;
  function tooltip(value: unknown) {
    const time = chartTimestamp(value, true);
    if (time == null)
      return typeof value === 'string' || typeof value === 'number'
        ? String(value)
        : '';
    if (dateOnly) return formatDate(new Date(time).toISOString().slice(0, 10));
    if (milliseconds) {
      return dateTimeFormat('en-US', {
        timeZone: 'UTC',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        fractionalSecondDigits: 3,
        hourCycle: 'h23',
      }).format(time);
    }
    return formatDateTime(time, {
      precision: seconds ? 'second' : 'minute',
      timeZone: 'UTC',
    });
  }
  return {
    start,
    end,
    times,
    minimumInterval,
    tooltip,
  };
}

function datePart(value: number, options: Intl.DateTimeFormatOptions) {
  return dateTimeFormat('en-US', {
    ...options,
    timeZone: 'UTC',
  }).format(value);
}

function monthChanged(date: Date, previous: Date | undefined) {
  return (
    !previous ||
    previous.getUTCFullYear() !== date.getUTCFullYear() ||
    previous.getUTCMonth() !== date.getUTCMonth()
  );
}

/** "Nov 30", "Dec 1", "2": a day label names its month only where it changes. */
function dayLabel(value: number, previous: number | undefined) {
  const date = new Date(value);
  return monthChanged(
    date,
    previous === undefined ? undefined : new Date(previous)
  )
    ? datePart(value, { month: 'short', day: 'numeric' })
    : String(date.getUTCDate());
}

/**
 * Axis text for samples a day to a few weeks apart, each at UTC midnight.
 * Null for any other times, so those samples keep their supplied labels.
 * Hidden samples get no text and do not count as the previous label. The
 * last label names its month too, so both ends of the range read alone.
 */
export function dayAxisLabels(
  times: readonly (number | undefined)[],
  shown?: ReadonlySet<number> | null
): readonly (string | undefined)[] | null {
  let previous: number | undefined;
  for (const time of times) {
    if (time === undefined || !Number.isFinite(time) || time % day !== 0)
      return null;
    if (
      previous !== undefined &&
      (time <= previous || time - previous >= 28 * day)
    )
      return null;
    previous = time;
  }
  if (times.length === 0) return null;
  let last = -1;
  times.forEach((_, index) => {
    if (!shown || shown.has(index)) last = index;
  });
  let previousShown: number | undefined;
  return times.map((time, index) => {
    if (time === undefined || (shown && !shown.has(index))) return undefined;
    const label = dayLabel(time, index === last ? undefined : previousShown);
    previousShown = time;
    return label;
  });
}

/** Label steps in days: daily, every other day, weekly, fortnightly, four-weekly. */
const dayLabelSteps = [1, 2, 7, 14, 28];

/**
 * Evenly spaced labels that fit without truncation: the first and the last
 * always, then every step back from the last, so the latest days read first.
 */
export function dayTickIndices(
  times: readonly number[],
  slotWidth: number,
  minimumGap = 44
): ReadonlySet<number> {
  const count = times.length;
  const indices = new Set<number>(count ? [0, count - 1] : []);
  if (count < 3 || slotWidth <= 0) return indices;
  const first = times[0] ?? 0;
  const last = times[count - 1] ?? first;
  const cadence = Math.max(1, (last - first) / (count - 1) / day);
  const stride =
    dayLabelSteps
      .map(step => Math.max(1, Math.round(step / cadence)))
      .find(step => step * slotWidth >= minimumGap) ??
    Math.ceil(minimumGap / slotWidth);
  for (let index = count - 1 - stride; index >= stride; index -= stride)
    indices.add(index);
  return indices;
}

export function timeTicks(model: ChartTimeModel, width: number) {
  const { start, end } = model;
  const firstDate = new Date(start);
  const lastDate = new Date(end);
  // Context distinguishes calendar boundaries within the displayed extent.
  // Constant context belongs in the exact tooltip, not repeated axis labels.
  const spansYears = firstDate.getUTCFullYear() !== lastDate.getUTCFullYear();
  const spansDates =
    firstDate.toISOString().slice(0, 10) !==
    lastDate.toISOString().slice(0, 10);
  const count = Math.max(
    2,
    Math.min(12, Math.floor(width / 80), model.times.length)
  );
  let ticks =
    start === end
      ? [start]
      : utcTicks(
          new Date(start),
          new Date(end),
          Math.min(count, (end - start) / model.minimumInterval)
        ).map(Number);
  const [firstTick, secondTick] = ticks;
  const step =
    firstTick !== undefined && secondTick !== undefined
      ? secondTick - firstTick
      : Math.max(end - start, model.minimumInterval);
  // Calendar intervals are a hint. Keep the actual extent visible, then thin by pixel distance.
  const candidates = [...new Set([start, ...ticks, end])].sort((a, b) => a - b);
  ticks = [start];
  let lastTick = start;
  const gap = step < 1_000 ? 110 : 80;
  for (const value of candidates.slice(1)) {
    if (((value - lastTick) / (end - start)) * width >= gap) {
      ticks.push(value);
      lastTick = value;
    }
  }
  if (end !== start && lastTick !== end) {
    if (ticks.length > 1 && ((end - lastTick) / (end - start)) * width < gap)
      ticks.pop();
    ticks.push(end);
  }
  function label(value: number, index: number) {
    const previousTick = index > 0 ? ticks[index - 1] : undefined;
    const previous =
      previousTick === undefined ? undefined : new Date(previousTick);
    const date = new Date(value);
    const yearChanged =
      !previous || previous.getUTCFullYear() !== date.getUTCFullYear();
    const dateChanged =
      !previous ||
      previous.toISOString().slice(0, 10) !== date.toISOString().slice(0, 10);
    if (step >= 300 * day)
      return { main: String(date.getUTCFullYear()), context: '' };
    if (
      step >= 28 * day &&
      (model.minimumInterval >= 28 * day || end - start >= 180 * day)
    )
      return {
        main: datePart(value, { month: 'short' }),
        context: spansYears && yearChanged ? String(date.getUTCFullYear()) : '',
      };
    if (step >= day && !(model.minimumInterval < day && end - start <= 3 * day))
      return {
        main: dayLabel(
          value,
          index === ticks.length - 1 ? undefined : previousTick
        ),
        context: spansYears && yearChanged ? String(date.getUTCFullYear()) : '',
      };
    return {
      main: datePart(value, {
        hour: '2-digit',
        minute: '2-digit',
        ...(step < 60_000 ? { second: '2-digit' as const } : {}),
        ...(step < 1_000 ? { fractionalSecondDigits: 3 as const } : {}),
        hourCycle: 'h23',
      }),
      context:
        spansDates && dateChanged
          ? datePart(value, {
              month: 'short',
              day: 'numeric',
              ...(spansYears && yearChanged
                ? { year: 'numeric' as const }
                : {}),
            })
          : '',
    };
  }
  return { ticks, label };
}
