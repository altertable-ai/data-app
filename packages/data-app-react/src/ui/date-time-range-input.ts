import { formatDate, formatDateTime } from '@altertable/data-app/format';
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

/** Whole-day ranges read as days; others show the time of each bound. */
type EndpointPrecision = 'day' | 'minute';

type DateTimeRangeEndpoint = {
  precision: EndpointPrecision;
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
  locale,
  selectionStart,
  selectionEnd,
  direction,
}: {
  value: string;
  locale: string;
  selectionStart: number;
  selectionEnd: number;
  direction: -1 | 1;
}): DateTimeRangeInputSelection | null {
  const segments = getDateTimeRangeEndpoints(value, locale).flatMap(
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
  locale,
  selectionStart,
  selectionEnd,
  direction,
}: {
  value: string;
  locale: string;
  selectionStart: number;
  selectionEnd: number;
  direction: -1 | 1;
}): DateTimeRangeInputEdit | null {
  const endpoints = getDateTimeRangeEndpoints(value, locale);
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
  const nextEndpointValue = formatEndpoint(editedEndpoint, locale);
  const nextValue = `${value.slice(0, endpoint.start)}${nextEndpointValue}${value.slice(endpoint.end)}`;
  const nextSegment = getDateTimeRangeEndpoints(nextValue, locale)[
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
  locale: string
): string {
  if (!coversWholeDays(from, to))
    return `${formatInputDate(from, locale, 'minute')} – ${formatInputDate(to, locale, 'minute')}`;
  const first = formatInputDate(from, locale, 'day');
  const last = formatInputDate(new Date(to.getTime() - 1), locale, 'day');
  return first === last ? first : `${first} – ${last}`;
}

/** Read text in the shape formatDateTimeRangeInput() writes, in any locale. */
export function readDateTimeRangeInput(
  value: string,
  locale: string
): { from: Date; to: Date } | null {
  const [first, last = first, ...rest] = getDateTimeRangeEndpoints(
    value,
    locale
  );
  if (!first || !last || rest.length || !isWholeInput(value, [first, last]))
    return null;
  if (first === last && first.precision === 'minute') return null;
  const to = endpointDate(last);
  if (last.precision === 'day') to.setUTCDate(to.getUTCDate() + 1);
  return { from: endpointDate(first), to };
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
  locale: string
): string {
  const endpoints = matchEndpoints(value, locale, 'minute');
  for (const endpoint of endpoints.toReversed()) {
    value = `${value.slice(0, endpoint.start)}${endpointDate(endpoint).toISOString()}${value.slice(endpoint.end)}`;
  }
  return value;
}

function getDateTimeRangeEndpoints(
  value: string,
  locale: string
): DateTimeRangeEndpoint[] {
  const endpoints = matchEndpoints(value, locale, 'minute');
  if (endpoints.length) return endpoints;
  // A date inside other text may be followed by a time, so days must be the whole text.
  const days = matchEndpoints(value, locale, 'day');
  const [first, last = first, ...rest] = days;
  return first && last && !rest.length && isWholeInput(value, [first, last])
    ? days
    : [];
}

function matchEndpoints(
  value: string,
  locale: string,
  precision: EndpointPrecision
): DateTimeRangeEndpoint[] {
  locale = new Intl.Locale(locale, { calendar: 'gregory' }).toString();
  const formatter = dateTimeFormat(locale, {
    dateStyle: 'medium',
    timeZone: 'UTC',
    ...(precision === 'minute' && { timeStyle: 'short', hourCycle: 'h23' }),
  });
  const sample = formatter.formatToParts(
    new Date(Date.UTC(2026, 10, 22, 16, 45))
  );
  const months = Array.from({ length: 12 }, (_, month) => {
    const part = formatter
      .formatToParts(new Date(Date.UTC(2026, month, 22)))
      .find(({ type }) => type === 'month');
    invariant(part, 'Medium date styles name the month.');
    return part.value;
  });
  const number = numberFormat(locale, { useGrouping: false });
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
    .map(part => {
      if (part.type === 'literal') return RegExp.escape(part.value);
      if (!['month', 'day', 'year', 'hour', 'minute'].includes(part.type))
        return RegExp.escape(part.value);
      fields.push(part.type as DateTimeRangeSegmentKind);
      return part.type === 'month'
        ? `(${months.map(month => RegExp.escape(month)).join('|')})`
        : part.type === 'year'
          ? '(\\p{Decimal_Number}{1,4})'
          : '(\\p{Decimal_Number}{1,2})';
    })
    .join('');
  return [...value.matchAll(new RegExp(pattern, 'dgu'))].flatMap(match => {
    const values: Partial<Record<DateTimeRangeSegmentKind, string>> = {};
    const segments: DateTimeRangeSegment[] = [];
    for (const [index, field] of fields.entries()) {
      const text = match[index + 1];
      const indices = match.indices?.[index + 1];
      // Every field group is required, so a match without one is not an endpoint.
      if (text === undefined || !indices) return [];
      values[field] = text;
      const [start, end] = indices;
      segments.push({ kind: field, start, end });
    }
    const {
      month,
      day,
      year,
      hour = precision === 'day' ? '0' : undefined,
      minute = precision === 'day' ? '0' : undefined,
    } = values;
    // A locale whose sample omits a field cannot describe a full endpoint.
    if (
      month === undefined ||
      day === undefined ||
      year === undefined ||
      hour === undefined ||
      minute === undefined
    )
      return [];
    const endpoint: DateTimeRangeEndpoint = {
      precision,
      start: match.index,
      end: match.index + match[0].length,
      month: months.indexOf(month),
      day: parseNumber(day),
      year: parseNumber(year),
      hour: parseNumber(hour),
      minute: parseNumber(minute),
      segments,
    };
    // Reject overflow and partial matches before interpreting localized text as dates.
    return formatEndpoint(endpoint, locale) === match[0] ? [endpoint] : [];
  });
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
  locale: string
): string {
  return formatInputDate(endpointDate(endpoint), locale, endpoint.precision);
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
function formatInputDate(
  date: Date,
  locale: string,
  precision: EndpointPrecision
): string {
  const options = {
    locale: new Intl.Locale(locale, { calendar: 'gregory' }).toString(),
  };
  return precision === 'day'
    ? formatDate(date.toISOString().slice(0, 10), options)
    : formatDateTime(date, { ...options, timeZone: 'UTC' });
}
