import {
  resolveDateTimeRange,
  type DateTimeRange,
} from '@altertable/data-app/contract';
import { fixedUnitMilliseconds } from '@altertable/data-app/internal';

import {
  calendarPeriod,
  wholeMonths,
  type PeriodLength,
} from './date-time-range-label.ts';

const { DAY, MINUTE } = fixedUnitMilliseconds;

type StepOptions = {
  value: DateTimeRange;
  resolved: { from: Date; to: Date };
  direction: -1 | 1;
  /** Wall-clock time in the reporting zone, encoded in UTC like the range. */
  now: Date;
};

/** The adjacent range of the same length, or null when it has not started. Calendar
 * periods stay aligned: the period before "Month to date" is the whole previous month,
 * and stepping forward again returns to "Month to date". */
export function stepDateTimeRange({
  value,
  resolved,
  direction,
  now,
}: StepOptions): DateTimeRange | null {
  const months = wholeMonths(resolved.from, resolved.to);
  const length =
    calendarPeriod(value)?.length ??
    (months
      ? { months }
      : { days: (resolved.to.getTime() - resolved.from.getTime()) / DAY });
  const from = shift(resolved.from, length, direction);
  const to = shift(from, length, 1);
  if (from >= now) return null;
  if (to <= now) return { from: toMinute(from), to: toMinute(to) };
  const current = periodsToDate.find(period => {
    const start = resolveDateTimeRange(period, now).from;
    const periodLength = calendarPeriod(period)?.length;
    return (
      start?.getTime() === from.getTime() &&
      periodLength &&
      shift(start, periodLength, 1).getTime() === to.getTime()
    );
  });
  const endOfToday = new Date((Math.floor(now.getTime() / DAY) + 1) * DAY);
  return current ?? { from, to: to < endOfToday ? to : endOfToday };
}

function shift(date: Date, length: PeriodLength, direction: -1 | 1) {
  const shifted = new Date(date);
  if ('months' in length)
    shifted.setUTCMonth(date.getUTCMonth() + direction * length.months);
  else shifted.setTime(date.getTime() + direction * length.days * DAY);
  return shifted;
}

/** Rolling ranges start at the current millisecond; whole minutes read and edit better. */
function toMinute(date: Date) {
  return new Date(Math.floor(date.getTime() / MINUTE) * MINUTE);
}

const periodsToDate: DateTimeRange[] = [
  { from: { anchor: 'RELATIVE_ANCHOR_START_OF_TODAY', offset: [] } },
  { from: { anchor: 'RELATIVE_ANCHOR_START_OF_WEEK', offset: [] } },
  { from: { anchor: 'RELATIVE_ANCHOR_START_OF_MONTH', offset: [] } },
  { from: { anchor: 'RELATIVE_ANCHOR_START_OF_YEAR', offset: [] } },
];
