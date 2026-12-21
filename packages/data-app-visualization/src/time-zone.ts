import { fromAbsolute } from '@internationalized/date';

/** What a zone's clock shows at an instant, as the UTC time with the same
 * digits, so calendar math in UTC follows the zone's own hours and days. */
export function toZoneClock(time: number, timeZone: string): number {
  return timeZone === 'UTC' ? time : time + fromAbsolute(time, timeZone).offset;
}

/** The instant a zone's clock shows this. A time that the clock skips, as
 * daylight saving starts, gives one that reads differently. */
export function fromZoneClock(clock: number, timeZone: string): number {
  if (timeZone === 'UTC') return clock;
  const near = clock - fromAbsolute(clock, timeZone).offset;
  return clock - fromAbsolute(near, timeZone).offset;
}
