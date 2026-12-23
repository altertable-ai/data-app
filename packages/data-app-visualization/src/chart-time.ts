import { parseDateTime } from '@altertable/data-app/format';

import { fromZoneClock } from './time-zone.ts';

/** A calendar date as `YYYY-MM-DD`, which has no instant. */
export const calendarDay = /^\d{4}-\d{2}-\d{2}$/;

/** Epoch milliseconds of an ISO date string, or null for any other text. A calendar
 * date starts at midnight in `timeZone`. A timestamp without a zone reads as UTC,
 * as lakehouse `TIMESTAMP` values are. */
export function parseChartTime(value: string, timeZone = 'UTC'): number | null {
  if (calendarDay.test(value)) {
    const midnight = parseDateTime(`${value}T00:00:00Z`);
    return midnight && fromZoneClock(midnight.getTime(), timeZone);
  }
  const instant = /T[\d:.]+$/.test(value) ? `${value}Z` : value;
  return parseDateTime(instant)?.getTime() ?? null;
}
