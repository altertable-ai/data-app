import {
  dateTimeFormat,
  invariant,
  numberFormat,
} from '@altertable/data-app/internal';

import { coversWholeDays } from './date-time-range-label.ts';

type DateTimeRangeSegmentKind = 'month' | 'day' | 'year' | 'hour' | 'minute';

type DateTimeRangeSegment = {
  kind: DateTimeRangeSegmentKind;
  start: number;
  end: number;
};

/** How dates read in the input. */
export type DateTimeInputFormat = {
  locale: string;
  /** Wall-clock time in the reporting zone, which gives dates without a year theirs. */
  now: Date;
};

/** Whole-day ranges read as days; others show the time of each bound. */
type EndpointPrecision = 'day' | 'minute';

/** Which fields a date shows. The year is left out when it is the current one. */
type EndpointShape = { precision: EndpointPrecision; hasYear: boolean };

type DateTimeRangeEndpoint = EndpointShape & {
  start: number;
  end: number;
  month: number;
  day: number;
  year: number;
  hour: number;
  minute: number;
  segments: DateTimeRangeSegment[];
};

type DateTimeRangeInputSelection = {
  start: number;
  end: number;
};

type DateTimeRangeInputEdit = DateTimeRangeInputSelection & {
  value: string;
};

export function getDateTimeRangeInputSegmentSelection({
  value,
  format,
  selectionStart,
  selectionEnd,
  direction,
}: {
  value: string;
  format: DateTimeInputFormat;
  selectionStart: number;
  selectionEnd: number;
  direction: -1 | 1;
}): DateTimeRangeInputSelection | null {
  const segments = getDateTimeRangeEndpoints(value, format).flatMap(
    endpoint => endpoint.segments
  );
  const selectedIndex = segments.findIndex(
    segment => segment.start === selectionStart && segment.end === selectionEnd
  );

  if (selectedIndex >= 0) {
    const adjacentIndex = selectedIndex + direction;
    const adjacentSegment =
      adjacentIndex >= 0 && adjacentIndex < segments.length
        ? segments.at(adjacentIndex)
        : undefined;
    if (adjacentSegment) {
      return toSelection(adjacentSegment);
    }

    const cursorPosition = direction === -1 ? 0 : value.length;
    return { start: cursorPosition, end: cursorPosition };
  }

  if (selectionStart !== selectionEnd) {
    return null;
  }

  const segment =
    direction === 1
      ? segments.find(candidate => candidate.end > selectionStart)
      : segments.findLast(candidate => candidate.start < selectionStart);

  return toSelection(segment);
}

export function editDateTimeRangeInputSegment({
  value,
  format,
  selectionStart,
  selectionEnd,
  direction,
}: {
  value: string;
  format: DateTimeInputFormat;
  selectionStart: number;
  selectionEnd: number;
  direction: -1 | 1;
}): DateTimeRangeInputEdit | null {
  const endpoints = getDateTimeRangeEndpoints(value, format);
  function isSelected({ start, end }: DateTimeRangeSegment) {
    return start === selectionStart && end === selectionEnd;
  }
  const index = endpoints.findIndex(({ segments }) =>
    segments.some(isSelected)
  );
  const endpoint = endpoints[index];
  const segment = endpoint?.segments.find(isSelected);
  if (!endpoint || !segment) {
    return null;
  }

  const editedEndpoint = editEndpoint(endpoint, segment.kind, direction);
  const nextEndpointValue = formatEndpoint(editedEndpoint, format);
  const nextValue = `${value.slice(0, endpoint.start)}${nextEndpointValue}${value.slice(endpoint.end)}`;
  const nextSegment = getDateTimeRangeEndpoints(nextValue, format)[
    index
  ]?.segments.find(candidate => candidate.kind === segment.kind);

  if (!nextSegment) {
    return null;
  }

  return {
    value: nextValue,
    start: nextSegment.start,
    end: nextSegment.end,
  };
}

/** The editable text for resolved bounds. Whole days are inclusive: midnight on June 1
 * to midnight on June 3 reads as June 1 – June 2. */
export function formatDateTimeRangeInput(
  { from, to }: { from: Date; to: Date },
  format: DateTimeInputFormat
): string {
  const precision = coversWholeDays(from, to) ? 'day' : 'minute';
  const last = precision === 'day' ? new Date(to.getTime() - 1) : to;
  const year = format.now.getUTCFullYear();
  const shape: EndpointShape = {
    precision,
    // Dates without a year read as past ones, so future dates keep theirs.
    hasYear:
      from > format.now ||
      from.getUTCFullYear() !== year ||
      last.getUTCFullYear() !== year,
  };
  const [start, end] = [from, last].map(date =>
    inputFormatter(format.locale, shape).format(date)
  );
  return precision === 'day' && start === end
    ? `${start}`
    : `${start} – ${end}`;
}

/** Read text in the shape formatDateTimeRangeInput() writes, in any locale. */
export function readDateTimeRangeInput(
  value: string,
  format: DateTimeInputFormat
): { from: Date; to: Date } | null {
  const [first, last = first, ...rest] = getDateTimeRangeEndpoints(
    value,
    format
  );
  if (!first || !last || rest.length || !isWholeInput(value, [first, last]))
    return null;
  if (first === last && first.precision === 'minute') return null;
  const from = endpointDate(first);
  const to = endpointDate(last);
  // The end comes after the start, even when that is still ahead.
  if (!last.hasYear && to < from) to.setUTCFullYear(to.getUTCFullYear() + 1);
  if (last.precision === 'day') to.setUTCDate(to.getUTCDate() + 1);
  return { from, to };
}

/** Whether the endpoints and the dash between them are the whole text. */
function isWholeInput(
  value: string,
  [first, last]: readonly [DateTimeRangeEndpoint, DateTimeRangeEndpoint]
) {
  return (
    !value.slice(0, first.start).trim() &&
    !value.slice(last.end).trim() &&
    (first === last || /^\s*[-–—]\s*$/.test(value.slice(first.end, last.start)))
  );
}

/** Convert only complete, formatter-produced endpoints; natural-language input stays untouched. */
export function normalizeDateTimeRangeInput(
  value: string,
  format: DateTimeInputFormat
): string {
  const endpoints = matchEndpoints(value, format, {
    precision: 'minute',
    hasYear: true,
  });
  for (const endpoint of endpoints.toReversed()) {
    value = `${value.slice(0, endpoint.start)}${endpointDate(endpoint).toISOString()}${value.slice(endpoint.end)}`;
  }
  return value;
}

/** The dates in the text and the parts of each that arrows and presses select. */
export function getDateTimeRangeEndpoints(
  value: string,
  format: DateTimeInputFormat
): DateTimeRangeEndpoint[] {
  for (const hasYear of [true, false])
    for (const precision of ['minute', 'day'] as const) {
      const endpoints = matchEndpoints(value, format, { precision, hasYear });
      const [first, last = first, ...rest] = endpoints;
      // A shorter date inside other text may be followed by its year or time.
      if (
        first &&
        last &&
        ((hasYear && precision === 'minute') ||
          (!rest.length && isWholeInput(value, [first, last])))
      )
        return endpoints;
    }
  return [];
}

function matchEndpoints(
  value: string,
  format: DateTimeInputFormat,
  { precision, hasYear }: EndpointShape
): DateTimeRangeEndpoint[] {
  const { locale, now } = format;
  const formatter = inputFormatter(locale, { precision, hasYear });
  const sample = formatter.formatToParts(
    new Date(Date.UTC(2026, 10, 22, 16, 45))
  );
  const months = Array.from({ length: 12 }, (_, month) => {
    const part = formatter
      .formatToParts(new Date(Date.UTC(2026, month, 22)))
      .find(({ type }) => type === 'month');
    invariant(part, 'Input dates name the month.');
    return part.value;
  });
  const number = numberFormat(gregorian(locale), { useGrouping: false });
  const digits = Array.from({ length: 10 }, (_, digit) => number.format(digit));
  function parseNumber(text: string) {
    return Number(
      Array.from(text, char => {
        const digit = digits.indexOf(char);
        return digit < 0 ? char : String(digit);
      }).join('')
    );
  }
  const fields: DateTimeRangeSegmentKind[] = [];
  const pattern = sample
    .map(({ type, value }) => {
      switch (type) {
        case 'month':
          fields.push(type);
          // Longest first, so "thg 10" does not read as "thg 1".
          return `(${months
            .toSorted((left, right) => right.length - left.length)
            .map(RegExp.escape)
            .join('|')})`;
        case 'year':
          fields.push(type);
          return '(\\p{Decimal_Number}{4}|\\p{Decimal_Number}{2})';
        case 'day':
        case 'hour':
        case 'minute':
          fields.push(type);
          return '(\\p{Decimal_Number}{1,2})';
        default:
          return RegExp.escape(value);
      }
    })
    .join('');
  return [...value.matchAll(new RegExp(pattern, 'dgu'))].flatMap(match => {
    const endpoint: DateTimeRangeEndpoint = {
      precision,
      hasYear,
      start: match.index,
      end: match.index + match[0].length,
      month: 0,
      day: 0,
      year: 0,
      hour: 0,
      minute: 0,
      segments: [],
    };
    let text = match[0];
    for (const [index, kind] of fields.entries()) {
      const part = match[index + 1];
      const indices = match.indices?.[index + 1];
      // Every field group is required, so a match without one is not an endpoint.
      if (part === undefined || !indices) return [];
      const [start, end] = indices;
      endpoint.segments.push({ kind, start, end });
      endpoint[kind] =
        kind === 'month' ? months.indexOf(part) : parseNumber(part);
      if (kind === 'year' && part.length === 2) {
        endpoint.year += 2000;
        text = `${text.slice(0, start - match.index)}${number.format(endpoint.year)}${text.slice(end - match.index)}`;
      }
    }
    if (!hasYear) endpoint.year = latestYear(endpoint, now);
    // Reject overflow and partial matches before interpreting localized text as dates.
    return formatEndpoint(endpoint, format) === text ? [endpoint] : [];
  });
}

/** The year of the last time a date came around, which is what leaving it out means. */
function latestYear(endpoint: DateTimeRangeEndpoint, now: Date) {
  const current = now.getUTCFullYear();
  // Leap days can be eight years apart.
  for (let year = current; year >= current - 8; year--)
    if (
      endpoint.day <= getEndpointDaysInMonth(year, endpoint.month) &&
      endpointDate({ ...endpoint, year }) <= now
    )
      return year;
  return current;
}

function editEndpoint(
  endpoint: DateTimeRangeEndpoint,
  kind: DateTimeRangeSegmentKind,
  direction: -1 | 1
): DateTimeRangeEndpoint {
  const edited = { ...endpoint };

  switch (kind) {
    case 'month':
      edited.month = wrap(endpoint.month + direction, 0, 11);
      edited.day = Math.min(
        endpoint.day,
        getEndpointDaysInMonth(edited.year, edited.month)
      );
      break;
    case 'day':
      edited.day = wrap(
        endpoint.day + direction,
        1,
        getEndpointDaysInMonth(endpoint.year, endpoint.month)
      );
      break;
    case 'year':
      edited.year = wrap(endpoint.year + direction, 1, 9_999);
      edited.day = Math.min(
        endpoint.day,
        getEndpointDaysInMonth(edited.year, endpoint.month)
      );
      break;
    case 'hour':
      edited.hour = wrap(endpoint.hour + direction, 0, 23);
      break;
    case 'minute':
      edited.minute = wrap(endpoint.minute + direction, 0, 59);
      break;
  }

  return edited;
}

function endpointDate(endpoint: DateTimeRangeEndpoint): Date {
  const date = new Date(0);
  date.setUTCFullYear(endpoint.year, endpoint.month, endpoint.day);
  date.setUTCHours(endpoint.hour, endpoint.minute, 0, 0);
  return date;
}

function formatEndpoint(
  endpoint: DateTimeRangeEndpoint,
  { locale }: DateTimeInputFormat
): string {
  return inputFormatter(locale, endpoint).format(endpointDate(endpoint));
}

function getEndpointDaysInMonth(year: number, month: number): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month + 1, 0);
  return date.getUTCDate();
}

function wrap(value: number, minimum: number, maximum: number): number {
  const size = maximum - minimum + 1;
  return ((value - minimum + size) % size) + minimum;
}

function toSelection(
  segment: DateTimeRangeSegment | undefined
): DateTimeRangeInputSelection | null {
  return segment ? { start: segment.start, end: segment.end } : null;
}

/** Editable fields use Gregorian years with localized ordering, month names, and digits. */
function inputFormatter(
  locale: string,
  { precision, hasYear }: EndpointShape
): Intl.DateTimeFormat {
  const hasTime = precision === 'minute';
  return dateTimeFormat(gregorian(locale), {
    timeZone: 'UTC',
    ...(hasTime && { hourCycle: 'h23' }),
    ...(hasYear
      ? { dateStyle: 'medium', ...(hasTime && { timeStyle: 'short' }) }
      : {
          month: 'short',
          day: 'numeric',
          ...(hasTime && { hour: '2-digit', minute: '2-digit' }),
        }),
  });
}

function gregorian(locale: string) {
  return new Intl.Locale(locale, { calendar: 'gregory' }).toString();
}
