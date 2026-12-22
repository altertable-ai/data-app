import { formatMetric, formatNumber } from '@altertable/data-app/format';

import {
  categoryText,
  compareValues,
  dateIn,
  numberIn,
  requireColumns,
  type Field,
  type Row,
} from './vega-lite-data.ts';
import { dateText, truncate, unitLabel } from './vega-lite-dates.ts';
import type {
  Discrete,
  Layer,
  Measure,
  Plan,
  Position,
} from './vega-lite-plan.ts';
import { binEdges, measure as reduce } from './vega-lite-transform.ts';

/** One place on an axis: the value to draw, and what orders it. */
type Slot = { label: string | number; order: unknown };
type Shaped = { spec: object; rows: Row[] };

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
  switch (plan.kind) {
    case 'chart':
      requireColumns(
        [
          plan.x.field,
          ...plan.layers.flatMap(({ y, color }) => [y.field, color?.field]),
        ],
        rows
      );
      break;
    case 'heatmap':
      requireColumns([plan.x.field, plan.y.field, plan.value.field], rows);
      break;
    case 'scatter':
      requireColumns(
        [plan.x.field, plan.y.field, plan.label, plan.group?.field],
        rows
      );
      break;
    default:
      requireColumns([plan.label.field, plan.value.field], rows);
  }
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
      let id = String(name ?? layer.name ?? layer.y.field?.name ?? 'count');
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
        `${measure.path}: "${measure.field?.name}" has missing values. Filter them in SQL.`
      );
    return value;
  }
  const groupOf = group && discreteReader(group);
  const points = rows.map((row, index) => ({
    id: String(index),
    label:
      label === undefined
        ? `Row ${index + 1}`
        : categoryText(label.read(row) ?? null),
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
    Map<string | number | undefined, Row[]>
  >();
  for (const row of rows) {
    const slot = slotOf(row).label;
    const series = seriesOf?.(row).label;
    let group = groups.get(slot);
    if (!group) groups.set(slot, (group = new Map()));
    const list = group.get(series);
    if (list) list.push(row);
    else group.set(series, [row]);
  }
  const reduced: Groups = new Map();
  for (const [slot, group] of groups) {
    const values = new Map<string | number | undefined, number | null>();
    for (const [series, list] of group) {
      if (!measure.aggregate && list.length > 1)
        throw new Error(
          `${measure.path}: several rows share a mark for "${measure.field?.name}", such as at "${slot}". Add an aggregate, or group in SQL.`
        );
      const { aggregate: op, field } = measure;
      const [first = {}] = list;
      values.set(
        series,
        op
          ? (reduce({ op, field }, list) as number | null)
          : readNumber(measure, first)
      );
    }
    reduced.set(slot, values);
  }
  return reduced;
}

function readNumber({ field }: { field: Field | undefined }, row: Row) {
  return field ? numberIn(field, row) : null;
}

// Places ----------------------------------------------------------------

function positionReader(x: Position, rows: readonly Row[]): SlotReader {
  if (x.kind === 'discrete') return discreteReader(x);
  if (x.kind === 'time')
    return row => {
      const date = present(x, dateIn(x.field, row));
      const start = x.unit ? truncate(date, x.unit) : date;
      return { label: dateText(start), order: start.getTime() };
    };
  if (x.kind === 'number')
    return row => {
      const value = present(x, readNumber(x, row));
      return { label: value, order: value };
    };
  const bins = binsOf(x, rows);
  return row => {
    const index = bins.indexOf(present(x, readNumber(x, row)));
    return { label: bins.label(index), order: index };
  };
}

function present<T>(
  { field, path }: { field: Field; path: string },
  value: T | null
): T {
  if (value === null)
    throw new Error(
      `${path}.field: "${field.name}" has missing values. Filter them in SQL.`
    );
  return value;
}

function discreteReader({ field, path, unit }: Discrete): SlotReader {
  if (!unit)
    return row => {
      const value = field.read(row) ?? null;
      return { label: categoryText(value), order: value };
    };
  const write = unitLabel(unit);
  return row => {
    const start = truncate(present({ field, path }, dateIn(field, row)), unit);
    return { label: write(start), order: start.getTime() };
  };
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
          compareValues(slots.get(a), slots.get(b)) * (sort.descending ? -1 : 1)
      );
    case 'list': {
      const places = new Map(
        sort.values.map((value, index) => [categoryText(value), index])
      );
      function place(label: string | number) {
        return places.get(String(label)) ?? Infinity;
      }
      return labels.toSorted((a, b) => compareValues(place(a), place(b)));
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
        (a, b) => compareValues(total(a), total(b)) * (sort.descending ? -1 : 1)
      );
    }
  }
}

// Bins ------------------------------------------------------------------

type BinPosition = Extract<Position, { kind: 'bin' }>;

function binSlots(x: BinPosition, rows: readonly Row[]) {
  const { count, label } = binsOf(x, rows);
  return Array.from({ length: count }, (_, index) => label(index));
}

function binsOf(x: BinPosition, rows: readonly Row[]) {
  // A missing value would silently leave a row out of every bar.
  for (const row of rows) present(x, readNumber(x, row));
  const { start, step, count, indexOf } = binEdges(x, x.field, rows);
  const digits = Math.min(100, Math.max(0, Math.ceil(-Math.log10(step)) + 1));
  function edge(index: number) {
    return formatNumber(start + index * step, {
      maximumFractionDigits: digits,
    });
  }
  return {
    count,
    indexOf,
    label: (index: number) =>
      `${edge(index)}${start < 0 ? ' to ' : '–'}${edge(index + 1)}`,
  };
}
