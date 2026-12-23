import {
  parseDateTimeBound,
  parseDateTimeRange,
  type DateTimeRange,
  type DateTimeRangePolicy,
  type DateTimeRangePreset,
  type DateTimeRangePresetEntry,
} from '@altertable/data-app/contract';
import {
  parseDateTimeRangeInput,
  type DateFormatOptions,
} from '@altertable/data-app/format';
import { fixedUnitMilliseconds } from '@altertable/data-app/internal';

import {
  normalizeDateTimeRangeInput,
  readDateTimeRangeInput,
  type DateTimeInputFormat,
} from './date-time-range-input.ts';
import {
  dateTimeRangeBadge,
  dateTimeRangeKey,
  describeDateTimeRange,
} from './date-time-range-label.ts';

/** A range readers can choose from the menu. */
export type RangeOption = {
  label: string;
  /** The author's badge; otherwise it derives from the range. */
  shortcut?: string;
  range: DateTimeRange;
  live?: boolean;
};

export type RangeOptionGroup = { label?: string; options: RangeOption[] };

/** The limits every selection must meet, whether picked, typed, or stepped to. */
export type RangeLimits = {
  maxRangeDays?: number;
  policy?: DateTimeRangePolicy;
};

/** Why a range cannot be selected, or undefined when it can. */
export function rangeError(
  range: DateTimeRange,
  { maxRangeDays, policy }: RangeLimits
) {
  try {
    parseDateTimeRange(range, { maxRangeDays });
    policy?.resolve(range);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : 'Invalid date range.';
  }
}

const defaultPresets = [
  ['5m', '15m', '1h', '4h', '24h', '7d', '30d', '90d'],
  ['today', 'yesterday', 'month to date'],
];

/** Read an author's presets into groups; adjacent ungrouped presets share one. */
export function readPresets(
  entries: readonly DateTimeRangePresetEntry[] | undefined,
  options?: DateFormatOptions
) {
  const unreadable: string[] = [];
  function read(preset: DateTimeRangePreset | string) {
    const option = parseOption(preset, options);
    if (option) return [option];
    unreadable.push(typeof preset === 'string' ? preset : preset.label);
    return [];
  }
  if (!entries)
    return {
      groups: defaultPresets.map((group): RangeOptionGroup => ({
        options: group.flatMap(read),
      })),
      unreadable,
    };
  const groups: RangeOptionGroup[] = [];
  let ungrouped: RangeOption[] | undefined;
  for (const entry of entries) {
    if (typeof entry !== 'string' && 'presets' in entry) {
      groups.push({ label: entry.label, options: entry.presets.flatMap(read) });
      ungrouped = undefined;
      continue;
    }
    if (!ungrouped) {
      ungrouped = [];
      groups.push({ options: ungrouped });
    }
    ungrouped.push(...read(entry));
  }
  return { groups, unreadable };
}

function parseOption(
  preset: DateTimeRangePreset | string,
  options?: DateFormatOptions
): RangeOption | undefined {
  const { range: source, ...labels } =
    typeof preset === 'string' ? { range: preset } : preset;
  const range = readPresetRange(source);
  return (
    range && { label: describeDateTimeRange(range, options), ...labels, range }
  );
}

function readPresetRange(source: DateTimeRange | string) {
  if (typeof source === 'string') {
    const parsed = parseDateTimeRangeInput(source);
    return parsed.ok ? parsed.range : undefined;
  }
  try {
    return parseDateTimeRange(source);
  } catch {
    // Dates built from data can be invalid or reversed.
    return undefined;
  }
}

export type InterpretedRange =
  | { status: 'valid'; range: DateTimeRange }
  /** The text names a range outside the limits. */
  | { status: 'rejected'; error: string }
  | { status: 'unreadable' };

/** What typed text selects. A period still in progress, such as "2026", ends at the last
 * day with data instead of being rejected. */
export function interpretRange(
  text: string,
  { limits, ...format }: DateTimeInputFormat & { limits: RangeLimits }
): InterpretedRange {
  const range = readRange(text, format);
  if (!range) return { status: 'unreadable' };
  const error = rangeError(range, limits);
  if (!error) return { status: 'valid', range };
  const clamped = endWithinCoverage(range, limits.policy);
  return clamped && !rangeError(clamped, limits)
    ? { status: 'valid', range: clamped }
    : { status: 'rejected', error };
}

function readRange(
  text: string,
  format: DateTimeInputFormat
): DateTimeRange | null {
  const formatted = readDateTimeRangeInput(text, format);
  if (formatted) return formatted;
  const normalized = normalizeDateTimeRangeInput(text, format);
  const result = parseDateTimeRangeInput(normalized, { now: format.now });
  if (result.ok) return result.range;
  // Explicit bound expressions retain anchors on either side of the range.
  const [from, to, ...extra] = normalized.split(/\s+(?:to|–)\s+/i);
  if (from === undefined || to === undefined || extra.length) return null;
  try {
    return { from: parseDateTimeBound(from), to: parseDateTimeBound(to) };
  } catch {
    return null;
  }
}

function endWithinCoverage(
  { from, to }: DateTimeRange,
  policy: DateTimeRangePolicy | undefined
) {
  if (!policy || !(from instanceof Date) || !(to instanceof Date)) return null;
  const end = new Date(
    Date.parse(policy.bounds().maxDate) + fixedUnitMilliseconds.DAY
  );
  return from < end && end < to ? { from, to: end } : null;
}

const phrases = [
  'today',
  'yesterday',
  'WTD',
  'MTD',
  'YTD',
  'previous week',
  'previous month',
  'previous year',
];
const countedUnits = ['minutes', 'hours', 'days', 'weeks', 'months'];
const MAX_COMPLETIONS = 8;

/** Ranges the text could be the start of: presets, named periods, and "3" as 3 days. */
export function completeRange(
  text: string,
  presets: readonly RangeOption[]
): RangeOption[] {
  const query = text
    .trim()
    .toLowerCase()
    .replace(/^last\b/, 'past');
  if (!query) return [...presets];
  const words = query.split(/\s+/);
  const matches = new Map<string, RangeOption>();
  const [, count, unit = ''] =
    /^(?:past )?(\d{1,3}) ?([a-z]*)$/.exec(query) ?? [];
  const counted = count
    ? countedUnits
        .filter(name => name.startsWith(unit))
        .map(name => `${count} ${name}`)
    : [];
  for (const option of [
    ...presets,
    ...[...counted, ...phrases].flatMap(phrase => parseOption(phrase) ?? []),
  ]) {
    const labelWords = option.label.toLowerCase().split(/\s+/);
    const key = `${option.live} ${dateTimeRangeKey(option.range)}`;
    if (
      !matches.has(key) &&
      ((option.shortcut ?? dateTimeRangeBadge(option.range))
        ?.toLowerCase()
        .startsWith(query) ||
        words.every(word => labelWords.some(label => label.startsWith(word))))
    )
      matches.set(key, option);
  }
  return [...matches.values()].slice(0, MAX_COMPLETIONS);
}
