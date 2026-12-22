import {
  binReader,
  extentOf,
  numbersOf,
  readBinOptions,
  readTimeUnit,
  unitReader,
} from './vega-lite-bins.ts';
import {
  compareValues,
  fieldOf,
  groupBy,
  groupRows,
  keyOf,
  numberIn,
  rawText,
  requireColumns,
  type Field,
  type Row,
} from './vega-lite-data.ts';
import { readPredicate } from './vega-lite-filter.ts';
import {
  isRecord,
  type Fields,
  type Params,
  type Report,
} from './vega-lite-report.ts';
import {
  aggregateRows,
  aggregates,
  defaultBandwidth,
  density,
  high,
  loess,
  mean,
  quantile,
  randomizer,
  regression,
  regressionMethods,
  sampleCurve,
  sequence,
  sorted,
  sum,
  type Aggregate,
  type Point,
} from './vega-lite-statistics.ts';

/** One transform, checked and ready to run on any rows. */
export type Step = (rows: readonly Row[], params: Params) => Row[];

/** Past this, a transform is a mistake that would only stall the host. */
const mostRows = 100_000;
/** Every row of a window reads the rows around it. */
const mostWindowed = 10_000;

export function readTransforms(
  value: unknown,
  path: string,
  report: Report
): Step[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    report.decline(path, 'expected a list of transforms.');
    return [];
  }
  return value.flatMap((item: unknown, index) => {
    const at = `${path}[${index}]`;
    if (!isRecord(item)) {
      report.decline(at, 'expected an object.');
      return [];
    }
    const kind = Object.keys(transforms).find(name => name in item);
    const read = kind === undefined ? undefined : transforms[kind];
    if (!read) {
      report.decline(
        at,
        `expected one of ${Object.keys(transforms).join(', ')}.`
      );
      return [];
    }
    const step = read(createReader(item, at, report));
    return step ? [step] : [];
  });
}

export function runTransforms(
  steps: readonly Step[],
  rows: readonly Row[],
  params: Params
) {
  return steps.reduce((current, step) => {
    const next = step(current, params);
    if (next.length > mostRows)
      throw new Error(
        `transform: this makes ${next.length} rows. Reduce them in SQL.`
      );
    return next;
  }, rows);
}

type Reader = ReturnType<typeof createReader>;

/** Reads one transform's properties by type. */
function createReader(item: Fields, path: string, report: Report) {
  function keys(...read: string[]) {
    report.checkKeys(item, path, read);
  }
  function field(key: string, value = item[key], at = `${path}.${key}`) {
    const found = fieldOf(value, at);
    if (!found) report.decline(at, 'expected a column name.');
    return found;
  }
  function list(key: string): Field[] {
    const value = item[key];
    if (value === undefined) return [];
    if (!Array.isArray(value)) {
      report.decline(`${path}.${key}`, 'expected a list of column names.');
      return [];
    }
    return value.flatMap((entry: unknown, index) => {
      const found = field(key, entry, `${path}.${key}[${index}]`);
      return found ? [found] : [];
    });
  }
  function text(key: string, fallback?: string) {
    const value = item[key] ?? fallback;
    if (typeof value === 'string' && value) return value;
    report.decline(`${path}.${key}`, 'expected a name.');
    return '';
  }
  /** As many names as there are defaults, which stand in for missing ones. */
  function texts<const T extends readonly string[]>(
    key: string,
    fallback: T
  ): { readonly [K in keyof T]: string } {
    const value = item[key] ?? [];
    let names: unknown[] = Array.isArray(value) ? value : [value];
    if (!names.every(name => typeof name === 'string')) {
      report.decline(`${path}.${key}`, 'expected a list of names.');
      names = [];
    }
    return fallback.map((name, index) => names[index] ?? name) as {
      [K in keyof T]: string;
    };
  }
  /** Names for where a value starts and ends; the end may take its default. */
  function span(key: string): [string, string] {
    const value = item[key];
    const [start, end] = Array.isArray(value) ? value : [value];
    if (
      typeof start === 'string' &&
      start &&
      (end === undefined || typeof end === 'string')
    )
      return [start, end ?? `${start}_end`];
    report.decline(`${path}.${key}`, 'expected a name.');
    return ['', ''];
  }
  function number(
    key: string,
    fallback: number,
    { min = -Infinity, max = Infinity } = {}
  ) {
    const value = item[key] ?? fallback;
    if (
      typeof value === 'number' &&
      (Number.isFinite(value) || value === fallback) &&
      value >= min &&
      value <= max
    )
      return value;
    report.decline(
      `${path}.${key}`,
      Number.isFinite(min) && Number.isFinite(max)
        ? `expected a number from ${min} to ${max}.`
        : 'expected a number.'
    );
    return fallback;
  }
  function choice<const T extends string>(
    key: string,
    values: readonly T[],
    fallback: T
  ): T {
    const value = item[key] ?? fallback;
    const found = values.find(name => name === value);
    if (found) return found;
    report.decline(`${path}.${key}`, `expected ${values.join(', ')}.`);
    return fallback;
  }
  function range(key: string): [number, number] | undefined {
    const value = item[key];
    if (value === undefined) return undefined;
    if (
      Array.isArray(value) &&
      value.length === 2 &&
      value.every(end => typeof end === 'number' && Number.isFinite(end))
    )
      return [value[0], value[1]];
    return report.decline(`${path}.${key}`, 'expected two numbers.');
  }
  return {
    item,
    path,
    report,
    keys,
    field,
    list,
    text,
    texts,
    span,
    number,
    choice,
    range,
  };
}

function grouper(fields: readonly Field[]) {
  return (row: Row) =>
    JSON.stringify(fields.map(field => keyOf(field.read(row))));
}

function dimensions(fields: readonly Field[], row: Row | undefined): Row {
  return Object.fromEntries(
    fields.map(field => [field.name, row && field.read(row)])
  );
}

type SortKey = { field: Field; descending: boolean };

function readSortKeys(value: unknown, path: string, report: Report): SortKey[] {
  if (value === undefined || value === null) return [];
  const items = Array.isArray(value) ? value : [value];
  return items.flatMap((item: unknown, index) => {
    const at = Array.isArray(value) ? `${path}[${index}]` : path;
    const field = isRecord(item) && fieldOf(item.field, `${at}.field`);
    if (!field) {
      report.decline(at, 'expected { field, order }.');
      return [];
    }
    report.checkKeys(item, at, ['field', 'order']);
    return [{ field, descending: item.order === 'descending' }];
  });
}

function compareRows(keys: readonly SortKey[]) {
  return (a: Row, b: Row) => {
    for (const { field, descending } of keys) {
      const order = compareValues(field.read(a), field.read(b));
      if (order) return descending ? -order : order;
    }
    return 0;
  };
}

/** Turn each group of rows into new ones, which keep what the group shares. */
function reduceGroups(
  rows: readonly Row[],
  groupby: readonly Field[],
  reduce: (group: readonly Row[]) => readonly Row[]
): Row[] {
  requireColumns(groupby, rows);
  return groupRows(rows, grouper(groupby)).flatMap(group => {
    const shared = dimensions(groupby, group[0]);
    return reduce(group).map(row => ({ ...shared, ...row }));
  });
}

type Measure = {
  op: Aggregate;
  field: Field | undefined;
  as: string;
};

function readMeasures({ item, path, report }: Reader, key: string): Measure[] {
  const value = item[key];
  if (!Array.isArray(value)) {
    report.decline(`${path}.${key}`, 'expected a list of aggregates.');
    return [];
  }
  return value.flatMap((entry: unknown, index) => {
    const at = `${path}.${key}[${index}]`;
    if (!isRecord(entry)) {
      report.decline(at, 'expected { op, field, as }.');
      return [];
    }
    report.checkKeys(entry, at, ['op', 'field', 'as']);
    const op = aggregates.find(name => name === entry.op);
    if (!op) {
      report.decline(`${at}.op`, `expected ${aggregates.join(', ')}.`);
      return [];
    }
    const field = fieldOf(entry.field, `${at}.field`);
    if (!field && op !== 'count') {
      report.decline(`${at}.field`, 'expected a column name.');
      return [];
    }
    if (typeof entry.as !== 'string') {
      report.decline(`${at}.as`, 'expected a name.');
      return [];
    }
    return [{ op, field, as: entry.as }];
  });
}

export function measure(
  { op, field }: Pick<Measure, 'op' | 'field'>,
  rows: readonly Row[]
) {
  return aggregateRows(
    op,
    rows,
    row => field?.read(row),
    row => (field ? numberIn(field, row) : null)
  );
}

function measureAll(measures: readonly Measure[], rows: readonly Row[]): Row {
  return Object.fromEntries(
    measures.map(entry => [entry.as, measure(entry, rows)])
  );
}

function pointsOf(rows: readonly Row[], x: Field, y: Field): Point[] {
  return rows.flatMap((row): Point[] => {
    const [a, b] = [numberIn(x, row), numberIn(y, row)];
    return a === null || b === null ? [] : [[a, b]];
  });
}

const transforms: Record<string, (reader: Reader) => Step | undefined> = {
  joinaggregate(reader) {
    reader.keys('joinaggregate', 'groupby');
    const measures = readMeasures(reader, 'joinaggregate');
    const groupby = reader.list('groupby');
    return rows => {
      requireColumns([...groupby, ...measures.map(({ field }) => field)], rows);
      const totals = new Map(
        groupRows(rows, grouper(groupby)).flatMap(group => {
          const shared = measureAll(measures, group);
          return group.map(row => [row, shared]);
        })
      );
      return rows.map(row => ({ ...row, ...totals.get(row) }));
    };
  },

  aggregate(reader) {
    reader.keys('aggregate', 'groupby');
    const measures = readMeasures(reader, 'aggregate');
    const groupby = reader.list('groupby');
    return rows => {
      requireColumns(
        measures.map(({ field }) => field),
        rows
      );
      return reduceGroups(rows, groupby, group => [
        measureAll(measures, group),
      ]);
    };
  },

  timeUnit(reader) {
    reader.keys('timeUnit', 'field', 'as');
    const field = reader.field('field');
    const as = reader.text('as');
    const unit = readTimeUnit(
      reader.item.timeUnit,
      `${reader.path}.timeUnit`,
      reader.report
    );
    if (!field || !unit) return undefined;
    return rows => {
      requireColumns([field], rows);
      const apply = unitReader(unit, field, rows);
      return rows.map(row => {
        const [start, end] = apply(row);
        return { ...row, [as]: start, [`${as}_end`]: end };
      });
    };
  },

  bin(reader) {
    reader.keys('bin', 'field', 'as');
    const field = reader.field('field');
    const [start, end] = reader.span('as');
    const options = readBinOptions(
      reader.item.bin,
      `${reader.path}.bin`,
      reader.report
    );
    if (!field || !options) return undefined;
    return (rows, params) => {
      requireColumns([field], rows);
      const apply = binReader(options, field, rows, params);
      return rows.map(row => {
        const [low, high] = apply(row);
        return { ...row, [start]: low, [end]: high };
      });
    };
  },

  calculate(reader) {
    reader.keys('calculate', 'as');
    const as = reader.text('as');
    const formula = reader.report.formula(
      reader.item.calculate,
      `${reader.path}.calculate`
    );
    return (
      formula &&
      ((rows, params) =>
        rows.map(row => ({ ...row, [as]: formula(row, params) })))
    );
  },

  filter(reader) {
    reader.keys('filter');
    const fields: Field[] = [];
    const test = readPredicate(
      reader.item.filter,
      `${reader.path}.filter`,
      reader.report,
      fields
    );
    return (
      test &&
      ((rows, params) => {
        requireColumns(fields, rows);
        return rows.filter(row => test(row, params));
      })
    );
  },

  fold(reader) {
    reader.keys('fold', 'as');
    const fields = reader.list('fold');
    const [key, value] = reader.texts('as', ['key', 'value']);
    return rows => {
      requireColumns(fields, rows);
      return rows.flatMap(row =>
        fields.map(field => ({
          ...row,
          [key]: field.name,
          [value]: field.read(row),
        }))
      );
    };
  },

  flatten(reader) {
    reader.keys('flatten', 'as', 'index');
    const fields = reader.list('flatten');
    const names = reader.texts(
      'as',
      fields.map(field => field.name)
    );
    return rows => {
      requireColumns(fields, rows);
      return rows.flatMap(row => {
        const lists = fields.map(field => {
          const value = field.read(row);
          return Array.isArray(value) ? value : [value];
        });
        return Array.from(
          { length: high(lists.map(list => list.length)) },
          (_, index) => ({
            ...row,
            ...Object.fromEntries(
              names.map((name, place) => [name, lists[place]?.[index] ?? null])
            ),
            ...(typeof reader.item.index === 'string' && {
              [reader.item.index]: index,
            }),
          })
        );
      });
    };
  },

  impute(reader) {
    reader.keys(
      'impute',
      'key',
      'keyvals',
      'groupby',
      'method',
      'value',
      'frame'
    );
    const field = reader.field('impute');
    const key = reader.field('key');
    const groupby = reader.list('groupby');
    const options = readImpute(reader);
    return (
      field &&
      key &&
      (rows => impute(rows, { field, key, groupby, ...options }))
    );
  },

  lookup(reader) {
    reader.keys('lookup', 'from', 'as', 'default');
    const { item, path, report } = reader;
    const field = reader.field('lookup');
    const { from } = item;
    if (!isRecord(from) || !isRecord(from.data))
      return report.decline(
        `${path}.from`,
        'expected { data: { values }, key, fields }.'
      );
    report.checkKeys(from, `${path}.from`, ['data', 'key', 'fields']);
    const table = readValues(from.data, `${path}.from.data`, report);
    const key = reader.field('key', from.key, `${path}.from.key`);
    const names = Array.isArray(from.fields)
      ? from.fields.filter(name => typeof name === 'string')
      : undefined;
    const as =
      item.as === undefined
        ? (names ?? [])
        : (Array.isArray(item.as) ? item.as : [item.as]).map(String);
    if (!names && as.length !== 1)
      return report.decline(
        `${path}.as`,
        'expected one name for the whole row, or list from.fields.'
      );
    if (!field || !key || !table) return undefined;
    return rows => {
      requireColumns([field], rows);
      const found = new Map(table.map(row => [keyOf(key.read(row)), row]));
      return rows.map(row => {
        const match = found.get(keyOf(field.read(row)));
        return {
          ...row,
          ...Object.fromEntries(
            as.map((name, index) => {
              const source = names?.[index];
              return [
                name,
                (source === undefined ? match : match?.[source]) ??
                  item.default ??
                  null,
              ];
            })
          ),
        };
      });
    };
  },

  pivot(reader) {
    reader.keys('pivot', 'value', 'groupby', 'limit', 'op');
    const field = reader.field('pivot');
    const value = reader.field('value');
    const groupby = reader.list('groupby');
    const limit = reader.number('limit', 0, { min: 0, max: 1000 });
    const op = reader.choice('op', aggregates, 'sum');
    if (!field || !value) return undefined;
    return rows => {
      requireColumns([field, value], rows);
      const names = groupRows(rows, row => keyOf(field.read(row)))
        .map(([row]) => (row ? field.read(row) : null))
        .toSorted(compareValues)
        .slice(0, limit || undefined);
      return reduceGroups(rows, groupby, group => {
        const cells = groupBy(group, row => keyOf(field.read(row)));
        // Nothing adds up to zero, but has no average.
        const empty = op === 'count' || op === 'sum' ? 0 : null;
        return [
          Object.fromEntries(
            names.map(name => {
              const cell = cells.get(keyOf(name));
              return [
                rawText(name),
                cell ? measure({ op, field: value }, cell) : empty,
              ];
            })
          ),
        ];
      });
    };
  },

  density(reader) {
    reader.keys(
      'density',
      'groupby',
      'cumulative',
      'counts',
      'bandwidth',
      'extent',
      'minsteps',
      'maxsteps',
      'steps',
      'resolve',
      'as'
    );
    const field = reader.field('density');
    const groupby = reader.list('groupby');
    const bandwidth = reader.number('bandwidth', 0, { min: 0 });
    const limits = { min: 1, max: 1000 };
    const least = reader.number('minsteps', 25, limits);
    const most = reader.number('maxsteps', 200, limits);
    const steps = reader.number(
      'steps',
      Math.min(most, Math.max(least, 60)),
      limits
    );
    const extent = reader.range('extent');
    const shared = reader.choice(
      'resolve',
      ['independent', 'shared'],
      'shared'
    );
    const [x, y] = reader.texts('as', ['value', 'density']);
    const { cumulative, counts } = reader.item;
    if (!field) return undefined;
    return rows => {
      requireColumns([field], rows);
      return reduceGroups(rows, groupby, group => {
        const values = numbersOf(group, field);
        if (!values.length) return [];
        const read = density(
          values,
          bandwidth || defaultBandwidth(values),
          cumulative === true
        );
        const scale = counts === true ? values.length : 1;
        return sampleCurve(
          read,
          extent ?? extentOf(shared === 'shared' ? rows : group, field),
          steps
        ).map(([at, value]) => ({ [x]: at, [y]: value * scale }));
      });
    };
  },

  quantile(reader) {
    reader.keys('quantile', 'groupby', 'probs', 'step', 'as');
    const field = reader.field('quantile');
    const groupby = reader.list('groupby');
    const step = reader.number('step', 0.01, { min: 0.001, max: 1 });
    const [share, value] = reader.texts('as', ['prob', 'value']);
    const { probs } = reader.item;
    if (
      probs !== undefined &&
      !(
        Array.isArray(probs) &&
        probs.every(prob => typeof prob === 'number' && prob >= 0 && prob <= 1)
      )
    )
      return reader.report.decline(
        `${reader.path}.probs`,
        'expected numbers from 0 to 1.'
      );
    const shares: number[] =
      probs ??
      Array.from(
        { length: Math.ceil((1 - step / 2) / step - 1e-9) },
        (_, index) => step / 2 + index * step
      );
    if (!field) return undefined;
    return rows => {
      requireColumns([field], rows);
      return reduceGroups(rows, groupby, group => {
        const values = sorted(numbersOf(group, field));
        if (!values.length) return [];
        return shares.map(prob => ({
          [share]: prob,
          [value]: quantile(values, prob),
        }));
      });
    };
  },

  regression(reader) {
    reader.keys(
      'regression',
      'on',
      'groupby',
      'method',
      'order',
      'extent',
      'params',
      'as'
    );
    const y = reader.field('regression');
    const x = reader.field('on');
    const groupby = reader.list('groupby');
    const method = reader.choice('method', regressionMethods, 'linear');
    const order = reader.number('order', 3, { min: 0, max: 10 });
    const extent = reader.range('extent');
    const [at, estimate] = reader.texts('as', [x?.name ?? '', y?.name ?? '']);
    if (!x || !y) return undefined;
    return rows => {
      requireColumns([x, y], rows);
      return reduceGroups(rows, groupby, group => {
        const points = pointsOf(group, x, y);
        const model = regression(points, method, Math.round(order));
        if (!model) return [];
        if (reader.item.params === true) {
          const middle = mean(points.map(point => point[1]));
          const total = sum(points.map(point => (point[1] - middle) ** 2));
          const left = sum(
            points.map(point => (point[1] - model.predict(point[0])) ** 2)
          );
          return [{ coef: model.coef, rSquared: total ? 1 - left / total : 0 }];
        }
        return sampleCurve(
          model.predict,
          extent ?? extentOf(group, x),
          method === 'linear' ? 1 : 60
        ).map(([a, b]) => ({ [at]: a, [estimate]: b }));
      });
    };
  },

  loess(reader) {
    reader.keys('loess', 'on', 'groupby', 'bandwidth', 'as');
    const y = reader.field('loess');
    const x = reader.field('on');
    const groupby = reader.list('groupby');
    const bandwidth = reader.number('bandwidth', 0.3, { min: 0, max: 1 });
    const [at, estimate] = reader.texts('as', [x?.name ?? '', y?.name ?? '']);
    if (!x || !y) return undefined;
    return rows => {
      requireColumns([x, y], rows);
      return reduceGroups(rows, groupby, group =>
        loess(pointsOf(group, x, y), bandwidth).map(([a, b]) => ({
          [at]: a,
          [estimate]: b,
        }))
      );
    };
  },

  sample(reader) {
    reader.keys('sample');
    const size = reader.number('sample', 1000, { min: 1 });
    // Repeatable, so a chart does not change on every draw.
    return rows => {
      if (rows.length <= size) return [...rows];
      const random = randomizer();
      const kept = rows.slice(0, size).map((_, index) => index);
      for (let index = size; index < rows.length; index++) {
        const place = Math.floor(random() * (index + 1));
        if (place < size) kept[place] = index;
      }
      const chosen = new Set(kept);
      return rows.filter((_, index) => chosen.has(index));
    };
  },

  extent(reader) {
    reader.keys('extent', 'param');
    const field = reader.field('extent');
    const name = reader.text('param');
    if (!field) return undefined;
    return (rows, params) => {
      requireColumns([field], rows);
      params.set(name, extentOf(rows, field));
      return [...rows];
    };
  },

  window(reader) {
    reader.keys('window', 'frame', 'ignorePeers', 'groupby', 'sort');
    const operations = readWindow(reader);
    const groupby = reader.list('groupby');
    const sort = readSortKeys(
      reader.item.sort,
      `${reader.path}.sort`,
      reader.report
    );
    const frame = readFrame(reader, [null, 0]);
    const peers = reader.item.ignorePeers !== true;
    return rows => {
      requireColumns(
        [
          ...groupby,
          ...sort.map(({ field }) => field),
          ...operations.map(({ field }) => field),
        ],
        rows
      );
      const results = new Map<Row, Row>();
      const compare = compareRows(sort);
      for (const group of groupRows(rows, grouper(groupby))) {
        if (group.length > mostWindowed)
          throw new Error(
            `${reader.path}: ${group.length} rows are too many for a window. Use a window function in SQL.`
          );
        const ordered = group.toSorted(compare);
        for (const [index, row] of ordered.entries()) {
          let [start, end] = framed(frame, index, ordered.length);
          if (peers && sort.length) {
            start = firstPeer({ rows: ordered, index: start, compare });
            end = lastPeer({ rows: ordered, index: end - 1, compare }) + 1;
          }
          results.set(row, {
            ...row,
            ...Object.fromEntries(
              operations.map(operation => [
                operation.as,
                operation.run({ rows: ordered, index, start, end, compare }),
              ])
            ),
          });
        }
      }
      return rows.map(row => results.get(row) ?? row);
    };
  },

  stack(reader) {
    reader.keys('stack', 'groupby', 'offset', 'sort', 'as');
    const field = reader.field('stack');
    const groupby = reader.list('groupby');
    const offset = reader.choice('offset', stackOffsets, 'zero');
    const sort = readSortKeys(
      reader.item.sort,
      `${reader.path}.sort`,
      reader.report
    );
    const [start, end] = reader.span('as');
    if (!field) return undefined;
    return rows => {
      requireColumns([field, ...groupby], rows);
      const spans = stackRows(rows, {
        read: row => numberIn(field, row) ?? 0,
        group: grouper(groupby),
        offset,
        compare: sort.length ? compareRows(sort) : undefined,
      });
      return rows.map(row => {
        const [low, high] = spans.get(row) ?? [0, 0];
        return { ...row, [start]: low, [end]: high };
      });
    };
  },
};

export const stackOffsets = ['zero', 'normalize', 'center'] as const;
export type StackOffset = (typeof stackOffsets)[number];

/** Put each group's values end to end; losses stack below zero. */
export function stackRows<T extends object>(
  rows: readonly T[],
  {
    read,
    group,
    offset,
    compare,
  }: {
    read: (row: T) => number;
    group: (row: T) => string;
    offset: StackOffset;
    compare?: ((a: T, b: T) => number) | undefined;
  }
): Map<T, [number, number]> {
  const spans = new Map<T, [number, number]>();
  const groups = groupRows(rows, group).map(items => ({
    items: compare ? items.toSorted(compare) : items,
    total: sum(items.map(row => Math.abs(read(row)))),
  }));
  const widest = high(groups.map(({ total }) => total));
  for (const { items, total } of groups) {
    let [above, below] = [0, 0];
    if (offset === 'center') above = (widest - total) / 2;
    for (const row of items) {
      const value = read(row);
      if (offset === 'normalize' || offset === 'center') {
        const size =
          offset === 'center'
            ? Math.abs(value)
            : total
              ? Math.abs(value) / total
              : 0;
        spans.set(row, [above, above + size]);
        above += size;
      } else if (value < 0) {
        spans.set(row, [below, below + value]);
        below += value;
      } else {
        spans.set(row, [above, above + value]);
        above += value;
      }
    }
  }
  return spans;
}

// Missing values ----------------------------------------------------------

export type ImputeOptions = {
  method: 'value' | 'median' | 'max' | 'min' | 'mean';
  value: unknown;
  frame: Frame;
  keyvals: unknown[];
};

function readImpute(reader: Reader): ImputeOptions {
  const { keyvals } = reader.item;
  let keys: unknown[] = [];
  if (Array.isArray(keyvals)) keys = keyvals;
  else if (isRecord(keyvals)) {
    const { start = 0, stop, step = 1 } = keyvals;
    keys = sequence(Number(start), Number(stop), Number(step)) ?? [];
    if (!keys.length)
      reader.report.decline(
        `${reader.path}.keyvals`,
        'expected a list, or a short { start, stop, step }.'
      );
  } else if (keyvals !== undefined)
    reader.report.decline(`${reader.path}.keyvals`, 'expected a list.');
  return {
    method: reader.choice(
      'method',
      ['value', 'median', 'max', 'min', 'mean'],
      'value'
    ),
    value: reader.item.value ?? null,
    frame: readFrame(reader, [null, null]),
    keyvals: keys,
  };
}

export function readChannelImpute(
  item: Fields,
  path: string,
  report: Report
): ImputeOptions {
  report.checkKeys(item, path, ['method', 'value', 'frame', 'keyvals']);
  return readImpute(createReader(item, path, report));
}

export function impute(
  rows: readonly Row[],
  {
    field,
    key,
    groupby,
    method,
    value,
    frame,
    keyvals,
  }: ImputeOptions & { field: Field; key: Field; groupby: readonly Field[] }
): Row[] {
  requireColumns([field, key, ...groupby], rows);
  const keys = new Map<string, unknown>();
  for (const entry of [...rows.map(row => key.read(row)), ...keyvals])
    keys.set(keyOf(entry), entry);
  return groupRows(rows, grouper(groupby)).flatMap(group => {
    const present = new Set(group.map(row => keyOf(key.read(row))));
    const complete: Row[] = [
      ...group,
      ...[...keys]
        .filter(([id]) => !present.has(id))
        .map(([, entry]) => ({
          ...dimensions(groupby, group[0]),
          [key.name]: entry,
          [field.name]: null,
        })),
    ];
    function missing(row: Row) {
      return (field.read(row) ?? null) === null;
    }
    if (!complete.some(missing)) return complete;
    const ordered = complete.toSorted((a, b) =>
      compareValues(key.read(a), key.read(b))
    );
    const places = new Map(ordered.map((row, index) => [row, index]));
    return complete.map(row => {
      if (!missing(row)) return row;
      const place = places.get(row) ?? 0;
      const near = ordered.slice(...framed(frame, place, ordered.length));
      return {
        ...row,
        [field.name]:
          method === 'value' ? value : measure({ op: method, field }, near),
      };
    });
  });
}

// Windows -----------------------------------------------------------------

type Frame = [number | null, number | null];

function readFrame({ item, path, report }: Reader, fallback: Frame): Frame {
  const { frame } = item;
  if (frame === undefined) return fallback;
  const ends: unknown[] = Array.isArray(frame) ? frame : [];
  const [start, end] = ends;
  if (
    ends.length === 2 &&
    (start === null || typeof start === 'number') &&
    (end === null || typeof end === 'number')
  )
    return [start, end];
  report.decline(`${path}.frame`, 'expected two numbers or nulls.');
  return fallback;
}

/** The rows a frame covers around one, which as in Vega it always holds. */
function framed([before, after]: Frame, index: number, length: number) {
  return [
    before === null ? 0 : Math.max(0, index - Math.abs(before)),
    after === null ? length : Math.min(length, index + Math.abs(after) + 1),
  ] as const;
}

type WindowState = {
  rows: readonly Row[];
  index: number;
  start: number;
  end: number;
  compare: (a: Row, b: Row) => number;
};
type WindowOperation = {
  as: string;
  field: Field | undefined;
  run: (state: WindowState) => unknown;
};

type Peers = Pick<WindowState, 'rows' | 'index' | 'compare'>;

function firstPeer({ rows, index, compare }: Peers) {
  let first = index;
  const row = rows[index] ?? {};
  while (first > 0 && compare(rows[first - 1] ?? {}, row) === 0) first -= 1;
  return first;
}

function lastPeer({ rows, index, compare }: Peers) {
  let last = index;
  const row = rows[index] ?? {};
  while (last + 1 < rows.length && compare(rows[last + 1] ?? {}, row) === 0)
    last += 1;
  return last;
}

const windowRanks: Record<
  string,
  (state: WindowState, param: number) => number
> = {
  row_number: state => state.index + 1,
  rank: state => firstPeer(state) + 1,
  dense_rank: ({ rows, index, compare }) => {
    let rank = 1;
    for (let at = 1; at <= index; at++)
      if (compare(rows[at - 1] ?? {}, rows[at] ?? {}) !== 0) rank += 1;
    return rank;
  },
  percent_rank: state =>
    state.rows.length > 1 ? firstPeer(state) / (state.rows.length - 1) : 0,
  cume_dist: state => (lastPeer(state) + 1) / state.rows.length,
  ntile: (state, param) =>
    Math.ceil((param * (lastPeer(state) + 1)) / state.rows.length),
};

const windowValues: Record<
  string,
  (
    state: WindowState,
    read: (index: number) => unknown,
    param: number
  ) => unknown
> = {
  lag: ({ index }, read, param) => read(index - param),
  lead: ({ index }, read, param) => read(index + param),
  first_value: ({ start }, read) => read(start),
  last_value: ({ end }, read) => read(end - 1),
  nth_value: ({ start, end }, read, param) =>
    start + param - 1 < end ? read(start + param - 1) : null,
};

function readWindow({ item, path, report }: Reader): WindowOperation[] {
  if (!Array.isArray(item.window)) {
    report.decline(`${path}.window`, 'expected a list of operations.');
    return [];
  }
  return item.window.flatMap((entry: unknown, index): WindowOperation[] => {
    const at = `${path}.window[${index}]`;
    if (!isRecord(entry) || typeof entry.as !== 'string') {
      report.decline(at, 'expected { op, field, as }.');
      return [];
    }
    report.checkKeys(entry, at, ['op', 'field', 'param', 'as']);
    const op = String(entry.op);
    const { as } = entry;
    const param = typeof entry.param === 'number' ? entry.param : 1;
    const field = fieldOf(entry.field, `${at}.field`);
    const rank = Object.hasOwn(windowRanks, op) ? windowRanks[op] : undefined;
    if (rank) {
      if (op === 'ntile' && typeof entry.param !== 'number')
        report.decline(`${at}.param`, 'ntile needs a number of groups.');
      return [{ as, field: undefined, run: state => rank(state, param) }];
    }
    const aggregate = aggregates.find(name => name === op);
    const value = Object.hasOwn(windowValues, op)
      ? windowValues[op]
      : undefined;
    if (!aggregate && !value) {
      report.decline(
        `${at}.op`,
        `expected ${[...Object.keys(windowRanks), ...Object.keys(windowValues)].join(', ')}, or an aggregate.`
      );
      return [];
    }
    if (!field && aggregate !== 'count') {
      report.decline(`${at}.field`, 'expected a column name.');
      return [];
    }
    return [
      {
        as,
        field,
        run: state =>
          aggregate
            ? measure(
                { op: aggregate, field },
                state.rows.slice(state.start, state.end)
              )
            : value?.(
                state,
                place => {
                  const row = state.rows[place];
                  return (row && field?.read(row)) ?? null;
                },
                param
              ),
      },
    ];
  });
}

// Rows written in the spec -------------------------------------------------

/** Rows a spec holds itself, for annotations and lookups. */
export function readValues(
  data: Fields,
  path: string,
  report: Report
): Row[] | undefined {
  if (isRecord(data.sequence)) {
    report.checkKeys(data, path, ['sequence', 'name']);
    const { start = 0, stop, step = 1, as = 'data' } = data.sequence;
    const numbers = sequence(Number(start), Number(stop), Number(step));
    if (!numbers?.length)
      return report.decline(
        `${path}.sequence`,
        'expected start, stop and step for at most 10000 values.'
      );
    return numbers.map(number => ({ [String(as)]: number }));
  }
  report.checkKeys(data, path, ['values', 'name']);
  const values = Array.isArray(data.values) ? data.values : [data.values];
  if (data.values === undefined || typeof data.values === 'string')
    return report.decline(`${path}.values`, 'expected a list of rows.');
  return values.map((value: unknown) =>
    isRecord(value) ? value : { data: value }
  );
}
