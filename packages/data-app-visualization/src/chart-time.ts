import { parseDateTime } from '@altertable/data-app/format';

/** A calendar date as `YYYY-MM-DD`, which has no instant. */
export const calendarDay = /^\d{4}-\d{2}-\d{2}$/;

/** Epoch milliseconds of an ISO date string, or null for any other text. Without a
 * zone it reads as UTC, as lakehouse `DATE` and `TIMESTAMP` values are. */
export function parseChartTime(value: string): number | null {
  const instant = calendarDay.test(value)
    ? `${value}T00:00:00Z`
    : /T[\d:.]+$/.test(value)
      ? `${value}Z`
      : value;
  return parseDateTime(instant)?.getTime() ?? null;
}
