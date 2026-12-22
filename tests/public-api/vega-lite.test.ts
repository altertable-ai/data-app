import {
  parseVegaLite,
  parseVegaLiteSpec,
} from '@altertable/data-app-visualization/vega-lite';
import { parse, View } from 'vega';
import { compile, type TopLevelSpec } from 'vega-lite';
import { expect, test } from 'vitest';

type Row = Record<string, unknown>;

const plans = ['Pro', 'Free', 'Team'];
const orders: Row[] = Array.from({ length: 60 }, (_, index) => ({
  day: new Date(Date.UTC(2026, 0, 1 + index * 5, index % 24))
    .toISOString()
    .slice(0, 19)
    .replace('T', ' '),
  plan: plans[(index * 7) % 3],
  region: index % 2 ? 'EU' : 'US',
  size: ((index * 37) % 100) + 0.5,
  amount: index % 11 === 0 ? null : ((index * 53) % 400) - 40,
}));
const month = { field: 'day', timeUnit: 'utcyearmonth' };
const total = { field: 'amount', aggregate: 'sum' };

/** Vega's own result: the drawn marks' data, and the order of a category axis. */
async function vega(spec: object, rows: Row[], axis = 'x') {
  const view = new View(
    parse(
      compile({
        ...spec,
        data: {
          // Read bare datetimes as UTC, as the SDK does.
          values: rows.map(row => ({
            ...row,
            ...(typeof row.day === 'string' && {
              day: `${row.day.replace(' ', 'T')}Z`,
            }),
          })),
        },
      } as TopLevelSpec).spec
    ),
    { renderer: 'none' }
  );
  await view.runAsync();
  const marks: Row[] = [];
  function walk(item: any) {
    if (item.marktype && item.role === 'mark')
      for (const mark of item.items) marks.push(mark.datum);
    for (const child of item.items ?? []) walk(child);
  }
  walk((view.scenegraph() as unknown as { root: unknown }).root);
  return { marks, domain: view.scale(axis).domain() as unknown[] };
}

/** Every drawn value as "place / series = value", without order or gaps. */
function chartValues({ spec, rows }: ReturnType<typeof parseVegaLite>) {
  if (spec.type !== 'chart') throw new Error('Expected a chart.');
  if (!Array.isArray(spec.series)) throw new Error('Expected a list.');
  return spec.series
    .flatMap(series =>
      (rows as Row[]).flatMap(row => {
        const value = row[series.value];
        return typeof value === 'number'
          ? [`${String(row.x)} / ${series.label} = ${value.toFixed(6)}`]
          : [];
      })
    )
    .toSorted();
}

function vegaValues(
  marks: Row[],
  place: (datum: Row) => string,
  value: string,
  series: (datum: Row) => string
) {
  return marks
    .filter(datum => typeof datum[value] === 'number')
    .map(
      datum =>
        `${place(datum)} / ${series(datum)} = ${(datum[value] as number).toFixed(6)}`
    )
    .toSorted();
}

test.each(['sum', 'mean', 'median', 'min', 'max', 'count'])(
  'a %s over months matches Vega for every series',
  async aggregate => {
    const spec = {
      mark: 'bar',
      encoding: {
        x: month,
        y: { field: 'amount', aggregate, type: 'quantitative', stack: null },
        color: { field: 'plan' },
      },
    };
    const { marks } = await vega(spec, orders);
    const expected = vegaValues(
      marks,
      datum =>
        new Date(datum.utcyearmonth_day as number).toISOString().slice(0, 10),
      aggregate === 'count' ? '__count' : `${aggregate}_amount`,
      datum => String(datum.plan)
    );
    expect(expected.length).toBeGreaterThan(20);
    expect(chartValues(parseVegaLite({ spec, rows: orders }))).toEqual(
      expected
    );
  }
);

test('categories follow the order Vega gives them', async () => {
  // Vega drops a category without a total; the SDK shows it as a gap.
  const rows = [
    ...orders.filter(row => row.amount !== null),
    { ...orders[1], plan: null },
    { ...orders[2], plan: 'free' },
  ];
  for (const [name, x] of Object.entries({
    default: { field: 'plan' },
    descending: { field: 'plan', sort: 'descending' },
    'row order': { field: 'plan', sort: null },
    'partial list': { field: 'plan', sort: ['Team', 'Pro'] },
    'by value': { field: 'plan', sort: '-y' },
    numbers: { field: 'size', type: 'ordinal' },
    months: { field: 'day', timeUnit: 'utcmonth', type: 'ordinal' },
    weekdays: { field: 'day', timeUnit: 'utcday', type: 'ordinal' },
    hours: { field: 'day', timeUnit: 'utchours', type: 'ordinal' },
    quarters: { field: 'day', timeUnit: 'utcyearquarter', type: 'ordinal' },
  })) {
    const spec = { mark: 'bar', encoding: { x, y: total } };
    const { domain } = await vega(spec, rows);
    const parsed = parseVegaLite({ spec, rows });
    const places = (parsed.rows as Row[]).map(row => row.x);
    expect(places, name).toHaveLength(domain.length);
    if (!('timeUnit' in x)) expect(places, name).toEqual(domain.map(String));
    // A chart puts whole quarters on a time axis.
    if (name === 'quarters') continue;
    // A transform makes it a plot, which shares the order.
    const plot = parseVegaLite({
      spec: { ...spec, transform: [{ filter: 'true' }] },
      rows,
    });
    expect(plot.spec, name).toMatchObject({
      views: [{ x: { domain: places } }],
    });
  }
  // At midday, since Vega compares listed weekdays in local time.
  const midday = orders.map(row => ({
    ...row,
    day: `${String(row.day).slice(0, 10)} 12:00:00`,
    amount: 1,
  }));
  const listed = {
    mark: 'bar',
    encoding: {
      x: {
        field: 'day',
        timeUnit: 'utcday',
        type: 'ordinal',
        sort: ['monday', 'tue'],
      },
      y: total,
    },
  };
  const { domain } = await vega(listed, midday);
  expect(
    (parseVegaLite({ spec: listed, rows: midday }).rows as Row[]).map(
      row => row.x
    )
  ).toEqual(domain.map(day => new Date(Number(day)).toUTCString().slice(0, 3)));
  // Without an aggregate, Vega orders by the smallest value; stacks by their sum.
  const pairs = [
    { a: 'x', b: 'p', v: 9 },
    { a: 'x', b: 'q', v: 1 },
    { a: 'y', b: 'p', v: 4 },
    { a: 'y', b: 'q', v: 3 },
  ];
  for (const stack of [undefined, null]) {
    const spec = {
      mark: 'bar',
      encoding: {
        x: { field: 'a', sort: '-y' },
        y: { field: 'v', type: 'quantitative', stack },
        color: { field: 'b' },
      },
    };
    const { domain } = await vega(spec, pairs);
    expect(
      (parseVegaLite({ spec, rows: pairs }).rows as Row[]).map(row => row.x)
    ).toEqual(domain);
  }
});

test('calendar units read as Vega labels them, in calendar order', () => {
  const rows = [
    { day: '2026-08-13 14:30:00', v: 1 },
    { day: '2025-01-04 05:00:00+00', v: 2 },
  ];
  for (const [timeUnit, expected] of Object.entries({
    quarter: ['Q1', 'Q3'],
    month: ['Jan', 'Aug'],
    day: ['Thu', 'Sat'],
    date: ['04', '13'],
    hours: ['05:00', '14:00'],
    yearquarter: ['2025 Q1', '2026 Q3'],
    yearmonth: ['Jan 2025', 'Aug 2026'],
    yearmonthdate: ['Jan 04, 2025', 'Aug 13, 2026'],
    yearmonthdatehours: ['Jan 04, 2025 05:00', 'Aug 13, 2026 14:00'],
  })) {
    const { spec } = parseVegaLite({
      spec: {
        mark: 'rect',
        encoding: {
          x: { field: 'day', timeUnit, type: 'ordinal' },
          y: { field: 'v', type: 'ordinal' },
          color: { aggregate: 'count' },
        },
      },
      rows,
    });
    expect(spec).toMatchObject({ xOrder: expected });
  }
});

test('histograms use the bins Vega chooses and keep the empty ones', async () => {
  const samples = [
    [0.5, 3, 7.25, 99],
    [-12, 0, 5, 31],
    [1000, 1003, 1007],
    [0.001, 0.0042, 0.0099],
    [5],
    [0, 10, 20, 100],
  ].map(values => values.map(value => ({ value })));
  for (const rows of samples)
    for (const bin of [true, { maxbins: 5 }, { maxbins: 30 }, { step: 25 }]) {
      const spec = {
        mark: 'bar',
        encoding: {
          x: { field: 'value', bin },
          y: { aggregate: 'count' },
        },
      };
      const { marks } = await vega(spec, rows);
      const drawn = (parseVegaLite({ spec, rows }).rows as Row[]).filter(
        row => row.v0_0
      );
      const name = `${JSON.stringify(rows)} ${JSON.stringify(bin)}`;
      expect(
        drawn.map(row => row.v0_0),
        name
      ).toEqual(
        marks
          .toSorted((a, b) => startOf(a) - startOf(b))
          .map(datum => datum.__count)
      );
      expect(
        drawn.map(row =>
          Number(
            String(row.x)
              .split(/ to |–/)[0]
              ?.replaceAll(',', '')
          )
        ),
        name
      ).toEqual(
        marks
          .map(startOf)
          .toSorted((a, b) => a - b)
          .map(value => Number(value.toPrecision(12)))
      );
    }
  function startOf(datum: Row) {
    const key = Object.keys(datum).find(
      name => name.startsWith('bin_') && !/_(?:end|range)$/.test(name)
    );
    return datum[key ?? ''] as number;
  }
  const { rows } = parseVegaLite({
    spec: {
      mark: 'bar',
      encoding: { x: { field: 'value', bin: true }, y: { aggregate: 'count' } },
    },
    rows: samples[5],
  });
  expect(rows).toHaveLength(10);
  expect(rows).toContainEqual({ x: '50–60', v0_0: 0 });
});

test('pies, horizontal bars and heatmaps total each category as Vega does', async () => {
  const label = { field: 'plan', type: 'nominal' };
  const value = { field: 'size', aggregate: 'sum', type: 'quantitative' };
  const pie = { mark: 'arc', encoding: { color: label, theta: value } };
  const ranking = {
    mark: 'bar',
    encoding: { y: { ...label, sort: '-x' }, x: value },
  };
  for (const [spec, axis, name, total] of [
    [pie, 'color', 'label', 'value'],
    [ranking, 'y', 'x', 'v0_0'],
  ] as const) {
    const { marks, domain } = await vega(spec, orders, axis);
    expect(parseVegaLite({ spec, rows: orders }).rows).toEqual(
      domain.map(plan => ({
        [name]: plan,
        [total]: marks.find(datum => datum.plan === plan)?.sum_size,
      }))
    );
  }
  expect(parseVegaLite({ spec: ranking, rows: orders }).spec).toMatchObject({
    type: 'chart',
    orientation: 'horizontal',
    series: [{ label: 'Sum of size', mark: 'bar' }],
  });
  // A color stacks the rows, and an offset sets them side by side.
  const split = { ...ranking.encoding, color: { field: 'region' } };
  for (const [encoding, stack] of [
    [split, 'stack-0'],
    [{ ...split, yOffset: { field: 'region' } }, undefined],
  ] as const) {
    const { spec, rows } = parseVegaLite({
      spec: { mark: 'bar', encoding },
      rows: orders,
    });
    const { marks, domain } = await vega(
      { mark: 'bar', encoding },
      orders,
      'y'
    );
    const { series } = spec as {
      series: { label: string; value: string; stack?: string }[];
    };
    expect(spec).toMatchObject({ orientation: 'horizontal' });
    expect(rows.map(row => (row as Row).x)).toEqual(domain);
    expect(series.map(item => item.stack)).toEqual(series.map(() => stack));
    for (const { plan, region, sum_size } of marks) {
      const value = series.find(item => item.label === region)?.value ?? '';
      expect(rows).toContainEqual(
        expect.objectContaining({ x: plan, [value]: sum_size })
      );
    }
  }
  // Coloring each row by its own name adds nothing to the names beside them.
  const repeated = {
    ...ranking,
    encoding: { ...ranking.encoding, color: label },
  };
  expect(parseVegaLiteSpec(repeated).ignored).toEqual(['encoding.color']);
  expect(parseVegaLite({ spec: repeated, rows: orders }).spec).toMatchObject({
    series: [{ label: 'Sum of size' }],
  });
  const heatmap = {
    mark: 'rect',
    encoding: { x: label, y: { field: 'region' }, color: value },
  };
  const { marks } = await vega(heatmap, orders);
  const cells = parseVegaLite({ spec: heatmap, rows: orders }).rows;
  expect(cells).toHaveLength(6);
  expect(cells).toEqual(
    expect.arrayContaining(
      marks.map(datum => ({
        x: datum.plan,
        y: datum.region,
        value: datum.sum_size,
      }))
    )
  );
});

test('layers share an axis, name their series and keep reference lines', () => {
  const rows = [
    { day: '2026-01-02', revenue: 1200, rate: 0.2 },
    { day: '2026-01-01', revenue: 1000, rate: 0.1 },
  ];
  const { spec, rows: shaped } = parseVegaLite({
    spec: {
      encoding: { x: { field: 'day', type: 'temporal' } },
      layer: [
        {
          mark: 'bar',
          encoding: {
            y: {
              field: 'revenue',
              type: 'quantitative',
              axis: { format: '$,.0f' },
            },
            color: { datum: 'Revenue' },
          },
        },
        {
          mark: 'line',
          encoding: {
            y: { field: 'rate', type: 'quantitative', axis: { format: '.1%' } },
          },
        },
        { mark: 'rule', encoding: { x: null, y: { datum: 1100 } } },
      ],
      resolve: { scale: { y: 'independent' } },
    },
    rows,
  });
  expect(spec).toMatchObject({
    series: [
      {
        id: 'Revenue',
        mark: 'bar',
        valueFormat: { kind: 'currency', currency: 'USD' },
      },
      {
        id: 'rate',
        mark: 'line',
        axis: 'end',
        valueFormat: { kind: 'ratio', maximumFractionDigits: 1 },
      },
    ],
    references: [{ value: 1100, label: '$1,100' }],
  });
  expect(shaped).toEqual([
    { x: '2026-01-01', v0_0: 1000, v1_0: 0.1 },
    { x: '2026-01-02', v0_0: 1200, v1_0: 0.2 },
  ]);
});

test('a y title names the axis unless a legend already shows it', () => {
  const rows = [
    { month: '2026-01-01', plan: 'Pro', signups: 3, rate: 0.1 },
    { month: '2026-01-01', plan: 'Free', signups: 9, rate: 0.2 },
  ];
  const x = { field: 'month', type: 'temporal' };
  const color = { field: 'plan' };
  function y(field: string, title?: object) {
    return { field, type: 'quantitative', ...title };
  }
  const titled = {
    mark: 'bar',
    encoding: { x, y: y('signups', { title: 'Signups' }), color },
  };
  expect(parseVegaLiteSpec(titled).ignored).toEqual([]);
  expect(parseVegaLite({ spec: titled, rows }).spec).toMatchObject({
    yLabel: 'Signups',
    series: [{ label: 'Free' }, { label: 'Pro' }],
  });
  const layered = {
    encoding: { x },
    layer: [
      {
        mark: 'bar',
        encoding: { y: y('signups', { axis: { title: 'Signups' } }), color },
      },
      {
        mark: 'bar',
        encoding: { y: y('rate', { title: 'Conversion' }), color },
      },
    ],
  };
  expect(parseVegaLite({ spec: layered, rows }).spec).toMatchObject({
    yLabel: 'Signups, Conversion',
  });
  expect(
    parseVegaLite({
      spec: { ...layered, resolve: { scale: { y: 'independent' } } },
      rows,
    }).spec
  ).toMatchObject({ yLabel: { start: 'Signups', end: 'Conversion' } });
  // Both axes are named together, so one title brings in the other's default.
  const [bars, rates] = layered.layer;
  expect(
    parseVegaLite({
      spec: {
        ...layered,
        layer: [{ ...bars, encoding: { y: y('signups'), color } }, rates],
        resolve: { scale: { y: 'independent' } },
      },
      rows,
    }).spec
  ).toMatchObject({ yLabel: { start: 'signups', end: 'Conversion' } });
  // A lone series has no legend, so its axis carries the title.
  const lone = parseVegaLite({
    spec: { ...titled, encoding: { x, y: titled.encoding.y } },
    rows: rows.slice(1),
  }).spec;
  expect(lone).toMatchObject({
    yLabel: 'Signups',
    series: [{ label: 'Signups' }],
  });
});

test('x titles name the axis, and nothing a spec sets is dropped unlisted', () => {
  const rows = [{ day: '2026-01-01', plan: 'Pro', size: 'S', n: 3 }];
  const title = { axis: { title: 'Signup month', format: '%b %Y' } };
  const x = { field: 'day', type: 'temporal', ...title };
  const y = { field: 'n', type: 'quantitative' };
  const color = { field: 'plan', legend: { title: 'Plan', format: 'x' } };
  const line = { mark: 'line', encoding: { x, y, color } };
  expect(parseVegaLite({ spec: line, rows }).spec).toMatchObject({
    xLabel: 'Signup month',
  });
  expect(parseVegaLiteSpec(line).ignored.toSorted()).toEqual([
    'encoding.color.legend.format',
    'encoding.color.legend.title',
    'encoding.x.axis.format',
  ]);
  // Layers inherit one title, and name a shared axis together otherwise.
  const layers = {
    encoding: { x, y },
    layer: [
      { mark: 'bar' },
      { mark: 'line', encoding: { x: { axis: { title: 'Month' } } } },
    ],
  };
  expect(parseVegaLite({ spec: layers, rows }).spec).toMatchObject({
    xLabel: 'Signup month, Month',
  });
  const heatmap = {
    mark: 'rect',
    encoding: {
      x: { field: 'plan', title: 'Plan' },
      y: { field: 'size', title: 'Team size' },
      color: y,
    },
  };
  expect(parseVegaLite({ spec: heatmap, rows }).spec).toMatchObject({
    xLabel: 'Plan',
    yLabel: 'Team size',
  });
  expect(parseVegaLiteSpec(heatmap).ignored).toEqual([]);
  const points = {
    mark: 'point',
    encoding: { x: y, y, tooltip: [{ field: 'plan' }, { field: 'size' }] },
  };
  // A scatter names its points; a longer tooltip needs a plot to show it all.
  expect(parseVegaLiteSpec(points).ignored).toEqual([]);
  expect(parseVegaLite({ spec: points, rows }).spec.type).toBe('plot');
});

test('a color field groups points in the order Vega gives its legend', async () => {
  const x = { field: 'size', type: 'quantitative' };
  const y = { field: 'amount', type: 'quantitative' };
  const rows = [
    { size: 1, amount: 2, plan: 'Pro' },
    { size: 3, amount: 4, plan: 'Free' },
    { size: 5, amount: 6, plan: 'Pro' },
  ];
  for (const sort of [undefined, ['Pro', 'Free']]) {
    const spec = {
      mark: 'point',
      encoding: { x, y, color: { field: 'plan', type: 'nominal', sort } },
    };
    const shaped = parseVegaLite({ spec, rows });
    const { domain } = await vega(spec, rows, 'color');
    expect(shaped.spec).toMatchObject({ type: 'scatter', group: 'group' });
    expect([...new Set(shaped.rows.map(row => (row as Row).group))]).toEqual(
      domain
    );
    expect(shaped.rows).toContainEqual({
      id: '1',
      label: 'Row 2',
      x: 3,
      y: 4,
      group: 'Free',
    });
  }
});

test('missing values leave gaps in lines and bars and fill stacked areas', () => {
  const rows = [
    { x: 1, k: 'a', v: 1 },
    { x: 2, k: 'a', v: 2 },
    { x: 2, k: 'b', v: 3 },
    { x: 3, k: 'b', v: 4 },
  ];
  function values(mark: string) {
    return parseVegaLite({
      spec: {
        mark,
        encoding: {
          x: { field: 'x', type: mark === 'bar' ? 'ordinal' : 'quantitative' },
          y: { field: 'v', type: 'quantitative' },
          color: { field: 'k' },
        },
      },
      rows,
    }).rows.map((row: Row) => [row.v0_0, row.v0_1]);
  }
  const gaps = [
    [1, null],
    [2, 3],
    [null, 4],
  ];
  expect(values('line')).toEqual(gaps);
  expect(values('bar')).toEqual(gaps);
  expect(values('area')).toEqual([
    [1, 0],
    [2, 3],
    [0, 4],
  ]);
  expect(() =>
    parseVegaLite({
      spec: {
        mark: 'line',
        encoding: {
          x: { field: 'x', type: 'quantitative' },
          y: { field: 'v', type: 'quantitative' },
          color: { field: 'k' },
        },
      },
      rows: [rows[0], rows[2], { x: 3, k: 'a', v: 5 }, { x: 4, k: 'b', v: 1 }],
    })
  ).toThrow('encoding.y: "a" has no two neighboring values');
});

test('a spec is checked before the query and names the styling it leaves out', () => {
  const spec = {
    $schema: 'https://vega.github.io/schema/vega-lite/v6.json',
    title: 'Revenue',
    width: 400,
    data: { name: 'rows' },
    mark: { type: 'line', color: 'teal', tooltip: true },
    encoding: {
      x: { field: 'day', type: 'temporal', axis: { labelAngle: 45 } },
      y: {
        field: 'amount',
        type: 'quantitative',
        scale: { zero: false },
        axis: { format: '.2e' },
      },
      color: {
        field: 'plan',
        scale: { domain: ['Pro', 'Free'], range: ['red', 'blue'] },
      },
      opacity: { value: 0.5 },
    },
  };
  const saved = parseVegaLiteSpec(spec);
  expect(saved.spec).toEqual(spec);
  expect(saved.ignored.toSorted()).toEqual([
    'encoding.color.scale.range',
    'encoding.opacity',
    'encoding.x.axis.labelAngle',
    'encoding.y.axis.format',
    'encoding.y.scale.zero',
    'mark.color',
    'mark.tooltip',
    'title',
    'width',
  ]);
  expect(parseVegaLiteSpec(JSON.parse(JSON.stringify(saved.spec)))).toEqual(
    saved
  );
});

test('unsupported features are declined with a path and a way out', () => {
  const x = { field: 'plan' };
  const y = { field: 'amount', type: 'quantitative' };
  const bar = { mark: 'bar', encoding: { x, y } };
  for (const [spec, message] of [
    [{ ...bar, data: { url: 'a.csv' } }, 'data.url: data comes from the host'],
    [{ ...bar, data: { values: [] } }, 'data.values: data comes from'],
    [
      { $schema: 'https://vega.github.io/schema/vega/v6.json', marks: [] },
      '$schema: this is a Vega spec',
    ],
    [
      { ...bar, encoding: { x, y: { ...y, aggregate: 'mode' } } },
      'encoding.y.aggregate: expected count',
    ],
    [
      { ...bar, encoding: { x: { field: 'd', timeUnit: 'decade' }, y } },
      'encoding.x.timeUnit: "decade" is not a Vega-Lite time unit',
    ],
    [
      { mark: 'line', encoding: { x } },
      'encoding.y: "line" marks need this channel',
    ],
    // A layer's constant replaces the position it would inherit.
    ...(['bar', 'rule'] as const).map(
      mark =>
        [
          {
            encoding: { x, y },
            layer: [{ mark: 'bar' }, { mark, encoding: { y: { value: 5 } } }],
          },
          'layer[1].encoding.y.value: positions in pixels do not fit',
        ] as const
    ),
    [null, 'Expected a Vega-Lite spec object'],
  ] as const)
    expect(() => parseVegaLiteSpec(spec), message).toThrow(message);
  // One error lists every problem, so an agent can fix them together.
  expect(() =>
    parseVegaLiteSpec({ ...bar, projection: {}, data: { url: 'a.csv' } })
  ).toThrow(/data\.url.*\n.*projection|projection.*\n.*data\.url/);
});

test('data that would mislead is declined in the terms of the spec', () => {
  const x = { field: 'plan' };
  const y = { field: 'amount', type: 'quantitative' };
  const bar = { mark: 'bar', encoding: { x, y } };
  const pie = { mark: 'arc', encoding: { color: x, theta: y } };
  const rows = [{ plan: 'Pro', amount: 1 }];
  for (const [spec, data, message] of [
    [bar, [], 'rows: the query returned no rows. The spec is valid'],
    [bar, [...rows, ...rows], 'encoding.y: several rows share a mark'],
    [
      bar,
      [{ plan: 'Pro', total: 1 }],
      'encoding.y.field: the rows have no column named "amount"',
    ],
    [
      bar,
      [{ plan: 'Pro', amount: '12.5' }],
      '"amount" holds "12.5", not a number',
    ],
    [pie, [{ plan: 'Pro', amount: -1 }], 'encoding.theta: "Pro" is negative'],
    [pie, [{ plan: 'Pro', amount: null }], 'encoding.theta: "Pro" is missing'],
    [
      { mark: 'line', encoding: { x: { field: 'plan', type: 'temporal' }, y } },
      rows,
      'encoding.x.field: "plan" holds "Pro", not a date',
    ],
    [
      {
        mark: 'bar',
        encoding: {
          x: { field: 'amount', bin: { step: 0.001 } },
          y: { aggregate: 'count' },
        },
      },
      [...rows, { plan: 'Pro', amount: 1e6 }],
      'encoding.x.bin.step: 0.001 makes',
    ],
  ] as const)
    expect(() => parseVegaLite({ spec, rows: data }), message).toThrow(message);
  // Categories no chart could name still keep their own marks.
  expect(
    parseVegaLite({
      spec: bar,
      rows: [
        { plan: '', amount: 1 },
        { plan: null, amount: 2 },
        { plan: true, amount: 3 },
      ],
    }).rows
  ).toEqual([
    { x: 'null', v0_0: 2 },
    { x: '(blank)\u200b', v0_0: 1 },
    { x: 'true', v0_0: 3 },
  ]);
});

test.each([
  ['', '(blank)'],
  ['', ' '],
  ['(blank)', '(blank)\u200b'],
  [null, 'null'],
  [null, ''],
  ['Free', 'Pro'],
])(
  'categories %j and %j stay as separate as in Vega',
  async (first, second) => {
    const category = { field: 'category', type: 'nominal' };
    const amount = { field: 'amount', aggregate: 'sum', type: 'quantitative' };
    const team = { field: 'team', type: 'nominal' };
    const rows = [
      { team: 'a', category: first, amount: 2 },
      { team: 'a', category: second, amount: 3 },
    ];
    for (const encoding of [
      { x: category, y: amount },
      { y: category, x: amount },
      { x: team, y: amount, color: category },
      // A channel no chart has draws a plot.
      { x: category, y: amount, detail: category },
      { x: team, y: amount, color: category, detail: category },
    ]) {
      const spec = { mark: 'bar', encoding };
      const { marks } = await vega(spec, rows);
      const drawn = parseVegaLite({ spec, rows });
      const names = new Set<unknown>();
      const values = (drawn.rows as Row[]).flatMap(row => {
        if (drawn.spec.type === 'plot') {
          names.add('color' in encoding ? row.group : row.x);
          return Math.abs(Number(row.y) - Number(row.y2));
        }
        if (drawn.spec.type !== 'chart' || !Array.isArray(drawn.spec.series))
          throw new Error('Expected a list of series.');
        return drawn.spec.series.map(({ value, label }) => {
          names.add('color' in encoding ? label : row.x);
          return Number(row[value]);
        });
      });
      // The rows and Vega's marks may come in different orders.
      expect(values).toHaveLength(marks.length);
      expect(values).toEqual(
        expect.arrayContaining(marks.map(datum => datum.sum_amount))
      );
      expect(names.size).toBe(marks.length);
    }
  }
);
