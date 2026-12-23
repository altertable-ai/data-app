import { parseDateTime } from '@altertable/data-app/format';

import { parseChartTime } from './chart-time.ts';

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
  { categorical = false, timeZone }: { categorical?: boolean; timeZone: string }
): ChartKeys {
  const scale = categorical ? 'category' : scaleOf(xs, timeZone);
  return {
    scale,
    keys: xs.map(value => keyOn(scale, value, { categorical, timeZone })),
  };
}

/** The scale every usable x value fits. A blank one is skipped and never decides it. */
function scaleOf(
  xs: readonly ChartXValue[],
  timeZone: string
): ChartKeys['scale'] {
  const values = xs.filter(value => !isBlank(value));
  if (values.length === 0) return 'category';
  if (values.every(value => typeof value === 'number')) return 'linear';
  return values.every(value => toTime(value, timeZone) !== null)
    ? 'time'
    : 'category';
}

/** The value's place on `scale`, or null when the scale cannot place it. */
function keyOn(
  scale: ChartKeys['scale'],
  value: ChartXValue,
  { categorical, timeZone }: { categorical: boolean; timeZone: string }
) {
  if (isBlank(value)) return null;
  if (scale === 'time') return toTime(value, timeZone);
  if (categorical)
    return value instanceof Date ? value.toISOString() : String(value);
  return typeof value === (scale === 'linear' ? 'number' : 'string')
    ? (value as number | string)
    : null;
}

function isBlank(value: ChartXValue | null | undefined) {
  if (value == null || value === '') return true;
  if (value instanceof Date) return Number.isNaN(value.getTime());
  return typeof value === 'number' && !Number.isFinite(value);
}

function toTime(value: ChartXValue, timeZone: string): number | null {
  if (typeof value === 'number') return null;
  if (value instanceof Date) return parseDateTime(value)?.getTime() ?? null;
  return parseChartTime(value, timeZone);
}
