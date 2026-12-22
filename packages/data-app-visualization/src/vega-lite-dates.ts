import { parseDateTime } from '@altertable/data-app/format';

import {
  datePattern,
  dayLength as day,
  dayOfYear,
  weekOfYear,
  yearStart,
} from './vega-lite-format.ts';

// Dates are always read and shown in UTC.

/** The calendar parts a time unit can join, from longest to shortest. */
const parts = [
  'year',
  'quarter',
  'month',
  'week',
  'dayofyear',
  'date',
  'day',
  'hours',
  'minutes',
  'seconds',
  'milliseconds',
] as const;
type Part = (typeof parts)[number];

/** The units Vega-Lite names, such as `yearmonth`. */
const timeUnits = new Set([
  ...parts,
  'yearquarter',
  'yearquartermonth',
  'yearmonth',
  'yearmonthdate',
  'yearmonthdatehours',
  'yearmonthdatehoursminutes',
  'yearmonthdatehoursminutesseconds',
  'yearweek',
  'yearweekday',
  'yearweekdayhours',
  'yearweekdayhoursminutes',
  'yearweekdayhoursminutesseconds',
  'yeardayofyear',
  'quartermonth',
  'monthdate',
  'monthdatehours',
  'monthdatehoursminutes',
  'monthdatehoursminutesseconds',
  'weekday',
  'weekdayhours',
  'weekdayhoursminutes',
  'weekdayhoursminutesseconds',
  'dayhours',
  'dayhoursminutes',
  'dayhoursminutesseconds',
  'hoursminutes',
  'hoursminutesseconds',
  'minutesseconds',
  'secondsmilliseconds',
]);

export type TimeUnit = {
  name: string;
  parts: readonly Part[];
  /** Groups the last part, such as every 15 `minutes`. */
  step: number;
};

export function timeUnitOf(name: unknown, step = 1): TimeUnit | undefined {
  if (typeof name !== 'string') return undefined;
  const plain = name.replace(/^utc/, '');
  if (!timeUnits.has(plain)) return undefined;
  const found: Part[] = [];
  let rest = plain;
  while (rest) {
    const part = parts.find(candidate => rest.startsWith(candidate));
    if (!part) return undefined;
    found.push(part);
    rest = rest.slice(part.length);
  }
  return { name: plain, parts: found, step };
}

/** Units with a year keep their place in time; the others repeat. */
export function isLasting({ parts: [first] }: TimeUnit) {
  return first === 'year';
}

/** Vega's year for units without one: a leap year that starts on a Sunday. */
const sharedYear = 2012;

/** The start of the date's unit, in 2012 for units without a year. */
export function truncate(date: Date, unit: TimeUnit): Date {
  const last = unit.parts.at(-1);
  function read(part: Part, value: number, first = 0) {
    if (!unit.parts.includes(part)) return first;
    return part === last && unit.step > 1
      ? first + Math.floor((value - first) / unit.step) * unit.step
      : value;
  }
  const has = new Set(unit.parts);
  const year = has.has('year')
    ? read('year', date.getUTCFullYear())
    : sharedYear;
  const month = has.has('month')
    ? read('month', date.getUTCMonth())
    : read('quarter', Math.floor(date.getUTCMonth() / 3)) * 3;
  let place = 1;
  if (has.has('week') || has.has('day')) {
    const week = has.has('week') ? read('week', weekOfYear(date)) : 1;
    const weekday = has.has('day') ? date.getUTCDay() : 0;
    const first = new Date(yearStart(year)).getUTCDay();
    place = weekday + week * 7 - ((first + 6) % 7);
  } else if (has.has('date')) place = read('date', date.getUTCDate(), 1);
  else if (has.has('dayofyear')) place = read('dayofyear', dayOfYear(date), 1);
  const time = Date.UTC(
    2000,
    0,
    1,
    read('hours', date.getUTCHours()),
    read('minutes', date.getUTCMinutes()),
    read('seconds', date.getUTCSeconds()),
    read('milliseconds', date.getUTCMilliseconds())
  );
  const start = new Date(yearStart(year));
  start.setUTCMonth(month, place);
  return new Date(start.getTime() + time - Date.UTC(2000, 0));
}

/** Where the unit that starts at `start` ends. */
export function unitEnd(start: Date, unit: TimeUnit): Date {
  const end = new Date(start);
  const { step } = unit;
  switch (unit.parts.at(-1)) {
    case 'year':
      end.setUTCFullYear(end.getUTCFullYear() + step);
      break;
    case 'quarter':
      end.setUTCMonth(end.getUTCMonth() + 3 * step);
      break;
    case 'month':
      end.setUTCMonth(end.getUTCMonth() + step);
      break;
    case 'week':
      end.setUTCDate(end.getUTCDate() + 7 * step);
      break;
    case 'hours':
      end.setTime(end.getTime() + 3_600_000 * step);
      break;
    case 'minutes':
      end.setTime(end.getTime() + 60_000 * step);
      break;
    case 'seconds':
      end.setTime(end.getTime() + 1000 * step);
      break;
    case 'milliseconds':
      end.setTime(end.getTime() + step);
      break;
    default:
      end.setUTCDate(end.getUTCDate() + step);
  }
  return end;
}

/** How Vega-Lite writes each part, and the runs of parts it writes together. */
const unitPatterns: Record<string, string> = {
  'year month date': '%b %d, %Y',
  'year month': '%b %Y',
  'hours minutes': '%H:%M',
  year: '%Y',
  quarter: 'Q%q',
  month: '%b',
  date: '%d',
  week: 'W%U',
  day: '%a',
  dayofyear: '%j',
  hours: '%H:00',
  minutes: '00:%M',
  seconds: ':%S',
  milliseconds: '.%L',
};

export function unitLabel(unit: TimeUnit): (date: Date) => string {
  const texts: string[] = [];
  for (let index = 0; index < unit.parts.length;) {
    let size = unit.parts.length - index;
    while (!unitPatterns[unit.parts.slice(index, index + size).join(' ')])
      size -= 1;
    texts.push(
      unitPatterns[unit.parts.slice(index, index + size).join(' ')] ?? ''
    );
    index += size;
  }
  return datePattern(texts.join(' ').replaceAll(/ (?=[:.])/g, ''));
}

/** The unit whose spans come closest to `maxbins` across a time range. */
export function unitForRange(
  low: number,
  high: number,
  maxbins: number
): TimeUnit {
  const second = 1000;
  const hour = 3_600_000;
  const candidates: [string, number, number][] = [
    ...[1, 5, 15, 30].map((step): [string, number, number] => [
      'yearmonthdatehoursminutesseconds',
      step,
      step * second,
    ]),
    ...[1, 5, 15, 30].map((step): [string, number, number] => [
      'yearmonthdatehoursminutes',
      step,
      step * 60 * second,
    ]),
    ...[1, 3, 6, 12].map((step): [string, number, number] => [
      'yearmonthdatehours',
      step,
      step * hour,
    ]),
    ['yearmonthdate', 1, day],
    ['yearweek', 1, 7 * day],
    ['yearmonth', 1, 30 * day],
    ['yearmonth', 3, 90 * day],
    ['year', 1, 365 * day],
  ];
  const target = (high - low) / maxbins;
  const [name, step] = candidates.reduce((best, candidate) =>
    Math.abs(Math.log(candidate[2] / target)) <
    Math.abs(Math.log(best[2] / target))
      ? candidate
      : best
  );
  return timeUnitOf(name, step) ?? { name: 'year', parts: ['year'], step: 1 };
}

/** A SQL date, datetime, or epoch milliseconds; null when it is none. */
export function toDate(value: unknown): Date | null {
  if (typeof value === 'string') return parseDateTime(isoText(value));
  return typeof value === 'number' || value instanceof Date
    ? parseDateTime(value)
    : null;
}

/** An instant as ISO text, without a time at midnight. */
export function dateText(date: Date) {
  const iso = date.toISOString();
  return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso;
}

/** SQL dates and datetimes as ISO instants; a missing time zone reads as UTC. */
function isoText(value: string) {
  const match =
    /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?) ?(Z|[+-]\d{2}(?::?\d{2})?)?)?)?)?$/.exec(
      value.trim()
    );
  if (!match) return value;
  const [, year, month = '01', date = '01', time = '00:00', zone = 'Z'] = match;
  const offset =
    zone === 'Z'
      ? zone
      : `${zone.slice(0, 3)}:${zone.slice(3).replace(':', '') || '00'}`;
  return `${year}-${month}-${date}T${time}${offset}`;
}
