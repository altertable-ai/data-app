import {
  categoryText,
  compareValues,
  dateIn,
  fieldOf,
  groupRows,
  numberIn,
  requireColumns,
  type Field,
  type Row,
} from './vega-lite-data.ts';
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
  aggregateRows,
  aggregates,
  binsFor,
  defaultBandwidth,
  density,
  high,
  keyOf,
  loess,
  low,
  mean,
  quantile,
  randomizer,
  regression,
  regressionMethods,
  sampleCurve,
  sorted,
  sum,
  type Aggregate,
  type BinOptions,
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
    const found = typeof value === 'string' ? fieldOf(value, at) : undefined;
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
  function texts(key: string, fallback: readonly string[]) {
    const value = item[key];
    if (value === undefined) return [...fallback];
    const names = Array.isArray(value) ? value : [value];
    if (!names.every(name => typeof name === 'string')) {
      report.decline(`${path}.${key}`, 'expected a list of names.');
      return [...fallback];
    }
    return fallback.map((name, index) => names[index] ?? name);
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
    const field =
      isRecord(item) && typeof item.field === 'string'
        ? fieldOf(item.field, `${at}.field`)
        : undefined;
    if (!field || !isRecord(item)) {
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
    const field =
      typeof entry.field === 'string'
        ? fieldOf(entry.field, `${at}.field`)
        : undefined;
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

function numbersOf(rows: readonly Row[], field: Field) {
  return rows.map(row => numberIn(field, row)).filter(value => value !== null);
}

function extentOf(rows: readonly Row[], field: Field): [number, number] {
  const values = numbersOf(rows, field);
  return [low(values), high(values)];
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
      requireColumns([...groupby, ...measures.map(({ field }) => field)], rows);
      return groupRows(rows, grouper(groupby)).map(group => ({
        ...dimensions(groupby, group[0]),
        ...measureAll(measures, group),
      }));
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
    const { as } = reader.item;
    const [start = '', end = `${start}_end`] = Array.isArray(as)
      ? reader.texts('as', ['', ''])
      : [reader.text('as')];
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
    const [key = '', value = ''] = reader.texts('as', ['key', 'value']);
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
      requireColumns([field, value, ...groupby], rows);
      const names = groupRows(rows, row => keyOf(field.read(row)))
        .map(([row]) => (row ? field.read(row) : null))
        .toSorted(compareValues)
        .slice(0, limit || undefined);
      return groupRows(rows, grouper(groupby)).map(group => ({
        ...dimensions(groupby, group[0]),
        ...Object.fromEntries(
          names.map(name => {
            const cell = group.filter(
              row => keyOf(field.read(row)) === keyOf(name)
            );
            return [
              nameOf(name),
              cell.length
                ? measure({ op, field: value }, cell)
                : op === 'count' || op === 'sum'
                  ? 0
                  : null,
            ];
          })
        ),
      }));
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
    const steps = reader.number(
      'steps',
      reader.number('minsteps', 60, { min: 1, max: 1000 }),
      { min: 1, max: 1000 }
    );
    const extent = reader.range('extent');
    const shared = reader.choice(
      'resolve',
      ['independent', 'shared'],
      'shared'
    );
    const [x = '', y = ''] = reader.texts('as', ['value', 'density']);
    const { cumulative, counts } = reader.item;
    if (!field) return undefined;
    return rows => {
      requireColumns([field, ...groupby], rows);
      return groupRows(rows, grouper(groupby)).flatMap(group => {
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
        ).map(([at, value]) => ({
          ...dimensions(groupby, group[0]),
          [x]: at,
          [y]: value * scale,
        }));
      });
    };
  },

  quantile(reader) {
    reader.keys('quantile', 'groupby', 'probs', 'step', 'as');
    const field = reader.field('quantile');
    const groupby = reader.list('groupby');
    const step = reader.number('step', 0.01, { min: 0.001, max: 1 });
    const [share = '', value = ''] = reader.texts('as', ['prob', 'value']);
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
      requireColumns([field, ...groupby], rows);
      return groupRows(rows, grouper(groupby)).flatMap(group => {
        const values = sorted(numbersOf(group, field));
        if (!values.length) return [];
        return shares.map(prob => ({
          ...dimensions(groupby, group[0]),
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
    const names = reader.texts('as', [x?.name ?? '', y?.name ?? '']);
    if (!x || !y) return undefined;
    return rows => {
      requireColumns([x, y, ...groupby], rows);
      return groupRows(rows, grouper(groupby)).flatMap(group => {
        const points = pointsOf(group, x, y);
        const model = regression(points, method, Math.round(order));
        if (!model) return [];
        const shared = dimensions(groupby, group[0]);
        if (reader.item.params === true) {
          const middle = mean(points.map(point => point[1]));
          const total = sum(points.map(point => (point[1] - middle) ** 2));
          const left = sum(
            points.map(point => (point[1] - model.predict(point[0])) ** 2)
          );
          return [
            {
              ...shared,
              coef: model.coef,
              rSquared: total ? 1 - left / total : 0,
            },
          ];
        }
        return sampleCurve(
          model.predict,
          extent ?? extentOf(group, x),
          method === 'linear' ? 1 : 60
        ).map(([at, value]) => ({
          ...shared,
          [names[0] ?? '']: at,
          [names[1] ?? '']: value,
        }));
      });
    };
  },

  loess(reader) {
    reader.keys('loess', 'on', 'groupby', 'bandwidth', 'as');
    const y = reader.field('loess');
    const x = reader.field('on');
    const groupby = reader.list('groupby');
    const bandwidth = reader.number('bandwidth', 0.3, { min: 0, max: 1 });
    const names = reader.texts('as', [x?.name ?? '', y?.name ?? '']);
    if (!x || !y) return undefined;
    return rows => {
      requireColumns([x, y, ...groupby], rows);
      return groupRows(rows, grouper(groupby)).flatMap(group =>
        loess(pointsOf(group, x, y), bandwidth).map(([at, value]) => ({
          ...dimensions(groupby, group[0]),
          [names[0] ?? '']: at,
          [names[1] ?? '']: value,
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
          let start =
            frame[0] === null ? 0 : Math.max(0, index - Math.abs(frame[0]));
          let end =
            frame[1] === null
              ? ordered.length
              : Math.min(ordered.length, index + Math.abs(frame[1]) + 1);
          if (peers && sort.length) {
            const [first, last] = [ordered[start], ordered[end - 1]];
            while (
              start > 0 &&
              first &&
              compare(ordered[start - 1] ?? {}, first) === 0
            )
              start -= 1;
            while (
              end < ordered.length &&
              last &&
              compare(ordered[end] ?? {}, last) === 0
            )
              end += 1;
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
    const { as } = reader.item;
    const [start = '', end = `${start}_end`] = Array.isArray(as)
      ? reader.texts('as', ['', ''])
      : [reader.text('as')];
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

function nameOf(value: unknown) {
  return typeof value === 'string' ? value : categoryText(value);
}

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

// Time units and bins, also set on channels -------------------------------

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
    `${JSON.stringify(options.unit)} is not a Vega-Lite time unit, such as "yearmonth".`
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
  return (
    unitForRange(low(times), high(times), choice.maxbins) ?? {
      name: 'year',
      parts: ['year'],
      step: 1,
    }
  );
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

/** Give each row the edges of its bin. */
export function binReader(
  options: BinChoice,
  field: Field,
  rows: readonly Row[],
  params: Params
): (row: Row) => [number | null, number | null] {
  const named = options.extentParam && params.get(options.extentParam);
  const extent =
    options.extent ??
    (Array.isArray(named)
      ? ([Number(named[0]), Number(named[1])] as const)
      : extentOf(rows, field));
  const { start, step, indexOf } = binEdges(
    { ...options, extent },
    field,
    rows
  );
  return row => {
    const value = numberIn(field, row);
    if (value === null) return [null, null];
    const index = indexOf(value);
    return [clean(start + index * step), clean(start + (index + 1) * step)];
  };
}

/** The bins that cover a column, and the one each value falls in. */
export function binEdges(
  options: BinOptions,
  field: Field,
  rows: readonly Row[]
) {
  const { start, stop, step } = binsFor(
    options.extent ?? extentOf(rows, field),
    options
  );
  const count = Math.round((stop - start) / step);
  if (count > mostBins)
    throw new Error(
      `${field.path.replace(/\.field$/, '')}.bin.step: ${step} makes ${count} bins. Use a larger step.`
    );
  return {
    start,
    step,
    count,
    // The last bin holds the highest value.
    indexOf: (value: number) =>
      Math.max(
        0,
        Math.min(count - 1, Math.floor((value - start) / step + 1e-14))
      ),
  };
}

/** Drops the noise that repeated steps leave, such as 0.30000000000000004. */
export function clean(value: number) {
  return Number(value.toPrecision(12));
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
    const size = Math.ceil(
      (Number(stop) - Number(start)) / Math.abs(Number(step))
    );
    if (size > 0 && size <= 10_000)
      keys = Array.from(
        { length: size },
        (_, index) => Number(start) + index * Number(step)
      );
    else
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
      const near = ordered.slice(
        frame[0] === null ? 0 : Math.max(0, place + frame[0]),
        frame[1] === null ? undefined : place + frame[1] + 1
      );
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

function firstPeer({ rows, index, compare }: WindowState) {
  let first = index;
  const row = rows[index] ?? {};
  while (first > 0 && compare(rows[first - 1] ?? {}, row) === 0) first -= 1;
  return first;
}

function lastPeer({ rows, index, compare }: WindowState) {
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
    const field =
      typeof entry.field === 'string'
        ? fieldOf(entry.field, `${at}.field`)
        : undefined;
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

// Filters -----------------------------------------------------------------

export type Predicate = (row: Row, params: Params) => boolean;

const monthNames = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const dayNames = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

function placeIn(names: readonly string[], value: unknown) {
  const text = String(value).toLowerCase();
  return names.findIndex(name => name === text || name.slice(0, 3) === text);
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
        ? placeIn(monthNames, value.month)
        : value.quarter !== undefined
          ? (Number(value.quarter) - 1) * 3
          : 0;
  const day =
    value.day === undefined
      ? undefined
      : typeof value.day === 'number'
        ? value.day % 7
        : placeIn(dayNames, value.day);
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
  const field =
    typeof value.field === 'string'
      ? fieldOf(value.field, `${path}.field`)
      : undefined;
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
    if (!unit) return field.read(row) ?? null;
    const date = dateIn(field, row);
    return date && truncate(date, unit);
  }
  function matches(row: Row) {
    const actual = read(row);
    if (actual === undefined || actual === null) return false;
    return (other: unknown) => {
      const order = compareValues(actual, other);
      return Number.isNaN(order) ? undefined : order;
    };
  }
  const goal = value[kind];
  function test(row: Row, check: (order: number) => boolean, against = goal) {
    const compare = matches(row);
    if (!compare) return false;
    const order = compare(target(against));
    return order !== undefined && check(order);
  }
  switch (kind) {
    case 'valid':
      return row => {
        const actual = field.read(row);
        const valid =
          actual !== null && actual !== undefined && !Number.isNaN(actual);
        return valid === goal;
      };
    case 'equal':
      return goal === null
        ? row => (field.read(row) ?? null) === null
        : row => test(row, order => order === 0);
    case 'lt':
      return row => test(row, order => order < 0);
    case 'lte':
      return row => test(row, order => order <= 0);
    case 'gt':
      return row => test(row, order => order > 0);
    case 'gte':
      return row => test(row, order => order >= 0);
    case 'oneOf': {
      if (!Array.isArray(goal))
        return report.decline(`${path}.oneOf`, 'expected a list.');
      return row => goal.some(item => test(row, order => order === 0, item));
    }
    case 'range': {
      if (!Array.isArray(goal) || goal.length !== 2)
        return report.decline(`${path}.range`, 'expected two values.');
      return row =>
        (goal[0] === null || test(row, order => order >= 0, goal[0])) &&
        (goal[1] === null || test(row, order => order <= 0, goal[1]));
    }
  }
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
    const size = Math.ceil((Number(stop) - Number(start)) / Number(step));
    if (!(size > 0 && size <= 10_000))
      return report.decline(
        `${path}.sequence`,
        'expected start, stop and step for at most 10000 values.'
      );
    return Array.from({ length: size }, (_, index) => ({
      [String(as)]: Number(start) + index * Number(step),
    }));
  }
  report.checkKeys(data, path, ['values', 'name']);
  const values = Array.isArray(data.values) ? data.values : [data.values];
  if (data.values === undefined || typeof data.values === 'string')
    return report.decline(`${path}.values`, 'expected a list of rows.');
  return values.map((value: unknown) =>
    isRecord(value) ? value : { data: value }
  );
}
