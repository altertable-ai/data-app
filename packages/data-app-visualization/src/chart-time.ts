import { parseDateTime } from '@altertable/data-app/format';

import { calendarDay } from './table-values.ts';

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
