import { CalendarDateTime } from '@internationalized/date';

import { parseDateTimeRangeInput } from './date-time-range-parser.ts';
import type {
  AbsoluteOrRelativeDateTime,
  DateTimeRange,
  RelativeAnchor,
  RelativeDateTime,
  RelativeUnit,
} from './date-time-range.ts';
import { assertInput, invariant } from './invariant.ts';
import { isRecord } from './record.ts';
import {
  fixedUnitMilliseconds,
  maxRelativeOffsetMagnitude,
} from './time-units.ts';

const anchors: Record<RelativeAnchor, string> = {
  RELATIVE_ANCHOR_NOW: 'Now',
  RELATIVE_ANCHOR_START_OF_TODAY: 'Start of today',
  RELATIVE_ANCHOR_START_OF_YESTERDAY: 'Start of yesterday',
  RELATIVE_ANCHOR_START_OF_TOMORROW: 'Start of tomorrow',
  RELATIVE_ANCHOR_START_OF_WEEK: 'Start of week',
  RELATIVE_ANCHOR_START_OF_MONTH: 'Start of month',
  RELATIVE_ANCHOR_START_OF_YEAR: 'Start of year',
};
const units: Record<RelativeUnit, string> = {
  SECOND: 's',
  MINUTE: 'm',
  HOUR: 'h',
  DAY: 'd',
  WEEK: 'w',
  MONTH: 'mo',
  YEAR: 'y',
};
/** Validate and restore UTC-rebased dates from JSON, without resolving relative bounds. */
export function parseDateTimeRange(
  value: unknown,
  { maxRangeDays }: { maxRangeDays?: number } = {}
): DateTimeRange {
  assertInput(isRecord(value), 'Choose a datetime range.');
  assertInput(
    Object.keys(value).every(key => key === 'from' || key === 'to'),
    'Unknown datetime range field.'
  );
  function bound(raw: unknown): AbsoluteOrRelativeDateTime | null {
    if (raw == null) return null;
    if (raw instanceof Date || typeof raw === 'string') {
      const date = new Date(raw);
      assertInput(
        Number.isFinite(date.getTime()) &&
          (raw instanceof Date || date.toISOString() === raw),
        'Absolute bounds must be UTC ISO dates.'
      );
      return date;
    }
    assertInput(isRecord(raw), 'Invalid datetime bound.');
    assertInput(
      Object.keys(raw).every(key => key === 'anchor' || key === 'offset') &&
        typeof raw.anchor === 'string' &&
        Object.hasOwn(anchors, raw.anchor),
      'Invalid relative anchor.'
    );
    assertInput(
      Array.isArray(raw.offset) && raw.offset.length <= 16,
      'Use at most 16 relative offsets.'
    );
    const offset = raw.offset.map((o: unknown) => {
      assertInput(isRecord(o), 'Invalid relative offset.');
      assertInput(
        Object.keys(o).every(key => key === 'amount' || key === 'unit') &&
          typeof o.amount === 'number' &&
          Number.isSafeInteger(o.amount) &&
          Math.abs(o.amount) <= maxRelativeOffsetMagnitude &&
          typeof o.unit === 'string' &&
          Object.hasOwn(units, o.unit),
        'Invalid relative offset.'
      );
      return { amount: o.amount, unit: o.unit as RelativeUnit };
    });
    return { anchor: raw.anchor as RelativeAnchor, offset };
  }
  const range = { from: bound(value.from), to: bound(value.to) };
  if (range.from instanceof Date && range.to instanceof Date)
    assertInput(range.from < range.to, 'Start must be before end.');
  assertInput(
    maxRangeDays === undefined ||
      (Number.isFinite(maxRangeDays) && maxRangeDays > 0),
    'Maximum range days must be positive.'
  );
  // Only compare bounds whose separation is independent of reporting time and zone.
  // Calendar offsets and mixed absolute/relative bounds require backend resolution.
  let duration: number | undefined;
  if (range.from instanceof Date && range.to instanceof Date) {
    duration = range.to.getTime() - range.from.getTime();
  } else if (
    range.from &&
    !(range.from instanceof Date) &&
    !(range.to instanceof Date)
  ) {
    const to = range.to ?? { anchor: 'RELATIVE_ANCHOR_NOW', offset: [] };
    if (range.from.anchor === to.anchor) {
      function offset(bound: RelativeDateTime) {
        let total = 0;
        for (const item of bound.offset) {
          const unit = fixedUnitMilliseconds[item.unit];
          if (unit === undefined) return undefined;
          total += item.amount * unit;
        }
        return total;
      }
      const start = offset(range.from);
      const end = offset(to);
      if (start !== undefined && end !== undefined) duration = end - start;
    }
  }
  assertInput(
    duration === undefined || duration > 0,
    'Start must be before end.'
  );
  assertInput(
    maxRangeDays === undefined ||
      (!!range.from &&
        (duration === undefined ||
          duration <= maxRangeDays * fixedUnitMilliseconds.DAY)),
    `Choose a range of at most ${maxRangeDays} days.`
  );
  return range;
}

/** Canonical URL/JSON representation. Dates retain their encoded UTC fields. */
export function serializeDateTimeRange(value: DateTimeRange): string {
  return JSON.stringify(parseDateTimeRange(value));
}

/** UTC preview only. Backend execution owns reporting-timezone interpretation. Null start is unbounded; null end is now. */
export function resolveDateTimeRange(
  value: DateTimeRange,
  now = new Date()
): { from: Date | null; to: Date } {
  const range = parseDateTimeRange(value);
  assertInput(Number.isFinite(now.getTime()), 'Invalid reference date.');
  function resolve(bound: AbsoluteOrRelativeDateTime): Date {
    if (bound instanceof Date) return new Date(bound);
    let date = new CalendarDateTime(
      now.getUTCFullYear(),
      now.getUTCMonth() + 1,
      now.getUTCDate(),
      now.getUTCHours(),
      now.getUTCMinutes(),
      now.getUTCSeconds(),
      now.getUTCMilliseconds()
    );
    if (bound.anchor !== 'RELATIVE_ANCHOR_NOW')
      date = date.set({ hour: 0, minute: 0, second: 0, millisecond: 0 });
    switch (bound.anchor) {
      case 'RELATIVE_ANCHOR_START_OF_YESTERDAY':
        date = date.subtract({ days: 1 });
        break;
      case 'RELATIVE_ANCHOR_START_OF_TOMORROW':
        date = date.add({ days: 1 });
        break;
      case 'RELATIVE_ANCHOR_START_OF_WEEK':
        date = date.subtract({ days: (now.getUTCDay() + 6) % 7 });
        break;
      case 'RELATIVE_ANCHOR_START_OF_MONTH':
        date = date.set({ day: 1 });
        break;
      case 'RELATIVE_ANCHOR_START_OF_YEAR':
        date = date.set({ month: 1, day: 1 });
        break;
      case 'RELATIVE_ANCHOR_NOW':
      case 'RELATIVE_ANCHOR_START_OF_TODAY':
        // No shift beyond the time reset above.
        break;
    }
    const durations = {
      SECOND: 'seconds',
      MINUTE: 'minutes',
      HOUR: 'hours',
      DAY: 'days',
      WEEK: 'weeks',
      MONTH: 'months',
      YEAR: 'years',
    } as const;
    for (const offset of bound.offset)
      date = date.add({ [durations[offset.unit]]: offset.amount });
    return date.toDate('UTC');
  }
  const from = range.from ? resolve(range.from) : null;
  const to = range.to ? resolve(range.to) : new Date(now);
  assertInput(!from || from < to, 'Start must be before end.');
  return { from, to };
}

export function formatDateTimeBound(
  value: AbsoluteOrRelativeDateTime | null | undefined,
  fallback = 'Now'
): string {
  if (!value) return fallback;
  if (value instanceof Date)
    return value
      .toISOString()
      .replace('T', ' ')
      .replace(/:00\.000Z$/, '')
      .replace(/Z$/, '');
  const offsets = value.offset
    .map(
      o => `${o.amount >= 0 ? '+' : '−'} ${Math.abs(o.amount)}${units[o.unit]}`
    )
    .join(' ');
  return `${anchors[value.anchor]}${offsets ? ` ${offsets}` : ''}`;
}
export function formatDateTimeRange(value: DateTimeRange): string {
  const range = parseDateTimeRange(value);
  const from = range.from;
  if (
    from &&
    !(from instanceof Date) &&
    from.anchor === 'RELATIVE_ANCHOR_NOW' &&
    !range.to
  ) {
    const [offset] = from.offset;
    if (from.offset.length === 1 && offset && offset.amount < 0)
      return `Last ${Math.abs(offset.amount)}${units[offset.unit]}`;
  }
  return `${formatDateTimeBound(from, 'Any time')} → ${formatDateTimeBound(range.to)}`;
}

/** Parse one bound without resolving relative anchors or offsets. */
export function parseDateTimeBound(
  text: string
): AbsoluteOrRelativeDateTime | null {
  const input = text.trim();
  assertInput(!!input, 'Enter a date, time, or relative expression.');
  for (const [anchor, label] of Object.entries(anchors)) {
    if (!input.toLowerCase().startsWith(label.toLowerCase())) continue;
    const suffix = input.slice(label.length).trim();
    if (!/^(?:[+−-]\s*\d+\s*(?:mo|[smhdwy])\s*)*$/.test(suffix)) continue;
    const offset = Array.from(
      suffix.matchAll(/([+−-])\s*(\d+)\s*(mo|[smhdwy])/g),
      ([, sign, amount, abbreviation]) => {
        const unit = Object.entries(units).find(
          ([, candidate]) => candidate === abbreviation
        );
        invariant(unit, 'Unknown relative offset unit.');
        return {
          amount: Number(amount) * (sign === '+' ? 1 : -1),
          unit: unit[0] as RelativeUnit,
        };
      }
    );
    // Validate the bound without comparing it to an implicit "now" end.
    return parseDateTimeRange({ to: { anchor, offset } }).to ?? null;
  }
  // datetime-local controls encode fields without performing a local-time conversion.
  if (
    /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{3})?)?Z?)?$/.test(input)
  ) {
    const encoded = input.includes('T')
      ? input.replace(/Z$/, '')
      : `${input}T00:00`;
    const date = new Date(`${encoded}Z`);
    assertInput(
      Number.isFinite(date.getTime()) && date.toISOString().startsWith(encoded),
      'Choose a valid date and time.'
    );
    return date;
  }
  const parsed = parseDateTimeRangeInput(input);
  if (parsed.ok && parsed.range.from) return parsed.range.from;
  const since = parseDateTimeRangeInput(`since ${input}`);
  assertInput(
    since.ok && !!since.range.from,
    'Enter a date, time, or relative expression.'
  );
  return since.range.from;
}
