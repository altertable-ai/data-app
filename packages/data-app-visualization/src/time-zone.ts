import { dateTimeFormat } from '@altertable/data-app/format';
import { fromAbsolute } from '@internationalized/date';

import { useAuthoringWarning } from './data-warnings.ts';

/** The zone a chart asked for, or UTC with a warning when no zone has its name. */
export function useTimeZone(name: string, timeZone = 'UTC'): string {
  const known = isTimeZone(timeZone);
  useAuthoringWarning(
    name,
    known
      ? undefined
      : `timeZone "${timeZone}" is not an IANA time zone, such as "Europe/Paris"; using UTC.`
  );
  return known ? timeZone : 'UTC';
}

function isTimeZone(timeZone: string): boolean {
  try {
    dateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

const day = 86_400_000;

/** What a zone's clock shows at an instant, as the UTC time with the same
 * digits, so calendar math in UTC follows the zone's own hours and days. */
export function toZoneClock(time: number, timeZone: string): number {
  return timeZone === 'UTC' ? time : time + offsetAt(time, timeZone);
}

/** The clock of an instant, where a day whose midnight the clock skips still
 * starts at midnight, so its first instant reads as the day itself. */
export function toZoneDayClock(time: number, timeZone: string): number {
  const clock = toZoneClock(time, timeZone);
  const start = Math.floor(clock / day) * day;
  // Clocks skip an hour at most, so only that one can start a day.
  if (clock === start || clock - start > 3_600_000) return clock;
  return toZoneClock(time - 1, timeZone) < start ? start : clock;
}

/** The instant a zone's clock shows this: the earlier one when the clock repeats
 * the hour, and the one as long after the change when it skips it. */
export function fromZoneClock(clock: number, timeZone: string): number {
  if (timeZone === 'UTC') return clock;
  // The offsets on either side of any change near this clock.
  const before = clock - offsetAt(clock - day, timeZone);
  const after = clock - offsetAt(clock + day, timeZone);
  return toZoneClock(before, timeZone) !== clock &&
    toZoneClock(after, timeZone) === clock
    ? after
    : before;
}

function offsetAt(time: number, timeZone: string): number {
  return fromAbsolute(time, timeZone).offset;
}
