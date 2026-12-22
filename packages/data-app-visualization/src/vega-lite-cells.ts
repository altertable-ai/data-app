import type { Channel } from './vega-lite-channel.ts';
import { groupBy, type Row } from './vega-lite-data.ts';
import type { Params } from './vega-lite-report.ts';
import { settingNames } from './vega-lite-settings.ts';
import { runTransforms } from './vega-lite-transform.ts';
import {
  categoriesOf,
  categoryOf,
  entriesOf,
  orderCategories,
  readUnitData,
  textOf,
} from './vega-lite-tuples.ts';
import type { Resolve, UnitView, View } from './vega-lite-view.ts';

// Places views on the page's grid, with the rows and scales of each.

/** A view placed on the page, with the rows each of its layers draws. */
export type Cell = {
  title: string | undefined;
  x: number;
  y: number;
  width: number;
  height: number;
  layers: CellLayer[];
  /** Views with the same name here share the scale. */
  scales: Partial<Record<string, string>>;
  /** Scales an inner view keeps to itself. */
  own: ReadonlySet<string>;
};
export type CellLayer = {
  unit: UnitView;
  rows: readonly Row[];
  /** Measured along the axis at the end. */
  end: boolean;
  /** Layers that keep a scale apart name it here. */
  apart: Partial<Record<string, string>>;
};

const scaled = ['x', 'y', 'color', ...settingNames];

/** Run each view's transforms, and place it beside the others. */
export function placeViews(
  view: View,
  rows: readonly Row[],
  params: Params
): Cell[] {
  let ids = 0;
  return place(view, rows);

  function nextId() {
    ids += 1;
    return String(ids);
  }

  function place(view: View, given: readonly Row[]): Cell[] {
    const rows = runTransforms(view.steps, view.data ?? given, params);
    switch (view.kind) {
      case 'unit': {
        const id = nextId();
        return [
          {
            title: undefined,
            x: 0,
            y: 0,
            width: 1,
            height: 1,
            layers: [{ unit: view, rows, end: false, apart: {} }],
            scales: Object.fromEntries(scaled.map(name => [name, id])),
            own: new Set(),
          },
        ];
      }
      case 'layer':
        return placeLayers(view, rows);
      case 'concat': {
        const parts = view.children.map((child, index) => {
          const cells = place(child, rows);
          const title = view.titles[index];
          return title && cells.length === 1
            ? cells.map(cell => ({ ...cell, title }))
            : cells;
        });
        return arrange(
          share(parts, view.resolve, name => name !== 'x' && name !== 'y'),
          view.columns ?? columnsFor(parts.length)
        );
      }
      case 'facet':
        return placeFacets(view, rows);
    }
  }

  function placeLayers(
    { children, resolve, end }: Extract<View, { kind: 'layer' }>,
    rows: readonly Row[]
  ): Cell[] {
    const cells = children.map(child => {
      const [cell, ...more] = place(child, rows);
      if (!cell || more.length)
        throw new Error(
          `${child.path || 'layer'}: a layer holds marks, not several views.`
        );
      return cell;
    });
    const layers = cells.flatMap((cell, index) =>
      cell.layers.map(layer => ({
        ...layer,
        end: layer.end || children[index] === end,
        apart: Object.fromEntries(
          scaled.flatMap(name => {
            const inner = layer.apart[name] ?? '';
            // Layers with a y axis each say so in `end`.
            if (resolve[name] === 'independent' && name !== 'y')
              return [[name, `${index}/${inner}`]];
            return inner ? [[name, inner]] : [];
          })
        ),
      }))
    );
    const [first] = cells;
    return first ? [{ ...first, layers }] : [];
  }

  function placeFacets(
    {
      row,
      column,
      facet,
      child,
      resolve,
      columns,
    }: Extract<View, { kind: 'facet' }>,
    rows: readonly Row[]
  ): Cell[] {
    const wrapped = facet && split(facet, rows);
    const groups = wrapped ?? crossed(split(row, rows), split(column, rows));
    const cells = share(
      groups.map(({ title, rows }) =>
        place(child, rows).map(cell => ({ ...cell, title }))
      ),
      resolve,
      () => true
    );
    return wrapped
      ? arrange(cells, columns ?? columnsFor(cells.length))
      : cells.flatMap((own, index) =>
          own.map(cell => ({ ...cell, ...groups[index]?.at }))
        );
  }

  /** One group of rows for each category, in order. */
  function split(channel: Channel | undefined, rows: readonly Row[]): Group[] {
    if (!channel?.field) return [{ title: undefined, rows }];
    const data = readUnitData({ ...unplaced, detail: [channel] }, rows, params);
    const groups = groupBy(entriesOf(data, channel), categoryOf);
    const categories = categoriesOf(entriesOf(data, channel));
    return orderCategories([{ data, channel }], categories).map(key => {
      const entry = categories.get(key);
      return {
        title: entry && textOf(entry),
        rows: groups.get(key)?.flatMap(({ tuple }) => tuple.rows) ?? [],
      };
    });
  }

  /** Name one scale for every view that shares it. */
  function share(
    parts: Cell[][],
    resolve: Resolve,
    byDefault: (name: string) => boolean
  ) {
    const id = nextId();
    const shared = new Set(
      scaled.filter(name =>
        resolve[name] ? resolve[name] === 'shared' : byDefault(name)
      )
    );
    return parts.map(cells =>
      cells.map(cell => ({
        ...cell,
        scales: Object.fromEntries(
          scaled.map(name => [
            name,
            shared.has(name) && !cell.own.has(name) ? id : cell.scales[name],
          ])
        ),
        own: new Set([
          ...cell.own,
          ...scaled.filter(name => !shared.has(name)),
        ]),
      }))
    );
  }
}

type Group = {
  title: string | undefined;
  rows: readonly Row[];
  at?: { x: number; y: number };
};

/** The rows that each row and column of a grid have in common. */
function crossed(down: readonly Group[], across: readonly Group[]): Group[] {
  return down.flatMap((first, y) =>
    across.flatMap((second, x) => {
      const kept = new Set(second.rows);
      const rows = first.rows.filter(row => kept.has(row));
      const title =
        [first.title, second.title].filter(Boolean).join(' · ') || undefined;
      return rows.length ? { title, rows, at: { x, y } } : [];
    })
  );
}

/** Reads a facet's channel, which no mark draws. */
const unplaced: UnitView = {
  kind: 'unit',
  mark: 'point',
  options: {},
  channels: {},
  tooltip: undefined,
  detail: [],
  order: [],
};

/** Lay parts out in rows, each as wide and tall as the largest needs. */
function arrange(parts: Cell[][], columns: number): Cell[] {
  const sizes = parts.map(cells => ({
    width: Math.max(1, ...cells.map(cell => cell.x + cell.width)),
    height: Math.max(1, ...cells.map(cell => cell.y + cell.height)),
  }));
  const width = sizes.map(size => size.width).reduce(leastCommon, 1);
  const height = sizes.map(size => size.height).reduce(leastCommon, 1);
  return parts.flatMap((cells, index) => {
    const size = sizes[index] ?? { width: 1, height: 1 };
    const [across, down] = [width / size.width, height / size.height];
    return cells.map(cell => ({
      ...cell,
      x: (index % columns) * width + cell.x * across,
      y: Math.floor(index / columns) * height + cell.y * down,
      width: cell.width * across,
      height: cell.height * down,
    }));
  });
}

function leastCommon(a: number, b: number) {
  let [high, low] = [a, b];
  while (low) [high, low] = [low, high % low];
  return (a * b) / high;
}

function columnsFor(count: number) {
  return count <= 3 ? count : count === 4 ? 2 : 3;
}
