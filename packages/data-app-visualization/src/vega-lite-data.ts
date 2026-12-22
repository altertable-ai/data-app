import { toDate } from './vega-lite-dates.ts';

export type Row = Record<string, unknown>;

/** Reads a column, or data nested in it. */
export type Field = {
  /** The column as the spec writes it. */
  name: string;
  /** The column the rows must have. */
  column: string;
  path: string;
  read: (row: Row) => unknown;
};

/** Read `a`, `a.b`, `a[0]`, and names escaped as `a\\.b`. */
export function fieldOf(name: unknown, path: string): Field | undefined {
  if (typeof name !== 'string') return undefined;
  const keys: string[] = [];
  const pattern =
    /\[(?:"([^"]*)"|'([^']*)'|(\d+))\]|(?:^|\.)((?:\\.|[^.[\]\\])+)/y;
  while (pattern.lastIndex < name.length) {
    const match = pattern.exec(name);
    if (!match) return undefined;
    const [, double, single, index, plain] = match;
    keys.push(
      double ?? single ?? index ?? plain?.replaceAll(/\\(.)/g, '$1') ?? ''
    );
  }
  const [column, ...rest] = keys;
  if (!column) return undefined;
  return {
    name: keys.join('.'),
    column,
    path,
    read(row) {
      let value: unknown = Object.hasOwn(row, column) ? row[column] : undefined;
      for (const key of rest)
        value =
          typeof value === 'object' &&
          value !== null &&
          Object.hasOwn(value, key)
            ? (value as Row)[key]
            : undefined;
      return value;
    },
  };
}

export function numberIn(field: Field, row: Row): number | null {
  const value = field.read(row);
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean') return Number(value);
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isNaN(value) ? null : value;
  throw new Error(
    `${field.path}: "${field.name}" holds ${JSON.stringify(value)}, not a number. Cast it in SQL.`
  );
}

export function dateIn(field: Field, row: Row): Date | null {
  const value = field.read(row);
  if (value === null || value === undefined || value === '') return null;
  const date = toDate(value);
  if (date) return date;
  throw new Error(
    `${field.path}: "${field.name}" holds ${JSON.stringify(value)}, not a date. Use ISO dates, such as "2026-01-31".`
  );
}

/** Name every column the rows lack at once. */
export function requireColumns(
  fields: readonly (Field | undefined)[],
  rows: readonly Row[]
) {
  if (!rows.length) return;
  const missing = fields.filter(
    field => field && !rows.some(row => Object.hasOwn(row, field.column))
  );
  if (missing.length)
    throw new Error(
      [
        ...new Set(
          missing.map(
            field =>
              `${field?.path}: the rows have no column named "${field?.column}".`
          )
        ),
      ].join('\n')
    );
}

/** Vega's ascending order: missing values first, then numbers or text by code unit. */
export function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined)
    return b === null || b === undefined ? 0 : -1;
  if (b === null || b === undefined) return 1;
  if (a instanceof Date || b instanceof Date)
    return (toDate(a)?.getTime() ?? NaN) - (toDate(b)?.getTime() ?? NaN) || 0;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const [left, right] = [rawText(a), rawText(b)];
  return left < right ? -1 : left > right ? 1 : 0;
}

export function rawText(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value ?? null);
}

/** Has no width, and never comes from trimming. */
const unseen = '\u200b';
const named = new RegExp(`^\\(blank\\)\\s*${unseen}+$`);

/** A category's name, which also tells it apart. Charts skip blank names, so a
 * blank one reads "(blank)", with an unseen ending that keeps it from joining
 * other blanks, or a category that really has this name. */
export function categoryText(value: unknown): string {
  const text = rawText(value);
  if (!text.trim()) return `(blank)${text}${unseen}`;
  return named.test(text) ? text + unseen : text;
}

/** What makes two values the same group. As in Vega, 1 and "1" are. */
export function keyOf(value: unknown): string {
  if (value instanceof Date) return `date:${value.getTime()}`;
  return typeof value === 'object' && value !== null
    ? JSON.stringify(value)
    : `value:${String(value)}`;
}

/** Split rows by the text of their keys, in the order the groups first appear. */
export function groupRows<T>(
  rows: readonly T[],
  keyOf: (row: T) => string
): T[][] {
  return [...groupBy(rows, keyOf).values()];
}

/** The items of each key, in the order the keys appear. */
export function groupBy<T, K>(
  items: Iterable<T>,
  keyOf: (item: T) => K
): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
