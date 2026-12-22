import { readTimeUnit } from './vega-lite-bins.ts';
import {
  compareValues,
  dateIn,
  fieldOf,
  type Field,
  type Row,
} from './vega-lite-data.ts';
import { truncate } from './vega-lite-dates.ts';
import { months, weekdays } from './vega-lite-format.ts';
import {
  isRecord,
  type Fields,
  type Params,
  type Report,
} from './vega-lite-report.ts';

// Tests rows, for filters and conditions alike.

export type Predicate = (row: Row, params: Params) => boolean;

function placeIn(names: readonly string[], value: unknown) {
  const text = String(value).toLowerCase();
  return names.findIndex(name =>
    [name, name.slice(0, 3)].some(known => known.toLowerCase() === text)
  );
}

/** A Vega-Lite DateTime, such as `{ "year": 2026, "month": "jan" }`. */
export function dateTimeOf(value: unknown): Date | undefined {
  if (!isRecord(value)) return undefined;
  const known = [
    'year',
    'quarter',
    'month',
    'date',
    'day',
    'hours',
    'minutes',
    'seconds',
    'milliseconds',
    'utc',
  ];
  if (
    !Object.keys(value).length ||
    Object.keys(value).some(k => !known.includes(k))
  )
    return undefined;
  const month =
    typeof value.month === 'number'
      ? value.month - 1
      : value.month !== undefined
        ? placeIn(months, value.month)
        : value.quarter !== undefined
          ? (Number(value.quarter) - 1) * 3
          : 0;
  const day =
    value.day === undefined
      ? undefined
      : typeof value.day === 'number'
        ? value.day % 7
        : placeIn(weekdays, value.day);
  const date = new Date(
    Date.UTC(
      Number(value.year ?? 2012),
      month,
      day === undefined ? Number(value.date ?? 1) : day + 1,
      Number(value.hours ?? 0),
      Number(value.minutes ?? 0),
      Number(value.seconds ?? 0),
      Number(value.milliseconds ?? 0)
    )
  );
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Read a test of a row, and add the columns it names to `fields`. */
export function readPredicate(
  value: unknown,
  path: string,
  report: Report,
  fields: Field[] = []
): Predicate | undefined {
  if (typeof value === 'string') {
    const formula = report.formula(value, path);
    return formula && ((row, params) => Boolean(formula(row, params)));
  }
  if (!isRecord(value))
    return report.decline(path, 'expected an expression or a condition.');
  for (const key of ['and', 'or'] as const) {
    const items = value[key];
    if (!Array.isArray(items)) continue;
    report.checkKeys(value, path, [key]);
    const tests = items.flatMap(
      (item, index) =>
        readPredicate(item, `${path}.${key}[${index}]`, report, fields) ?? []
    );
    return key === 'and'
      ? (row, params) => tests.every(test => test(row, params))
      : (row, params) => tests.some(test => test(row, params));
  }
  if (value.not !== undefined) {
    report.checkKeys(value, path, ['not']);
    const test = readPredicate(value.not, `${path}.not`, report, fields);
    return test && ((row, params) => !test(row, params));
  }
  if (typeof value.param === 'string') {
    report.checkKeys(value, path, ['param', 'empty']);
    const { param } = value;
    return (_, params) => Boolean(params.get(param));
  }
  return readComparison(value, path, report, fields);
}

const comparisons = [
  'equal',
  'lt',
  'lte',
  'gt',
  'gte',
  'range',
  'oneOf',
  'valid',
] as const;

function readComparison(
  value: Fields,
  path: string,
  report: Report,
  fields: Field[]
): Predicate | undefined {
  report.checkKeys(value, path, ['field', 'timeUnit', 'bin', ...comparisons]);
  const field = fieldOf(value.field, `${path}.field`);
  if (!field) return report.decline(`${path}.field`, 'expected a column name.');
  fields.push(field);
  const kind = comparisons.find(name => value[name] !== undefined);
  if (!kind) return report.decline(path, `expected ${comparisons.join(', ')}.`);
  const choice =
    value.timeUnit === undefined
      ? undefined
      : readTimeUnit(value.timeUnit, `${path}.timeUnit`, report);
  const unit = choice && 'unit' in choice ? choice.unit : undefined;
  if (value.timeUnit !== undefined && !unit) return undefined;

  /** A bare value beside a unit, such as 2026 beside `year`, is that unit's. */
  function target(raw: unknown): unknown {
    const date = dateTimeOf(raw);
    const [part] = unit?.parts ?? [];
    if (date || !unit || !part) return date ?? raw;
    return dateTimeOf({ [part]: raw }) ?? raw;
  }
  function read(row: Row) {
    if (!field) return undefined;
    if (!unit) return field.read(row);
    const date = dateIn(field, row);
    return date && truncate(date, unit);
  }
  /** How the row's value compares: NaN when either is missing or unlike. */
  function order(row: Row, other: unknown) {
    const actual = read(row) ?? null;
    return actual === null ? NaN : compareValues(actual, target(other));
  }
  const goal = value[kind];
  switch (kind) {
    case 'valid':
      return row => {
        const actual = field.read(row) ?? null;
        return (actual !== null && !Number.isNaN(actual)) === goal;
      };
    case 'equal':
      return goal === null
        ? row => (field.read(row) ?? null) === null
        : row => order(row, goal) === 0;
    case 'lt':
      return row => order(row, goal) < 0;
    case 'lte':
      return row => order(row, goal) <= 0;
    case 'gt':
      return row => order(row, goal) > 0;
    case 'gte':
      return row => order(row, goal) >= 0;
    case 'oneOf':
      return Array.isArray(goal)
        ? row => goal.some(item => order(row, item) === 0)
        : report.decline(`${path}.oneOf`, 'expected a list.');
    case 'range': {
      if (!Array.isArray(goal) || goal.length !== 2)
        return report.decline(`${path}.range`, 'expected two values.');
      const [from, to]: unknown[] = goal;
      return row =>
        (from === null || order(row, from) >= 0) &&
        (to === null || order(row, to) <= 0);
    }
  }
}
