import {
  formatMetric,
  formatNumber,
  parseDateTime,
} from '@altertable/data-app/format';

import type {
  Aggregate,
  Discrete,
  Layer,
  Measure,
  Plan,
  Position,
  TimeUnit,
} from './vega-lite-plan.ts';

type Row = Record<string, unknown>;
/** One place on an axis: the value to draw, and what orders it. */
type Slot = { label: string | number; order: unknown };
type Shaped = { spec: object; rows: Row[] };

/** Past this, a step is a mistake, and its bins would only stall the host. */
const mostBins = 1000;

/** Turn a plan and its rows into a visualization spec and the rows it reads. */
export function shapeRows(plan: Plan, rows: readonly Row[]): Shaped {
  checkColumns(plan, rows);
  switch (plan.kind) {
    case 'chart':
      return shapeChart(plan, rows);
    case 'pie':
      return shapeParts(plan, rows, {
        type: 'pie',
        id: 'label',
        label: 'label',
        value: 'value',
        valueFormat: plan.value.format,
      });
    case 'heatmap':
      return shapeHeatmap(plan, rows);
    case 'scatter':
      return shapeScatter(plan, rows);
  }
}

/** Name every missing column at once. */
function checkColumns(plan: Plan, rows: readonly Row[]) {
  const used: { path: string; field: string | undefined }[] = [];
  switch (plan.kind) {
    case 'chart':
      used.push(plan.x);
      for (const { y, color } of plan.layers)
        used.push(y, ...(color ? [color] : []));
      break;
    case 'heatmap':
      used.push(plan.x, plan.y, plan.value);
      break;
    case 'scatter':
      used.push(plan.x, plan.y, {
        path: 'encoding.tooltip',
        field: plan.label,
      });
      if (plan.group) used.push(plan.group);
      break;
    default:
      used.push(plan.label, plan.value);
  }
  const missing = used.filter(
    ({ field }) =>
      field !== undefined && !rows.some(row => Object.hasOwn(row, field))
  );
  if (missing.length)
    throw new Error(
      [
        ...new Set(
          missing.map(
            ({ path, field }) =>
              `${path}.field: the rows have no column named "${field}".`
          )
        ),
      ].join('\n')
    );
}

function shapeChart(
  plan: Extract<Plan, { kind: 'chart' }>,
  rows: readonly Row[]
): Shaped {
  const { x } = plan;
  const slotOf = positionReader(x, rows);
  const lead = plan.layers[0];
  const slots =
    x.kind === 'bin'
      ? binSlots(x, rows)
      : orderSlots(rows, slotOf, x, lead?.y, lead?.stacked);
  const shaped = new Map<string | number, Row>(
    slots.map(label => [label, { x: label }])
  );
  const ids = new Set<string>();
  const series = plan.layers.flatMap((layer, index) => {
    const names = layer.color
      ? orderSlots(rows, discreteReader(layer.color), layer.color)
      : [undefined];
    const values = aggregateBy(
      layer.y,
      rows,
      slotOf,
      layer.color && discreteReader(layer.color)
    );
    // An empty bin holds no rows, which is a count, not a missing value.
    const empty = x.kind === 'bin' && layer.y.aggregate === 'count' ? 0 : null;
    return names.map((name, place) => {
      const key = `v${index}_${place}`;
      const column = slots.map(slot => {
        const value = values.get(slot)?.get(name) ?? empty;
        // Vega fills stacked areas with zero where a series has no value.
        return layer.stacked && layer.mark === 'area' ? (value ?? 0) : value;
      });
      if (layer.mark !== 'bar') checkGaps(layer, name, column);
      for (const [at, slot] of slots.entries()) {
        const row = shaped.get(slot);
        if (row) row[key] = column[at];
      }
      const label = String(name ?? layer.name ?? layer.y.title);
      let id = String(name ?? layer.name ?? layer.y.field ?? 'count');
      if (ids.has(id)) id = `${id}-${index}`;
      ids.add(id);
      return {
        id,
        label,
        value: key,
        mark: layer.mark,
        ...(layer.stacked && { stack: `stack-${index}` }),
        ...(layer.axis && { axis: layer.axis }),
        valueFormat: layer.y.format,
      };
    });
  });
  const format = lead?.y.format;
  return {
    spec: {
      type: 'chart',
      x: 'x',
      xLabel: joinLabels(plan.layers.map(layer => layer.xLabel)),
      yLabel: axisLabels(plan.layers),
      orientation: plan.horizontal
        ? 'horizontal'
        : // Rows would hide the order that bins and calendar units run in.
          x.kind === 'bin' || (x.kind === 'discrete' && x.unit)
          ? 'vertical'
          : undefined,
      categorical: x.kind === 'discrete' || x.kind === 'bin' || undefined,
      series,
      references: plan.references.map(({ value, label }) => ({
        value,
        label:
          label ?? (format ? formatMetric(value, format) : formatNumber(value)),
      })),
    },
    rows: [...shaped.values()],
  };
}

/** Titles beside each value axis, where the legend does not have them already. */
function axisLabels(layers: readonly Layer[]) {
  const [start = [], end = []] = [undefined, 'end'].map(axis =>
    layers.filter(layer => layer.axis === axis)
  );
  const [startLabel, endLabel] = [start, end].map(sharing =>
    joinLabels(
      sharing.map(({ color, name, yLabel }) =>
        color || name || layers.length === 1 ? yLabel : undefined
      )
    )
  );
  if (!endLabel) return startLabel;
  // Two axes are named together, so the other takes its default name.
  return {
    start: startLabel ?? joinLabels(start.map(layer => layer.y.title)),
    end: endLabel,
  };
}

/** Layers that share an axis name it together, as in Vega. */
function joinLabels(labels: readonly (string | undefined)[] = []) {
  return [...new Set(labels.filter(Boolean))].join(', ') || undefined;
}

/** A line of lone points would vanish: each one draws as a dash. */
function checkGaps(
  layer: Layer,
  name: string | number | undefined,
  column: readonly (number | null)[]
) {
  const drawn = column.filter(value => value !== null).length;
  const joined = column.some(
    (value, index) => index > 0 && value !== null && column[index - 1] !== null
  );
  if (drawn > 1 && !joined)
    throw new Error(
      `${layer.y.path}: ${name === undefined ? 'this series' : `"${name}"`} has no two neighboring values, so it cannot draw a ${layer.mark}. Align the x values of every series in SQL.`
    );
}

/** One row per part: a whole has no gaps or losses. */
function shapeParts(
  { label, value }: { label: Discrete; value: Measure },
  rows: readonly Row[],
  spec: object
): Shaped {
  const slotOf = discreteReader(label);
  const values = aggregateBy(value, rows, slotOf);
  return {
    spec,
    rows: orderSlots(rows, slotOf, label, value).map(slot => {
      const amount = values.get(slot)?.get(undefined) ?? null;
      if (amount === null || amount < 0)
        throw new Error(
          `${value.path}: "${slot}" is ${amount === null ? 'missing' : 'negative'}, which this chart cannot draw. Filter it in SQL${amount === null ? '' : ', or draw bars'}.`
        );
      return { label: slot, value: amount };
    }),
  };
}

function shapeHeatmap(
  { x, y, value, xLabel, yLabel }: Extract<Plan, { kind: 'heatmap' }>,
  rows: readonly Row[]
): Shaped {
  const [xOf, yOf] = [discreteReader(x), discreteReader(y)];
  const cells: Row[] = [];
  for (const [column, values] of aggregateBy(value, rows, xOf, yOf))
    for (const [row, amount] of values)
      cells.push({ x: column, y: row, value: amount });
  return {
    spec: {
      type: 'heatmap',
      x: 'x',
      y: 'y',
      value: 'value',
      xLabel,
      yLabel,
      valueLabel: value.title,
      xOrder: orderSlots(rows, xOf, x),
      yOrder: orderSlots(rows, yOf, y),
      valueFormat: value.format,
    },
    rows: cells,
  };
}

function shapeScatter(
  { x, y, label, group }: Extract<Plan, { kind: 'scatter' }>,
  rows: readonly Row[]
): Shaped {
  function coordinate(measure: Measure, row: Row) {
    const value = readNumber(measure, row);
    if (value === null)
      throw new Error(
        `${measure.path}: "${measure.field}" has missing values. Filter them in SQL.`
      );
    return value;
  }
  const groupOf = group && discreteReader(group);
  const points = rows.map((row, index) => ({
    id: String(index),
    label: label === undefined ? `Row ${index + 1}` : categoryLabel(row[label]),
    x: coordinate(x, row),
    y: coordinate(y, row),
    group: groupOf && String(groupOf(row).label),
  }));
  if (group && groupOf) {
    // Colors follow the order in which points first name each group.
    const places = new Map(
      orderSlots(rows, groupOf, group).map((name, index) => [
        String(name),
        index,
      ])
    );
    points.sort(
      (a, b) =>
        (places.get(a.group ?? '') ?? 0) - (places.get(b.group ?? '') ?? 0)
    );
  }
  return {
    spec: {
      type: 'scatter',
      id: 'id',
      label: 'label',
      x: 'x',
      y: 'y',
      xLabel: x.title,
      yLabel: y.title,
      group: group && 'group',
      xFormat: x.format,
      yFormat: y.format,
    },
    rows: points,
  };
}

// Values ----------------------------------------------------------------

type SlotReader = (row: Row) => Slot;
type Groups = Map<
  string | number,
  Map<string | number | undefined, number | null>
>;

/** Reduce a measure for each place, and each series within it, in one pass. */
function aggregateBy(
  measure: Measure,
  rows: readonly Row[],
  slotOf: SlotReader,
  seriesOf?: SlotReader
): Groups {
  const groups = new Map<
    string | number,
    Map<string | number | undefined, (number | null)[]>
  >();
  for (const row of rows) {
    const slot = slotOf(row).label;
    const series = seriesOf?.(row).label;
    let group = groups.get(slot);
    if (!group) groups.set(slot, (group = new Map()));
    const values = group.get(series);
    const value = readNumber(measure, row);
    if (values) values.push(value);
    else group.set(series, [value]);
  }
  const reduced: Groups = new Map();
  for (const [slot, group] of groups) {
    const values = new Map<string | number | undefined, number | null>();
    for (const [series, list] of group) {
      if (!measure.aggregate && list.length > 1)
        throw new Error(
          `${measure.path}: several rows share a mark for "${measure.field}", such as at "${slot}". Add an aggregate, or group in SQL.`
        );
      values.set(series, reduce(measure.aggregate, list));
    }
    reduced.set(slot, values);
  }
  return reduced;
}

function reduce(
  aggregate: Aggregate | undefined,
  list: readonly (number | null)[]
): number | null {
  if (aggregate === 'count') return list.length;
  const values = list.filter(value => value !== null);
  const [first] = values;
  if (first === undefined) return null;
  switch (aggregate) {
    case undefined:
      return first;
    case 'min':
      return values.reduce((low, value) => Math.min(low, value));
    case 'max':
      return values.reduce((high, value) => Math.max(high, value));
    case 'median': {
      const sorted = values.toSorted((a, b) => a - b);
      const middle = (sorted.length - 1) / 2;
      const [low, high] = [
        sorted[Math.floor(middle)] ?? first,
        sorted[Math.ceil(middle)] ?? first,
      ];
      return (low + high) / 2;
    }
    default: {
      const sum = values.reduce((total, value) => total + value, 0);
      return aggregate === 'sum' ? sum : sum / values.length;
    }
  }
}

function readNumber(
  { field, path }: { field: string | undefined; path: string },
  row: Row
): number | null {
  if (field === undefined) return null;
  const value = row[field];
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  throw new Error(
    `${path}.field: "${field}" holds ${JSON.stringify(value)}, not a number. Cast it in SQL.`
  );
}

// Places ----------------------------------------------------------------

function positionReader(x: Position, rows: readonly Row[]): SlotReader {
  if (x.kind === 'discrete') return discreteReader(x);
  if (x.kind === 'time')
    return row => {
      const date = readDate(x, row);
      const iso = (x.unit ? truncate(date, x.unit) : date).toISOString();
      return {
        label: iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso,
        order: iso,
      };
    };
  if (x.kind === 'number')
    return row => {
      const value = present(x, readNumber(x, row));
      return { label: value, order: value };
    };
  const bins = binsOf(x, rows);
  return row => {
    const value = present(x, readNumber(x, row));
    const index = Math.min(
      bins.count - 1,
      Math.floor((value - bins.start) / bins.step + 1e-14)
    );
    return { label: bins.label(index), order: index };
  };
}

function present<T>(
  { field, path }: { field: string; path: string },
  value: T | null
): T {
  if (value === null)
    throw new Error(
      `${path}.field: "${field}" has missing values. Filter them in SQL.`
    );
  return value;
}

function discreteReader({ field, path, unit }: Discrete): SlotReader {
  if (!unit)
    return row => {
      const value = row[field] ?? null;
      return { label: categoryLabel(value), order: value };
    };
  const labels = unitLabels[unit];
  return row => {
    const date = readDate({ field, path }, row);
    return { label: labels.text(date), order: labels.order(date) };
  };
}

/** Charts skip blank names, so a blank category gets one. */
function categoryLabel(value: unknown): string {
  const text =
    typeof value === 'string' ? value : JSON.stringify(value ?? null);
  return text.trim() ? text : '(blank)';
}

/** Labels in the order Vega-Lite gives their places. */
function orderSlots(
  rows: readonly Row[],
  slotOf: SlotReader,
  position: Position,
  measure?: Measure,
  stacked = false
): (string | number)[] {
  const slots = new Map<string | number, unknown>();
  for (const row of rows) {
    const { label, order } = slotOf(row);
    if (!slots.has(label)) slots.set(label, order);
  }
  const labels = [...slots.keys()];
  const sort =
    position.kind === 'discrete'
      ? position.sort
      : { by: 'value' as const, descending: false };
  switch (sort.by) {
    case 'row':
      return labels;
    case 'value':
      return labels.toSorted(
        (a, b) =>
          compare(slots.get(a), slots.get(b)) * (sort.descending ? -1 : 1)
      );
    case 'list': {
      const places = new Map(
        sort.values.map((value, index) => [categoryLabel(value), index])
      );
      function place(label: string | number) {
        return places.get(String(label)) ?? Infinity;
      }
      return labels.toSorted((a, b) => compare(place(a), place(b)));
    }
    case 'measure': {
      if (!measure) return labels;
      // Vega-Lite orders by the whole category, not by one of its series.
      const totals = aggregateBy(
        {
          ...measure,
          aggregate: measure.aggregate ?? (stacked ? 'sum' : 'min'),
        },
        rows,
        slotOf
      );
      function total(label: string | number) {
        return totals.get(label)?.get(undefined) ?? null;
      }
      return labels.toSorted(
        (a, b) => compare(total(a), total(b)) * (sort.descending ? -1 : 1)
      );
    }
  }
}

/** Vega's ascending order: missing values first, then numbers or text by code unit. */
function compare(a: unknown, b: unknown) {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return categoryLabel(a) < categoryLabel(b) ? -1 : 1;
}

// Bins ------------------------------------------------------------------

type BinPosition = Extract<Position, { kind: 'bin' }>;

function binSlots(x: BinPosition, rows: readonly Row[]) {
  const { count, label } = binsOf(x, rows);
  return Array.from({ length: count }, (_, index) => label(index));
}

/** Vega's bin boundaries: the finest round step that keeps to `maxbins`. */
function binsOf(x: BinPosition, rows: readonly Row[]) {
  let min = Infinity;
  let max = -Infinity;
  for (const row of rows) {
    const value = present(x, readNumber(x, row));
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  const span = max - min || Math.abs(min) || 1;
  let step = x.step;
  if (step === undefined) {
    const level = Math.ceil(Math.log10(x.maxbins));
    step = 10 ** (Math.round(Math.log10(span)) - level);
    while (Math.ceil(span / step) > x.maxbins) step *= 10;
    for (const divisor of [5, 2])
      if (span / (step / divisor) <= x.maxbins) step /= divisor;
  }
  const digits = Math.max(0, Math.ceil(-Math.log10(step)) + 1);
  const floor = Math.floor(min / step + 10 ** (-digits - 1)) * step;
  const start = min < floor ? floor - step : floor;
  const count = Math.max(1, Math.round(Math.ceil(max / step) - start / step));
  if (count > mostBins)
    throw new Error(
      `${x.path}.bin.step: ${step} makes ${count} bins. Use a larger step.`
    );
  const size = step;
  function edge(index: number) {
    return formatNumber(start + index * size, {
      maximumFractionDigits: Math.min(100, digits),
    });
  }
  return {
    start,
    step,
    count,
    label: (index: number) =>
      `${edge(index)}${start < 0 ? ' to ' : '–'}${edge(index + 1)}`,
  };
}

// Dates, always in UTC --------------------------------------------------

function readDate({ field, path }: { field: string; path: string }, row: Row) {
  const value = present({ field, path }, row[field] ?? null);
  const date =
    typeof value === 'string'
      ? parseDateTime(isoText(value))
      : typeof value === 'number' || value instanceof Date
        ? parseDateTime(value)
        : null;
  if (date) return date;
  throw new Error(
    `${path}.field: "${field}" holds ${JSON.stringify(value)}, not a date. Use ISO dates, such as "2026-01-31".`
  );
}

/** SQL dates and datetimes as ISO instants; a missing time zone reads as UTC. */
function isoText(value: string) {
  const match =
    /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?) ?(Z|[+-]\d{2}(?::?\d{2})?)?)?)?)?$/.exec(
      value.trim()
    );
  if (!match) return value;
  const [, year, month = '01', day = '01', time = '00:00', zone = 'Z'] = match;
  const offset =
    zone === 'Z'
      ? zone
      : `${zone.slice(0, 3)}:${zone.slice(3).replace(':', '') || '00'}`;
  return `${year}-${month}-${day}T${time}${offset}`;
}

function truncate(date: Date, unit: TimeUnit) {
  const [year, month] = [date.getUTCFullYear(), date.getUTCMonth()];
  switch (unit) {
    case 'year':
      return new Date(Date.UTC(year, 0));
    case 'yearquarter':
      return new Date(Date.UTC(year, month - (month % 3)));
    case 'yearmonth':
      return new Date(Date.UTC(year, month));
    case 'yearmonthdatehours':
      return new Date(Math.floor(date.getTime() / 3_600_000) * 3_600_000);
    default:
      return new Date(Math.floor(date.getTime() / 86_400_000) * 86_400_000);
  }
}

const months = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function dayText(date: Date) {
  return `${months[date.getUTCMonth()]} ${pad(date.getUTCDate())}, ${date.getUTCFullYear()}`;
}

function quarterOf(date: Date) {
  return Math.floor(date.getUTCMonth() / 3) + 1;
}

/** Category names and calendar order, as Vega-Lite writes them. */
const unitLabels: Record<
  TimeUnit,
  { text: (date: Date) => string; order: (date: Date) => number }
> = {
  year: {
    text: date => String(date.getUTCFullYear()),
    order: date => date.getUTCFullYear(),
  },
  yearquarter: {
    text: date => `${date.getUTCFullYear()} Q${quarterOf(date)}`,
    order: date => date.getTime(),
  },
  yearmonth: {
    text: date => `${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`,
    order: date => date.getTime(),
  },
  yearmonthdate: { text: dayText, order: date => date.getTime() },
  yearmonthdatehours: {
    text: date => `${dayText(date)} ${pad(date.getUTCHours())}:00`,
    order: date => date.getTime(),
  },
  quarter: { text: date => `Q${quarterOf(date)}`, order: quarterOf },
  month: {
    text: date => months[date.getUTCMonth()] ?? '',
    order: date => date.getUTCMonth(),
  },
  day: {
    text: date => weekdays[date.getUTCDay()] ?? '',
    order: date => date.getUTCDay(),
  },
  date: {
    text: date => pad(date.getUTCDate()),
    order: date => date.getUTCDate(),
  },
  hours: {
    text: date => `${pad(date.getUTCHours())}:00`,
    order: date => date.getUTCHours(),
  },
};
