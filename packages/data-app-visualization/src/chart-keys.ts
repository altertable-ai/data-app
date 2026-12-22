import { parseDateTime } from '@altertable/data-app/format';

/** What every chart row maps to on the horizontal axis: a time, a number such as
 * a period offset, or a category name. ISO date strings read as times. */
export type ChartXValue = Date | number | string;

export type ChartKeys = {
  scale: 'time' | 'linear' | 'category';
  /** Each row's place on the axis: epoch milliseconds on time charts, numbers on
   * linear charts, category names otherwise. Null where the value is unusable. */
  keys: readonly (number | string | null)[];
};

/** Reads x values as one scale. Rows with equal keys share a place on the axis,
 * so specs and charts agree on which rows repeat. */
export function chartKeys(
  xs: readonly ChartXValue[],
  categorical = false
): ChartKeys {
  if (!categorical && xs.length > 0) {
    if (xs.every(value => typeof value === 'number'))
      return {
        scale: 'linear',
        keys: xs.map(value => (Number.isFinite(value) ? value : null)),
      };
    const times = xs.map(toTime);
    if (times.every(time => time !== null))
      return { scale: 'time', keys: times };
  }
  return {
    scale: 'category',
    keys: xs.map(value =>
      typeof value === 'string'
        ? value || null
        : categorical
          ? categoryOf(value)
          : null
    ),
  };
}

const calendarDate = /^\d{4}-\d{2}-\d{2}$/;

function toTime(value: ChartXValue): number | null {
  if (typeof value === 'number') return null;
  if (value instanceof Date) return parseDateTime(value)?.getTime() ?? null;
  if (calendarDate.test(value))
    return parseDateTime(`${value}T00:00:00Z`)?.getTime() ?? null;
  return /^\d{4}-\d{2}-\d{2}T/.test(value)
    ? (parseDateTime(value)?.getTime() ?? null)
    : null;
}

function categoryOf(value: Date | number) {
  return value instanceof Date
    ? (parseDateTime(value)?.toISOString() ?? null)
    : String(value);
}
