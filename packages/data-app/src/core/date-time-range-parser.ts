import * as chrono from 'chrono-node';

import type {
  DateTimeRange,
  RelativeAnchor,
  RelativeUnit,
} from './date-time-range.ts';
import { maxRelativeOffsetMagnitude } from './time-units.ts';

// Adapted from the frontend parser. Absolute fields are encoded as UTC,
// while relative anchors remain unevaluated for the backend.

export type DateTimeRangeParseFailureReason =
  | 'empty'
  | 'unrecognized'
  | 'invalid-range'
  | 'ambiguous';

export type DateTimeRangeParserOptions = {
  /** UTC-encoded reference fields for omitted dates/years. Defaults to the current UTC date/time. */
  now?: Date;
};

export type ParseDateTimeRangeResult =
  | {
      ok: true;
      range: DateTimeRange;
      normalizedInput: string;
      parser:
        | 'relative'
        | 'calendar-preset'
        | 'calendar-range'
        | 'unix'
        | 'chrono';
    }
  | {
      ok: false;
      reason: DateTimeRangeParseFailureReason;
      normalizedInput: string;
    };

type ParseSuccess = Extract<ParseDateTimeRangeResult, { ok: true }>;

// Input whitespace is normalized to single spaces before matching.
const RANGE_SEPARATOR_PATTERN = / ?(?:-|–|—| to ) ?/i;

const RELATIVE_UNIT_PATTERNS: ReadonlyArray<{
  unit: RelativeUnit;
  patterns: readonly string[];
}> = [
  {
    unit: 'SECOND',
    patterns: ['seconds', 'second', 'secs', 'sec', 's'],
  },
  {
    unit: 'MINUTE',
    patterns: ['minutes', 'minute', 'mins', 'min', 'mn', 'm'],
  },
  {
    unit: 'HOUR',
    patterns: ['hours', 'hour', 'hrs', 'hr', 'h'],
  },
  {
    unit: 'DAY',
    patterns: ['days', 'day', 'd'],
  },
  {
    unit: 'WEEK',
    patterns: ['weeks', 'week', 'wks', 'wk', 'w'],
  },
  {
    unit: 'MONTH',
    patterns: ['months', 'month', 'mos', 'mo', 'mon'],
  },
  {
    unit: 'YEAR',
    patterns: ['years', 'year', 'yrs', 'yr', 'y'],
  },
];

const RELATIVE_UNIT_BY_PATTERN = new Map(
  RELATIVE_UNIT_PATTERNS.flatMap(({ unit, patterns }) =>
    patterns.map(pattern => [pattern, unit] as const)
  )
);

const RELATIVE_UNIT_PATTERN = [...RELATIVE_UNIT_BY_PATTERN.keys()]
  .sort((left, right) => right.length - left.length)
  .join('|');

const SLIDING_RELATIVE_PATTERN = new RegExp(
  `^(?:last|past)\\s+(?:(\\d+)\\s*)?(${RELATIVE_UNIT_PATTERN})$`,
  'i'
);

const AGO_RELATIVE_PATTERN = new RegExp(
  `^(\\d+)\\s*(${RELATIVE_UNIT_PATTERN})\\s+ago$`,
  'i'
);

const BARE_RELATIVE_PATTERN = new RegExp(
  `^(\\d+)\\s*(${RELATIVE_UNIT_PATTERN})$`,
  'i'
);

const SINCE_PREFIX_PATTERN = /^(?:since|from) (.+)$/i;

const UNIX_TIMESTAMP_PATTERN = /^\d+$/;

const NOW_KEYWORDS = new Set(['now', 'today']);

function normalizeInput(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

/** Construct wall-clock fields without interpreting the runtime timezone. */
function utcDate(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  millisecond = 0
): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  date.setUTCHours(hour, minute, second, millisecond);
  return date;
}

function success(
  range: DateTimeRange,
  normalizedInput: string,
  parser: ParseSuccess['parser']
): ParseSuccess {
  return { ok: true, range, normalizedInput, parser };
}

function failure(
  reason: DateTimeRangeParseFailureReason,
  normalizedInput: string
): ParseDateTimeRangeResult {
  return { ok: false, reason, normalizedInput };
}

function parseUnixTimestamp(text: string): Date | null {
  if (!UNIX_TIMESTAMP_PATTERN.test(text)) return null;
  const value = Number(text);
  const date = new Date(text.length <= 10 ? value * 1_000 : value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function dateFromChronoComponents(
  components: chrono.ParsedComponents
): Date | null {
  const year = components.get('year');
  const month = components.get('month');
  const day = components.get('day');
  const hour = components.get('hour');
  const minute = components.get('minute');
  const second = components.get('second');
  const millisecond = components.get('millisecond');

  if (year === null || month === null || day === null) {
    return null;
  }

  return utcDate(
    year,
    month - 1,
    day,
    hour ?? 0,
    minute ?? 0,
    second ?? 0,
    millisecond ?? 0
  );
}

// Chrono validates calendar fields using local Date construction, which rejects
// wall-clock times in the host's DST gap. Validate these parse-local components
// as UTC fields instead, without changing Chrono's global parser or prototypes.
const wallClockParser = chrono.casual.clone();
wallClockParser.refiners = wallClockParser.refiners.map(refiner => ({
  refine(context, results) {
    for (const result of results) {
      for (const components of [result.start, result.end]) {
        if (!components) continue;
        components.isValidDate = () => {
          const date = dateFromChronoComponents(components);
          return (
            date !== null &&
            Number.isFinite(date.getTime()) &&
            date.getUTCFullYear() === components.get('year') &&
            date.getUTCMonth() + 1 === components.get('month') &&
            date.getUTCDate() === components.get('day') &&
            date.getUTCHours() === (components.get('hour') ?? 0) &&
            date.getUTCMinutes() === (components.get('minute') ?? 0)
          );
        };
      }
    }
    return refiner.refine(context, results);
  },
}));

function parseAbsoluteResult(
  text: string,
  reference: chrono.ParsingReference
): chrono.ParsedResult | null {
  const trimmed = text.trim();
  const [parsed] = wallClockParser.parse(trimmed, reference, {
    forwardDate: false,
  });

  return parsed?.index === 0 && parsed.text.length === trimmed.length
    ? parsed
    : null;
}

function parseAbsoluteDateTime(
  text: string,
  reference: chrono.ParsingReference,
  end = false
): Date | null {
  const parsed = parseAbsoluteResult(text, reference);
  if (!parsed || parsed.end) return null;
  return absoluteBoundary(parsed.start, end);
}

/** The instant a date names, or as an end, the instant the period it names is
 * over: the next day, or the next month when it names no day. */
function absoluteBoundary(
  components: chrono.ParsedComponents,
  end = false
): Date | null {
  const date = dateFromChronoComponents(components);
  if (!date || components.isCertain('hour')) return date;
  date.setUTCHours(0, 0, 0, 0);
  if (!end) return date;
  // "3 months ago" is a day; only a named month such as "May" is a period.
  const namesMonth =
    !components.tags().has('result/relativeDate') &&
    components.isCertain('month') &&
    !components.isCertain('day') &&
    !components.isCertain('weekday');
  if (namesMonth) date.setUTCMonth(date.getUTCMonth() + 1, 1);
  else date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

function isNowKeyword(text: string): boolean {
  return NOW_KEYWORDS.has(text.trim().toLowerCase());
}

const CALENDAR_MONTH_PATTERN =
  /^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(\d{4}))?$/i;

const CALENDAR_QUARTER_PATTERN =
  /^(?:q([1-4])(?: (\d{4}))?|(\d{4}) q([1-4]))$/i;

const CALENDAR_MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

function parseCalendarPeriod(text: string) {
  if (/^\d{4}$/.test(text)) {
    return { year: Number(text), month: 0, months: 12 };
  }

  const quarter = text.match(CALENDAR_QUARTER_PATTERN);
  if (quarter) {
    const year = quarter[2] ?? quarter[3];
    return {
      year: year ? Number(year) : null,
      month: (Number(quarter[1] ?? quarter[4]) - 1) * 3,
      months: 3,
    };
  }

  const match = text.match(CALENDAR_MONTH_PATTERN);
  if (!match?.[1]) {
    return null;
  }

  return {
    year: match[2] ? Number(match[2]) : null,
    month: CALENDAR_MONTHS.indexOf(match[1].slice(0, 3).toLowerCase()),
    months: 1,
  };
}

function tryParseCalendarRange(
  normalized: string,
  now: Date
): ParseDateTimeRangeResult | null {
  const parts = normalized.split(RANGE_SEPARATOR_PATTERN);
  if (parts.length > 2) {
    return null;
  }

  const first = parseCalendarPeriod(parts[0] ?? '');
  const last = parts.length === 1 ? first : parseCalendarPeriod(parts[1] ?? '');
  if (!first || !last || first.months !== last.months) {
    return null;
  }

  const currentYear = now.getUTCFullYear();
  const fromYear = first.year ?? last.year ?? currentYear;
  const toYear = last.year ?? first.year ?? currentYear;
  const from = utcDate(fromYear, first.month, 1);
  const to = utcDate(toYear, last.month + last.months, 1);

  if (from.getTime() >= to.getTime()) {
    return failure('invalid-range', normalized);
  }

  return success({ from, to }, normalized, 'calendar-range');
}

function tryParseUnixRange(
  normalized: string
): ParseDateTimeRangeResult | null {
  const parts = normalized.split(RANGE_SEPARATOR_PATTERN);
  if (parts.length !== 2) {
    return null;
  }

  const fromPart = parts.at(0);
  const toPart = parts.at(1);
  if (!fromPart || !toPart) {
    return null;
  }

  const from = parseUnixTimestamp(fromPart);
  if (from && isNowKeyword(toPart)) {
    return success({ from, to: null }, normalized, 'unix');
  }

  const to = parseUnixTimestamp(toPart);
  if (!from || !to) {
    return null;
  }

  if (from.getTime() >= to.getTime()) {
    return failure('invalid-range', normalized);
  }

  return success({ from, to }, normalized, 'unix');
}

function tryParseRelative(normalized: string): ParseDateTimeRangeResult | null {
  const since = normalized.match(SINCE_PREFIX_PATTERN)?.[1];
  const match = since
    ? since.match(AGO_RELATIVE_PATTERN)
    : (normalized.match(SLIDING_RELATIVE_PATTERN) ??
      normalized.match(AGO_RELATIVE_PATTERN) ??
      normalized.match(BARE_RELATIVE_PATTERN));
  if (!match) return null;

  const amount = Number(match[1] ?? 1);
  const unit = RELATIVE_UNIT_BY_PATTERN.get(match[2]?.toLowerCase() ?? '');
  if (amount <= 0 || amount > maxRelativeOffsetMagnitude || !unit)
    return failure('unrecognized', normalized);

  return success(
    {
      from: {
        anchor: 'RELATIVE_ANCHOR_NOW',
        offset: [{ amount: -amount, unit }],
      },
      to: null,
    },
    normalized,
    'relative'
  );
}

type CalendarPreset = {
  from: RelativeAnchor;
  /** Start this many units before the anchor and end at it. */
  previous?: RelativeUnit;
  to?: RelativeAnchor;
};

const TODAY: CalendarPreset = { from: 'RELATIVE_ANCHOR_START_OF_TODAY' };
const YESTERDAY: CalendarPreset = {
  from: 'RELATIVE_ANCHOR_START_OF_YESTERDAY',
  to: 'RELATIVE_ANCHOR_START_OF_TODAY',
};
const WEEK_TO_DATE: CalendarPreset = { from: 'RELATIVE_ANCHOR_START_OF_WEEK' };
const MONTH_TO_DATE: CalendarPreset = {
  from: 'RELATIVE_ANCHOR_START_OF_MONTH',
};
const YEAR_TO_DATE: CalendarPreset = { from: 'RELATIVE_ANCHOR_START_OF_YEAR' };

const CALENDAR_PRESETS = new Map<string, CalendarPreset>([
  ['today', TODAY],
  ['td', TODAY],
  ['yesterday', YESTERDAY],
  ['yd', YESTERDAY],
  ['week to date', WEEK_TO_DATE],
  ['this week', WEEK_TO_DATE],
  ['wtd', WEEK_TO_DATE],
  ['month to date', MONTH_TO_DATE],
  ['this month', MONTH_TO_DATE],
  ['mtd', MONTH_TO_DATE],
  ['year to date', YEAR_TO_DATE],
  ['this year', YEAR_TO_DATE],
  ['ytd', YEAR_TO_DATE],
  ['previous week', { ...WEEK_TO_DATE, previous: 'WEEK' }],
  ['pw', { ...WEEK_TO_DATE, previous: 'WEEK' }],
  ['previous month', { ...MONTH_TO_DATE, previous: 'MONTH' }],
  ['pm', { ...MONTH_TO_DATE, previous: 'MONTH' }],
  ['previous year', { ...YEAR_TO_DATE, previous: 'YEAR' }],
  ['py', { ...YEAR_TO_DATE, previous: 'YEAR' }],
]);

function tryParseCalendarPreset(normalized: string): ParseSuccess | null {
  const preset = CALENDAR_PRESETS.get(normalized.toLowerCase());
  if (!preset) return null;
  const { from, previous } = preset;
  const to = previous ? from : preset.to;
  return success(
    {
      from: {
        anchor: from,
        offset: previous ? [{ amount: -1, unit: previous }] : [],
      },
      to: to ? { anchor: to, offset: [] } : null,
    },
    normalized,
    'calendar-preset'
  );
}

function tryParseSinceAbsolute(
  normalized: string,
  reference: chrono.ParsingReference
): ParseDateTimeRangeResult | null {
  const match = normalized.match(SINCE_PREFIX_PATTERN);
  if (!match) {
    return null;
  }

  const remainder = match[1]?.trim();
  if (!remainder) {
    return failure('unrecognized', normalized);
  }

  const range = tryParseAbsoluteRange(remainder, reference);
  if (range) return { ...range, normalizedInput: normalized };
  const absolute = parseAbsoluteDateTime(remainder, reference);
  if (!absolute) {
    return failure('unrecognized', normalized);
  }

  return success({ from: absolute, to: null }, normalized, 'chrono');
}

function tryParseAbsoluteRange(
  normalized: string,
  reference: chrono.ParsingReference
): ParseDateTimeRangeResult | null {
  const parts = normalized.split(RANGE_SEPARATOR_PATTERN);
  if (parts.length !== 2) {
    return null;
  }

  const fromPart = parts.at(0)?.trim();
  const toPart = parts.at(1)?.trim();
  if (!fromPart || !toPart) {
    return null;
  }

  if (isNowKeyword(toPart)) {
    const from = parseAbsoluteDateTime(fromPart, reference);
    if (!from) {
      return null;
    }

    return success({ from, to: null }, normalized, 'chrono');
  }

  // Parse both ends together so an explicit year is shared with the other bound.
  const paired = parseAbsoluteResult(normalized, reference);
  if (paired?.end) {
    const from = absoluteBoundary(paired.start);
    const to = absoluteBoundary(paired.end, true);
    if (!from || !to) return null;
    if (from.getTime() >= to.getTime())
      return failure('invalid-range', normalized);
    return success({ from, to }, normalized, 'chrono');
  }
  const from = parseAbsoluteDateTime(fromPart, reference);

  const to = parseAbsoluteDateTime(toPart, reference, true);

  if (!from || !to) {
    return null;
  }

  if (from.getTime() >= to.getTime()) {
    return failure('invalid-range', normalized);
  }

  return success({ from, to }, normalized, 'chrono');
}

function tryParseAbsoluteDay(
  normalized: string,
  reference: chrono.ParsingReference
): ParseDateTimeRangeResult | null {
  const parsed = parseAbsoluteResult(normalized, reference);
  if (
    !parsed ||
    parsed.end ||
    !parsed.start.isCertain('month') ||
    !parsed.start.isCertain('day') ||
    parsed.start.isCertain('hour')
  ) {
    return null;
  }

  const from = absoluteBoundary(parsed.start);
  const to = absoluteBoundary(parsed.start, true);
  if (!from || !to) return null;

  return success({ from, to }, normalized, 'chrono');
}

export function parseDateTimeRangeInput(
  input: string,
  options?: DateTimeRangeParserOptions
): ParseDateTimeRangeResult {
  const normalizedInput = normalizeInput(input);

  if (!normalizedInput) {
    return failure('empty', normalizedInput);
  }

  const now = options?.now ?? new Date();
  if (!Number.isFinite(now.getTime()))
    return failure('invalid-range', normalizedInput);
  const reference = { instant: now, timezone: 'UTC' };

  return (
    tryParseCalendarRange(normalizedInput, now) ??
    tryParseUnixRange(normalizedInput) ??
    tryParseRelative(normalizedInput) ??
    tryParseCalendarPreset(normalizedInput) ??
    tryParseSinceAbsolute(normalizedInput, reference) ??
    tryParseAbsoluteRange(normalizedInput, reference) ??
    tryParseAbsoluteDay(normalizedInput, reference) ??
    failure('unrecognized', normalizedInput)
  );
}
