import {
  parseVegaLite,
  parseVegaLiteSpec,
} from '@altertable/data-app-visualization/vega-lite';
import { parse, View } from 'vega';
import { compile, type TopLevelSpec } from 'vega-lite';
import { expect, test } from 'vitest';

type Row = Record<string, unknown>;
type Axis = { scale: string; domain: (string | number)[] };
/** Where a mark starts and ends on x and y, in the data's own terms. */
type Box = [x: number, x2: number, y: number, y2: number];

const plans = ['Pro', 'Free', 'Team'];
const rows: Row[] = Array.from({ length: 60 }, (_, index) => ({
  index,
  day: new Date(Date.UTC(2026, 0, 1 + index * 5, index % 24)).toISOString(),
  plan: plans[(index * 7) % 3],
  region: index % 2 ? 'EU' : 'US',
  site: `s${index % 5}`,
  size: ((index * 37) % 100) + 0.5,
  amount: index % 11 === 0 ? null : ((index * 53) % 400) - 40,
  cost: ((index * 53) % 400) + 1,
  rank: (index * 13) % 17,
  nested: { a: index % 4, 'b.c': index },
}));

function numbers(field: string, more = {}) {
  return {
    field,
    type: 'quantitative',
    ...more,
  };
}
function names(field: string, more = {}) {
  return {
    field,
    type: 'nominal',
    ...more,
  };
}
const months = { field: 'day', timeUnit: 'utcyearmonth', type: 'temporal' };
const total = numbers('cost', { aggregate: 'sum' });
function points(x: object, y: object, transform?: object[]) {
  return {
    ...(transform && { transform }),
    mark: 'point',
    // A color keeps these from being the SDK's own scatter chart.
    encoding: { x, y, color: { value: 'red', condition: never } },
  };
}
const never = { test: 'false', value: 'blue' };

/** Vega's marks, read back from pixels through its own scales. */
async function vegaBoxes(spec: object, axes: { x?: Axis; y?: Axis }) {
  const view = new View(
    parse(
      compile({
        width: 800,
        height: 600,
        ...spec,
        data: { values: rows },
      } as TopLevelSpec).spec
    ),
    { renderer: 'none' }
  );
  await view.runAsync();
  function reader(name: 'x' | 'y') {
    if (!axes[name]) return () => NaN;
    // Vega's types leave out what each kind of scale adds.
    const scale = view.scale(name) as any;
    if (!scale.bandwidth) return (value: number) => Number(scale.invert(value));
    const domain: unknown[] = scale.domain();
    return (value: number) => {
      const middles = domain.map(key =>
        Math.abs(scale(key) + scale.bandwidth() / 2 - value)
      );
      return middles.indexOf(Math.min(...middles));
    };
  }
  const [readX, readY] = [reader('x'), reader('y')];
  const boxes: Box[] = [];
  function span(
    name: 'x' | 'y',
    read: (value: number) => number,
    start: number,
    end: number
  ) {
    const ends =
      axes[name]?.scale === 'band'
        ? [read((start + end) / 2), read((start + end) / 2)]
        : [read(start), read(end)];
    return ends.toSorted((a, b) => a - b) as [number, number];
  }
  function walk(item: any) {
    if (item.marktype && item.role === 'mark')
      for (const mark of item.items)
        if (mark.defined !== false)
          boxes.push([
            ...span('x', readX, mark.x, mark.x2 ?? mark.x + (mark.width ?? 0)),
            ...span('y', readY, mark.y, mark.y2 ?? mark.y + (mark.height ?? 0)),
          ]);
    for (const child of item.items ?? []) walk(child);
  }
  walk((view.scenegraph() as unknown as { root: unknown }).root);
  return boxes;
}

function plotOf(spec: object, data = rows) {
  const parsed = parseVegaLite({ spec, rows: data });
  if (parsed.spec.type !== 'plot') throw new Error('Expected a plot.');
  return { ...parsed.spec, rows: parsed.rows as Row[] };
}

function plotBoxes(marks: Row[], axes: { x?: Axis; y?: Axis }) {
  return marks.flatMap((mark): Box[] => {
    function span(name: 'x' | 'y'): [number, number] {
      const axis = axes[name];
      if (!axis || mark[name] === undefined) return [NaN, NaN];
      const [start, end] = [mark[name], mark[`${name}2`] ?? mark[name]].map(
        value =>
          axis.scale === 'band'
            ? axis.domain.indexOf(value as string)
            : Number(value)
      ) as [number, number];
      return start < end ? [start, end] : [end, start];
    }
    const box: Box = [...span('x'), ...span('y')];
    // A line keeps its gaps; Vega leaves them out.
    return (axes.x && Number.isNaN(box[0]) && mark.path !== undefined) ||
      (axes.y && Number.isNaN(box[2]) && mark.path !== undefined)
      ? []
      : [box];
  });
}

/** Pair each mark with one of Vega's, within a pixel or so. */
function unpaired(ours: Box[], vega: Box[], axes: { x?: Axis; y?: Axis }) {
  const room = (['x', 'y'] as const).flatMap(name => {
    const { scale, domain } = axes[name] ?? { scale: 'band', domain: [] };
    const [first, last] = scale === 'band' ? [0, 1] : domain.map(Number);
    const size = Math.abs(Number(last) - Number(first)) * 0.005;
    return [size, size];
  });
  const left = [...vega];
  const missing = ours.filter(box => {
    const found = left.findIndex(other =>
      box.every(
        (value, side) =>
          Number.isNaN(value) ||
          Math.abs(value - (other[side] ?? NaN)) <= (room[side] ?? 0)
      )
    );
    if (found >= 0) left.splice(found, 1);
    return found < 0;
  });
  return { missing, left };
}

const cost = numbers('cost');
const size = numbers('size');
const index = numbers('index');
const running = {
  window: [{ op: 'sum', field: 'cost', as: 'running' }],
  sort: [{ field: 'index' }],
  groupby: ['plan'],
};

test.each(
  Object.entries({
    'points by time and color': {
      mark: 'point',
      encoding: {
        x: { field: 'day', type: 'temporal', scale: { type: 'utc' } },
        y: cost,
        color: names('plan'),
        size: numbers('rank'),
        shape: names('region'),
      },
    },
    ticks: { mark: 'tick', encoding: { x: cost, y: names('plan') } },
    'stacked rows': {
      mark: 'bar',
      encoding: {
        y: names('site'),
        x: total,
        color: names('plan'),
        detail: names('plan'),
      },
    },
    'stacked rows with losses': {
      mark: 'bar',
      encoding: {
        y: names('site'),
        x: numbers('amount', { aggregate: 'sum' }),
        color: names('plan'),
        detail: names('plan'),
      },
    },
    'stacks in the order of a value': {
      mark: 'bar',
      encoding: {
        y: names('site'),
        x: total,
        color: names('plan'),
        order: { ...total, sort: 'descending' },
      },
    },
    'rows stacked to 100%': {
      mark: 'bar',
      encoding: {
        y: names('site'),
        x: { ...total, stack: 'normalize' },
        color: names('plan'),
      },
    },
    'bins on both axes': {
      mark: 'rect',
      encoding: {
        x: { ...size, bin: true },
        y: { ...cost, bin: { maxbins: 6 } },
        color: { aggregate: 'count' },
      },
    },
    'a log axis': points({ ...cost, scale: { type: 'log' } }, size),
    'a square root axis': points({ ...cost, scale: { type: 'sqrt' } }, size),
    'a symlog axis': points(
      numbers('amount', { scale: { type: 'symlog' } }),
      size
    ),
    'fixed and reversed domains': points(
      { ...size, scale: { domain: [0, 200], reverse: true } },
      { ...cost, scale: { domainMin: -50 } }
    ),
    'error bars': {
      mark: { type: 'errorbar', extent: 'stdev' },
      encoding: { x: names('plan'), y: cost },
    },
    'an error band of quartiles': {
      mark: { type: 'errorband', extent: 'iqr' },
      encoding: { x: months, y: cost },
    },
    'ranges computed in the spec': {
      transform: [{ calculate: 'datum.cost + 20', as: 'high' }],
      mark: 'bar',
      encoding: { y: names('index'), x: cost, x2: { field: 'high' } },
    },
    'a mean over its points': {
      layer: [
        points(size, cost),
        { mark: 'rule', encoding: { y: { ...cost, aggregate: 'mean' } } },
      ],
    },
    'bars beside each other': {
      mark: 'bar',
      encoding: {
        y: names('site'),
        yOffset: names('plan'),
        x: numbers('cost', { aggregate: 'mean' }),
        color: names('plan'),
        detail: names('plan'),
      },
    },
    'quartile lines': {
      mark: 'line',
      encoding: {
        x: months,
        y: { ...cost, aggregate: 'q3' },
        strokeDash: names('plan'),
      },
    },
    'an area between two measures': {
      mark: 'area',
      encoding: {
        x: months,
        y: { ...cost, aggregate: 'min' },
        y2: { field: 'cost', aggregate: 'max' },
      },
    },
    'the row of the highest value': {
      mark: 'point',
      encoding: {
        x: {
          aggregate: { argmax: 'cost' },
          field: 'size',
          type: 'quantitative',
        },
        y: { ...cost, aggregate: 'max' },
        color: names('site'),
      },
    },
    'nested columns': points(numbers('nested.a'), numbers("nested['b.c']")),
    filters: points(size, cost, [
      { filter: { field: 'plan', oneOf: ['Pro', 'Team'] } },
      { filter: 'datum.cost > 100 && datum.region == "EU"' },
      { filter: { not: { field: 'rank', range: [2, 5] } } },
    ]),
    aggregates: points(numbers('mean'), numbers('spread'), [
      {
        aggregate: [
          { op: 'mean', field: 'cost', as: 'mean' },
          { op: 'stdev', field: 'cost', as: 'spread' },
        ],
        groupby: ['site'],
      },
    ]),
    'a joined aggregate': points(size, numbers('difference'), [
      {
        joinaggregate: [{ op: 'mean', field: 'cost', as: 'mean' }],
        groupby: ['plan'],
      },
      { calculate: 'datum.cost - datum.mean', as: 'difference' },
    ]),
    'running totals': {
      transform: [running],
      mark: 'line',
      encoding: { x: index, y: numbers('running'), color: names('plan') },
    },
    'moving averages': points(index, numbers('average'), [
      {
        window: [{ op: 'mean', field: 'cost', as: 'average' }],
        frame: [-3, 3],
        sort: [{ field: 'index' }],
      },
    ]),
    ranks: points(numbers('dense'), numbers('place'), [
      {
        window: [
          { op: 'rank', as: 'place' },
          { op: 'dense_rank', as: 'dense' },
        ],
        sort: [{ field: 'rank', order: 'descending' }],
      },
    ]),
    'folded columns': {
      transform: [{ fold: ['cost', 'size'] }],
      mark: 'line',
      encoding: { x: index, y: numbers('value'), color: names('key') },
    },
    'pivoted rows': points(numbers('Pro'), numbers('Free'), [
      { calculate: 'floor(datum.index / 3)', as: 'group' },
      { pivot: 'plan', value: 'cost', groupby: ['group'] },
    ]),
    'flattened lists': points(numbers('list'), cost, [
      { calculate: '[datum.index, datum.index * 2]', as: 'list' },
      { flatten: ['list'] },
    ]),
    'a stack transform': points(numbers('from'), numbers('to'), [
      {
        stack: 'cost',
        groupby: ['site'],
        sort: [{ field: 'index' }],
        as: ['from', 'to'],
        offset: 'normalize',
      },
    ]),
    'a linear regression': {
      transform: [{ regression: 'cost', on: 'size' }],
      mark: 'line',
      encoding: { x: size, y: cost, color: { value: 'red' } },
    },
    'a loess curve': {
      transform: [{ loess: 'cost', on: 'size' }],
      mark: 'line',
      encoding: { x: size, y: cost },
    },
    quantiles: points(numbers('prob'), numbers('value'), [
      { quantile: 'cost', step: 0.05 },
    ]),
    'a lookup in the spec': points(numbers('seats'), cost, [
      {
        lookup: 'plan',
        from: {
          data: { values: [{ plan: 'Pro', seats: 3 }] },
          key: 'plan',
          fields: ['seats'],
        },
        default: 1,
      },
    ]),
    'a named value': {
      params: [{ name: 'limit', expr: '100 * 2' }],
      ...points(size, cost, [{ filter: 'datum.cost < limit' }]),
    },
  })
)('%s match Vega', async (_, spec) => {
  const { views, rows: marks } = plotOf(spec);
  const axes = views[0] as { x?: Axis; y?: Axis };
  const ours = plotBoxes(marks, axes);
  expect(ours.length).toBeGreaterThan(1);
  expect(unpaired(ours, await vegaBoxes(spec, axes), axes)).toEqual({
    missing: [],
    left: [],
  });
});

test('a box plot reads its quartiles and keeps outliers as points', () => {
  const values = [1, 2, 3, 4, 5, 6, 7, 8, 40];
  const { rows: marks } = plotOf(
    { mark: 'boxplot', encoding: { x: names('k'), y: numbers('v') } },
    values.map(v => ({ k: 'a', v }))
  );
  const named = marks.filter(mark => mark.label !== undefined);
  expect(named.map(({ label, y, y2 }) => [label, y, y2])).toEqual([
    ['a', 3, 7],
    ['a', 40, undefined],
  ]);
  expect(named[0]?.reading).toBe(
    'Upper whisker: 8\nUpper quartile: 7\nMedian: 5\nLower quartile: 3\nLower whisker: 1'
  );
});

test('small multiples share their scales unless the spec sets them apart', () => {
  const spec = {
    mark: 'point',
    encoding: { x: index, y: cost, facet: names('region') },
  };
  function domains(plot: ReturnType<typeof plotOf>) {
    return plot.views.map(view => view.x?.domain);
  }
  const data = [
    { region: 'US', index: 1, cost: 1 },
    { region: 'US', index: 5, cost: 2 },
    { region: 'EU', index: 900, cost: 3 },
  ];
  const shared = plotOf(spec, data);
  expect(shared.views.map(view => view.title)).toEqual(['EU', 'US']);
  expect(domains(shared)).toEqual([
    [0, 1000],
    [0, 1000],
  ]);
  const apart = { ...spec, resolve: { scale: { x: 'independent' } } };
  expect(domains(plotOf(apart, data))).toEqual([
    [0, 1000],
    [0, 5],
  ]);
});

test('rows, columns, repeats and nested views keep their places', () => {
  const inner = { mark: 'point', encoding: { x: index, y: cost } };
  function places(spec: object) {
    return plotOf(spec).views.map(view => [
      view.title,
      view.column,
      view.row,
      view.columnSpan ?? 1,
      view.rowSpan ?? 1,
    ]);
  }
  expect(
    places({
      mark: 'point',
      encoding: {
        ...inner.encoding,
        row: names('region'),
        column: names('plan'),
      },
    })
  ).toEqual([
    ['EU · Free', 0, 0, 1, 1],
    ['EU · Pro', 1, 0, 1, 1],
    ['EU · Team', 2, 0, 1, 1],
    ['US · Free', 0, 1, 1, 1],
    ['US · Pro', 1, 1, 1, 1],
    ['US · Team', 2, 1, 1, 1],
  ]);
  expect(
    places({
      hconcat: [
        { ...inner, title: 'Tall' },
        { vconcat: [inner, { ...inner, title: 'Low' }] },
      ],
    })
  ).toEqual([
    ['Tall', 0, 0, 1, 2],
    [undefined, 1, 0, 1, 1],
    ['Low', 1, 1, 1, 1],
  ]);
  const matrix = plotOf({
    repeat: { row: ['cost', 'size'], column: ['index', 'rank'] },
    spec: {
      mark: 'point',
      encoding: {
        x: numbers('', { field: { repeat: 'column' } }),
        y: numbers('', { field: { repeat: 'row' } }),
      },
    },
  });
  expect(matrix.views.map(view => [view.x?.label, view.y?.label])).toEqual([
    ['index', 'cost'],
    ['rank', 'cost'],
    ['index', 'size'],
    ['rank', 'size'],
  ]);
});

test('labels in a stack sit in the middle of their own part', () => {
  const data = [
    { k: 'a', part: 'x', v: 10 },
    { k: 'a', part: 'y', v: 30 },
  ];
  const { rows: marks } = plotOf(
    {
      encoding: {
        x: names('k'),
        y: { ...numbers('v'), stack: 'zero', bandPosition: 0.5 },
      },
      layer: [
        { mark: 'bar', encoding: { color: names('part') } },
        { mark: 'text', encoding: { detail: names('part'), text: names('v') } },
      ],
    },
    data.toReversed()
  );
  expect(marks.map(({ text, y, y2 }) => [text, y, y2])).toEqual([
    [undefined, 40, 10],
    [undefined, 10, 0],
    ['30', 25, undefined],
    ['10', 5, undefined],
  ]);
});

test('readings use the tooltip the spec writes, with its formats', () => {
  const { rows: marks } = plotOf(
    {
      mark: 'point',
      encoding: {
        x: index,
        y: cost,
        color: names('plan'),
        tooltip: [
          names('site', { title: 'Site' }),
          numbers('cost', { title: 'Cost', format: '$,.2f' }),
          { field: 'day', type: 'temporal', title: 'Day', format: '%d %b' },
        ],
      },
    },
    [{ index: 1, cost: 1234.5, plan: 'Pro', site: 's1', day: '2026-02-03' }]
  );
  expect(marks[0]).toMatchObject({
    label: 's1',
    reading: 'Cost: $1,234.50\nDay: 03 Feb',
    group: 'Pro',
  });
});

test('data cannot smuggle styles, scripts or trackers into a chart', () => {
  const { rows: marks } = plotOf(
    {
      mark: 'point',
      encoding: {
        x: numbers('x'),
        y: numbers('x'),
        color: { field: 'color', type: 'nominal', scale: null },
        href: names('link'),
      },
    },
    [
      { x: 1, color: 'url(https://a.example)', link: 'javascript:alert(1)' },
      { x: 2, color: 'red;background:blue', link: '//a.example' },
      { x: 3, color: '#ff0000', link: 'https://a.example' },
    ]
  );
  expect(marks.map(({ color, href }) => [color, href])).toEqual([
    ['var(--atbl-chart-1)', undefined],
    ['var(--atbl-chart-1)', undefined],
    ['#ff0000', 'https://a.example'],
  ]);
  for (const expression of [
    'datum.constructor.constructor("return 1")()',
    'window.location',
    'datum["__proto__"].polluted = 1',
  ])
    expect(
      () =>
        parseVegaLite({
          spec: points(size, cost, [{ calculate: expression, as: 'x' }]),
          rows,
        }),
      expression
    ).toThrow('transform[0].calculate');
});

test('a spec that cannot be drawn says why, in its own terms', () => {
  const inner = { mark: 'point', encoding: { x: index, y: cost } };
  for (const [spec, message] of [
    [{ ...inner, projection: {} }, 'projection: maps are not supported'],
    [{ ...inner, mark: 'geoshape' }, 'mark: maps are not supported'],
    [
      { ...inner, params: [{ name: 'brush', select: 'interval' }] },
      'params[0].select: selections are not supported',
    ],
    [
      { ...inner, transform: [{ filter: 'datum.cost >' }] },
      'transform[0].filter',
    ],
    [{ ...inner, transform: [{ kde: 'cost' }] }, 'transform[0]'],
    [{ ...inner, mark: 'violin' }, 'mark: "violin" is not a Vega-Lite mark'],
    [
      { hconcat: [inner, { ...inner, encoding: { x: index, z: cost } }] },
      'hconcat[1].encoding.z: this is not a Vega-Lite channel',
    ],
    [
      {
        ...inner,
        encoding: {
          ...inner.encoding,
          fill: names('plan'),
          stroke: names('site'),
        },
      },
      'encoding.stroke: a mark has one color',
    ],
  ] as const)
    expect(() => parseVegaLiteSpec(spec), message).toThrow(message);
  for (const [spec, message] of [
    [
      points({ ...numbers('amount'), scale: { type: 'log' } }, cost),
      'encoding.x.scale.type: a log scale needs values above zero',
    ],
    [
      points(size, cost, [{ filter: 'false' }]),
      'rows: the transforms and filters left nothing to draw',
    ],
    [
      points(numbers('typo'), cost),
      'encoding.x.field: the rows have no column',
    ],
    [
      points(size, cost, [{ filter: { field: 'typo', equal: 1 } }]),
      'the rows have no column named "typo"',
    ],
  ] as const)
    expect(() => parseVegaLite({ spec, rows }), message).toThrow(message);
});

test('a pixel position is not drawn as a category', () => {
  function layered(value: unknown) {
    return {
      encoding: { x: names('plan'), y: cost },
      layer: [{ mark: 'point' }, { mark: 'line', encoding: { x: { value } } }],
    };
  }
  expect(() => parseVegaLiteSpec(layered(5))).toThrow(
    'layer[1].encoding.x.value: positions in pixels'
  );
  expect(() => parseVegaLite({ spec: layered(0), rows })).toThrow(
    'layer[1].encoding.x.value: an axis of categories has no place'
  );
});

test('layers on one axis share its kind of values', () => {
  function layered(x: object, mark: object) {
    return {
      layer: [
        { mark: 'bar', encoding: { x, y: total } },
        { mark: 'rule', encoding: mark },
      ],
    };
  }
  const day = { field: 'day', type: 'temporal' };
  for (const [spec, message] of [
    [
      layered(names('plan'), { y: { datum: 'high' } }),
      'layer[1].encoding.y: layers mix numbers and categories',
    ],
    [
      layered(names('plan'), { y: names('region') }),
      'layer[1].encoding.y: layers mix numbers and categories',
    ],
    [
      layered(day, { x: { datum: '2026-03-01' } }),
      'layer[1].encoding.x: layers mix dates and categories',
    ],
    [
      layered(day, { x: { datum: 3 } }),
      'layer[1].encoding.x: layers mix dates and numbers',
    ],
  ] as const)
    expect(() => parseVegaLite({ spec, rows }), message).toThrow(message);
  // A constant names a category, as in a list of years.
  const { views, rows: marks } = plotOf(
    layered({ field: 'rank', type: 'ordinal' }, { x: { datum: 3 } })
  );
  expect(views[0]?.x?.scale).toBe('band');
  expect(marks.at(-1)).toMatchObject({ x: '3' });
});

test('parts stack whatever their aggregate, as in Vega', () => {
  const data = [
    { plan: 'Free', region: 'EU', amount: 3 },
    { plan: 'Free', region: 'US', amount: 5 },
  ];
  for (const aggregate of ['sum', 'mean', 'max']) {
    const spec = {
      mark: 'bar',
      encoding: {
        x: names('plan'),
        y: { ...numbers('amount'), aggregate },
        color: names('region'),
      },
    };
    const { spec: chart } = parseVegaLite({ spec, rows: data });
    if (chart.type !== 'chart' || !Array.isArray(chart.series))
      throw new Error('Expected a chart.');
    expect(new Set(chart.series.map(series => series.stack)).size).toBe(1);
    expect(chart.series[0]?.stack, aggregate).toBeDefined();
    const { rows: marks } = plotOf(
      { ...spec, transform: [{ filter: 'true' }] },
      data
    );
    expect(
      Math.max(...marks.flatMap(({ y, y2 }) => [Number(y), Number(y2)]))
    ).toBe(8);
  }
});

test('a short format names categories without joining them', () => {
  const { views, rows: marks } = plotOf(
    {
      transform: [{ filter: 'true' }],
      mark: 'bar',
      encoding: {
        x: {
          field: 'month',
          timeUnit: 'yearmonth',
          type: 'ordinal',
          axis: { format: '%b' },
        },
        y: { ...numbers('amount'), aggregate: 'sum' },
      },
    },
    [
      { month: '2025-01-01', amount: 1 },
      { month: '2026-01-01', amount: 2 },
    ]
  );
  const axis = views[0]?.x;
  if (axis?.scale !== 'band') throw new Error('Expected categories.');
  expect(axis?.ticks?.map(tick => tick.label)).toEqual(['Jan', 'Jan']);
  expect(marks.map(mark => mark.x)).toEqual(axis?.domain);
  expect(new Set(axis?.domain).size).toBe(2);
});

test('a constant in a layer replaces the column it would inherit', () => {
  const { rows: marks } = plotOf(
    {
      encoding: { x: numbers('x'), y: numbers('x') },
      layer: [
        { mark: 'point' },
        { mark: 'rule', encoding: { x: null, y: { datum: 25 } } },
      ],
    },
    [{ x: 1 }, { x: 2 }]
  );
  const rule = marks.filter(mark => mark.layer === '0.1');
  expect(new Set(rule.map(mark => mark.y))).toEqual(new Set([25]));
});

test('log scales spread sizes and colors evenly, and need values above zero', () => {
  const scale = { type: 'log' };
  function spec(field: string) {
    return {
      mark: 'point',
      encoding: {
        x: numbers('x'),
        y: numbers('x'),
        size: { ...numbers(field), scale },
        color: { ...numbers(field), scale },
      },
    };
  }
  const data = [1, 10, 100].map((amount, x) => ({ x, amount, none: 0 }));
  const { rows: marks, keys } = plotOf(spec('amount'), data);
  const [small, middle, large] = marks.map(mark => Number(mark.size) ** 2);
  expect(middle! / large!).toBeCloseTo(0.5, 1);
  expect(small).toBeLessThan(middle!);
  expect(
    marks.map(mark => Number(/ (\d+)%/.exec(String(mark.color))?.[1]))
  ).toEqual([10, 55, 100]);
  const sizes = keys?.find(key => key.items)?.items;
  expect(sizes?.map(item => item.label)).not.toContain('0');
  expect(() => plotOf(spec('none'), data)).toThrow('values above zero');
});

test('small multiples say which settings they leave out', () => {
  const spec = {
    mark: 'bar',
    encoding: {
      x: names('plan'),
      y: numbers('amount'),
      facet: { ...names('region'), header: { title: 'Region' } },
    },
  };
  expect(parseVegaLiteSpec(spec).ignored).toEqual([
    'encoding.facet.header.title',
  ]);
  expect(() =>
    parseVegaLiteSpec({
      ...spec,
      encoding: { ...spec.encoding, facet: { ...names('region'), columns: 0 } },
    })
  ).toThrow('encoding.facet.columns: expected a whole number of columns.');
});

test('a fixed domain keeps colors and sizes on their range', () => {
  const scale = { domain: [0, 100] };
  const { rows: marks, keys } = plotOf(
    {
      mark: 'point',
      encoding: {
        x: numbers('x'),
        y: numbers('x'),
        color: { ...numbers('x'), scale },
        size: { ...numbers('x'), scale },
      },
    },
    [{ x: 0 }, { x: 25 }, { x: 100 }]
  );
  expect(
    marks.map(mark => Number(/ (\d+)%/.exec(String(mark.color))?.[1]))
  ).toEqual([10, 33, 100]);
  expect(Number(marks[1]?.size)).toBeCloseTo(Number(marks[2]?.size) / 2);
  expect(keys?.map(key => key.ramp?.high ?? key.items?.length)).toEqual([
    '100',
    2,
  ]);
});

test('views side by side keep numbers and categories on scales of their own', () => {
  const { rows: marks, keys } = plotOf({
    hconcat: [
      {
        mark: 'rect',
        encoding: {
          x: names('plan'),
          y: names('region'),
          color: { ...numbers('amount'), aggregate: 'sum' },
        },
      },
      {
        mark: 'bar',
        encoding: {
          x: names('plan'),
          y: { ...numbers('amount'), aggregate: 'sum' },
          color: names('region'),
        },
      },
    ],
  });
  expect(keys?.map(key => (key.ramp ? 'ramp' : 'items'))).toEqual([
    'ramp',
    'items',
  ]);
  for (const mark of marks)
    expect(mark.color).toMatch(
      mark.layer === '0.0' ? /^color-mix/ : /^var\(--atbl-chart-\d\)$/
    );
});

test('sizes for dates spread over the dates, not since 1970', () => {
  const { rows: marks, keys } = plotOf(
    {
      mark: 'point',
      encoding: {
        x: numbers('x'),
        y: numbers('x'),
        size: { field: 'day', type: 'temporal' },
      },
    },
    [
      { x: 1, day: '2026-01-01' },
      { x: 2, day: '2026-03-01' },
    ]
  );
  const [first, last] = marks.map(mark => Number(mark.size));
  expect(first).toBeLessThan(last! / 4);
  expect(keys?.[0]?.items?.map(item => item.label)).toContain('Feb 1, 2026');
});

test('a stack along the axis marks stand on draws as a plot', () => {
  const { spec } = parseVegaLite({
    spec: {
      mark: 'area',
      encoding: {
        x: { ...numbers('x'), stack: 'center' },
        y: numbers('amount'),
      },
    },
    rows: [
      { x: 1, amount: 2 },
      { x: 2, amount: 3 },
    ],
  });
  expect(spec.type).toBe('plot');
});

test('marks that summarize rows say they cannot sort by a column', () => {
  expect(() =>
    parseVegaLiteSpec({
      mark: 'boxplot',
      encoding: {
        x: { ...names('plan'), sort: { field: 'amount', op: 'sum' } },
        y: numbers('amount'),
      },
    })
  ).toThrow('encoding.x.sort.field: "boxplot" marks summarize their rows.');
});
