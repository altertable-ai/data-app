import { dateIn, numberIn, type Field, type Row } from './vega-lite-data.ts';
import {
  timeUnitOf,
  truncate,
  unitEnd,
  unitForRange,
  type TimeUnit,
} from './vega-lite-dates.ts';
import {
  isRecord,
  type Fields,
  type Params,
  type Report,
} from './vega-lite-report.ts';
import {
  binsFor,
  clean,
  high,
  low,
  type BinOptions,
} from './vega-lite-statistics.ts';

// Groups values into time units and bins, for channels and transforms alike.

export type UnitChoice =
  | { unit: TimeUnit; binned: boolean }
  | { maxbins: number };

export function readTimeUnit(
  value: unknown,
  path: string,
  report: Report
): UnitChoice | undefined {
  const options = isRecord(value) ? value : { unit: value };
  if (isRecord(value))
    report.checkKeys(value, path, ['unit', 'utc', 'step', 'maxbins', 'binned']);
  const { step = 1, maxbins } = options as Fields;
  const name = typeof options.unit === 'string' ? options.unit : undefined;
  if (typeof step !== 'number' || !(step >= 1))
    return report.decline(`${path}.step`, 'expected a positive number.');
  if (name === undefined && typeof maxbins === 'number' && maxbins >= 1)
    return { maxbins };
  const binned = name?.startsWith('binned') ?? false;
  const unit = timeUnitOf(name?.replace(/^binned/, ''), Math.round(step));
  if (unit)
    return { unit, binned: binned || (options as Fields).binned === true };
  return report.decline(
    path,
    options.unit === undefined
      ? 'expected a time unit, such as "yearmonth".'
      : `${JSON.stringify(options.unit)} is not a Vega-Lite time unit, such as "yearmonth".`
  );
}

/** Give each row the start and end of its unit. */
export function unitReader(
  choice: UnitChoice,
  field: Field,
  rows: readonly Row[]
): (row: Row) => [Date | null, Date | null] {
  const unit = unitIn(choice, field, rows);
  const binned = 'binned' in choice && choice.binned;
  return row => {
    const date = dateIn(field, row);
    if (!date) return [null, null];
    const start = binned ? date : truncate(date, unit);
    return [start, unitEnd(start, unit)];
  };
}

export function unitIn(
  choice: UnitChoice,
  field: Field,
  rows: readonly Row[]
): TimeUnit {
  if ('unit' in choice) return choice.unit;
  const times = rows.flatMap(row => dateIn(field, row)?.getTime() ?? []);
  return unitForRange(low(times), high(times), choice.maxbins);
}

export type BinChoice = BinOptions & {
  binned?: boolean;
  /** An extent another transform finds. */
  extentParam?: string;
};

export function readBinOptions(
  value: unknown,
  path: string,
  report: Report,
  maxbins = 10
): BinChoice | undefined {
  if (value === true) return { maxbins };
  if (value === 'binned') return { binned: true };
  if (!isRecord(value))
    return report.decline(path, 'expected true, "binned" or bin options.');
  report.checkKeys(value, path, [
    'maxbins',
    'step',
    'steps',
    'minstep',
    'base',
    'divide',
    'nice',
    'anchor',
    'extent',
    'binned',
  ]);
  const options: BinChoice = { maxbins };
  if (value.binned === true) options.binned = true;
  if (typeof value.nice === 'boolean') options.nice = value.nice;
  for (const key of ['maxbins', 'step', 'minstep', 'base', 'anchor'] as const) {
    const number = value[key];
    if (number === undefined) continue;
    const least = {
      maxbins: 2,
      step: 0,
      minstep: 0,
      base: 2,
      anchor: -Infinity,
    }[key];
    if (
      typeof number !== 'number' ||
      !Number.isFinite(number) ||
      number < least ||
      (key === 'step' && number === 0) ||
      (key === 'maxbins' && number > 1000)
    )
      report.decline(
        `${path}.${key}`,
        key === 'maxbins'
          ? 'expected a number from 2 to 1000.'
          : 'expected a positive number.'
      );
    else options[key] = number;
  }
  for (const key of ['steps', 'divide'] as const) {
    const numbers = value[key];
    if (numbers === undefined) continue;
    if (
      Array.isArray(numbers) &&
      numbers.every(number => typeof number === 'number' && number > 0)
    )
      options[key] = numbers;
    else report.decline(`${path}.${key}`, 'expected positive numbers.');
  }
  const { extent } = value;
  if (isRecord(extent) && typeof extent.param === 'string')
    options.extentParam = extent.param;
  else if (
    Array.isArray(extent) &&
    typeof extent[0] === 'number' &&
    typeof extent[1] === 'number'
  )
    options.extent = [extent[0], extent[1]];
  else if (extent !== undefined)
    report.decline(`${path}.extent`, 'expected two numbers.');
  return options;
}

const mostBins = 1000;

/** The bins that cover a column, and the one each value falls in. */
export function binsIn(
  options: BinChoice,
  field: Field,
  rows: readonly Row[],
  params: Params
) {
  const named = options.extentParam && params.get(options.extentParam);
  const { start, stop, step } = binsFor(
    options.extent ??
      (Array.isArray(named)
        ? [Number(named[0]), Number(named[1])]
        : extentOf(rows, field)),
    options
  );
  const count = Math.round((stop - start) / step);
  if (count > mostBins)
    throw new Error(
      `${field.path.replace(/\.field$/, '')}.bin.step: ${step} makes ${count} bins. Use a larger step.`
    );
  return {
    count,
    edges: (index: number): [number, number] => [
      clean(start + index * step),
      clean(start + (index + 1) * step),
    ],
    // The last bin holds the highest value.
    indexOf: (value: number) =>
      Math.max(
        0,
        Math.min(count - 1, Math.floor((value - start) / step + 1e-14))
      ),
  };
}

/** Give each row the edges of its bin. */
export function binReader(
  options: BinChoice,
  field: Field,
  rows: readonly Row[],
  params: Params
): (row: Row) => [number | null, number | null] {
  const { edges, indexOf } = binsIn(options, field, rows, params);
  return row => {
    const value = numberIn(field, row);
    return value === null ? [null, null] : edges(indexOf(value));
  };
}

export function numbersOf(rows: readonly Row[], field: Field) {
  return rows.map(row => numberIn(field, row)).filter(value => value !== null);
}

export function extentOf(rows: readonly Row[], field: Field): [number, number] {
  const values = numbersOf(rows, field);
  return [low(values), high(values)];
}
