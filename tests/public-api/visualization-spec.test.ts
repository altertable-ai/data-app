import { Visualization } from '@altertable/data-app-visualization';
import {
  parseVisualization,
  parseVisualizationSpec,
} from '@altertable/data-app-visualization/spec';
import chartSchema from '@altertable/data-app-visualization/visualizations/chart.schema.json';
import visualizationIndex from '@altertable/data-app-visualization/visualizations/index.schema.json';
import pieSchema from '@altertable/data-app-visualization/visualizations/pie.schema.json';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';

import { specs } from '@/tests/public-api/fixtures/visualization-specs';

const rows = [
  { page: '/docs', visits: 42, previous: null, partial: false },
  { page: '/home', visits: 24, previous: 36, partial: true },
];
const ranking = {
  type: 'ranked-list',
  id: 'page',
  label: 'page',
  value: 'visits',
};
const visits = { id: 'visits', label: 'Visits', value: 'visits' };

test('parse a ranked list or composed series without React props', () => {
  const list = {
    ...ranking,
    previous: 'previous',
    selected: 'partial',
    detail: 'visits',
    headings: { label: 'Page', value: 'Visits' },
    favorableDirection: 'up',
  };
  const chart = {
    type: 'chart',
    x: 'page',
    references: [{ label: 'Goal', value: 30 }],
    series: [
      {
        ...visits,
        previous: 'previous',
        partial: 'partial',
        callouts: ['last'],
      },
      { ...visits, mark: 'area', id: 'total', stack: 'traffic' },
      {
        ...visits,
        mark: 'bar',
        id: 'ads',
        hatched: true,
        axis: 'end',
        valueFormat: { kind: 'currency', currency: 'EUR', compact: true },
      },
    ],
  };
  for (const spec of [list, chart]) {
    expect(parseVisualizationSpec(spec)).toEqual(spec);
    expect(parseVisualization({ spec, rows })).toEqual({ spec, rows });
  }
});

test('format descriptors are checked before rendering', () => {
  const valueFormat = { kind: 'currency', currency: 'USD', locale: 'en-US' };
  const parsed = parseVisualization({
    spec: { ...ranking, valueFormat },
    rows,
  });
  const html = renderToStaticMarkup(
    createElement(Visualization<(typeof parsed.rows)[number]>, {
      ...parsed,
      ariaLabel: 'Revenue',
    })
  );
  expect(html).toContain('$42.00');

  for (const invalid of [
    { ...valueFormat, currency: 'dollars' },
    { kind: 'count', locale: 'en_US' },
    { kind: 'ratio', locale: 'en_US' },
  ]) {
    const spec = { ...ranking, valueFormat: invalid };
    expect(() => parseVisualizationSpec(spec)).toThrow();
    expect(() => parseVisualization({ spec, rows })).toThrow(
      expect.objectContaining({
        issues: [
          expect.objectContaining({
            path: [
              'spec',
              'valueFormat',
              invalid.kind === 'currency' ? 'currency' : 'locale',
            ].map(key => expect.objectContaining({ key })),
          }),
        ],
      })
    );
  }
});

test('a spec can be checked before running a query and reused with fresh rows', () => {
  const spec = parseVisualizationSpec(ranking);
  for (const visits of [42, 0]) {
    const rows = [{ page: '/pricing', visits }];
    expect(parseVisualization({ spec, rows })).toEqual({ spec, rows });
  }
  expect(() => parseVisualization({ spec, rows: [] })).toThrow();
  expect(() =>
    parseVisualization({
      spec,
      rows: [rows[0], { page: '/bad', visits: '24' }],
    })
  ).toThrow(/visits/);
  expect(parseVisualization({ spec, rows })).toEqual({ spec, rows });
});

test('column names are checked against the data only when supplied', () => {
  for (const change of [
    { previous: 'missing' },
    { selected: 'visits' },
    { value: 'previous' },
    { id: 'visits' },
    { label: 'partial' },
    { href: 'visits' },
  ]) {
    const spec = parseVisualizationSpec({ ...ranking, ...change });
    expect(() => parseVisualization({ spec, rows })).toThrow();
  }
});

test('a reusable description excludes rows, host settings and React props', () => {
  for (const change of [
    { rows },
    { props: ranking },
    { label: '' },
    { value: () => 1 },
    { valueFormat: String },
    { menu: [] },
    { dangerouslySetInnerHTML: { __html: '<b>Pages</b>' } },
    { ariaLabel: 'Pages' },
    { title: 'Pages' },
  ]) {
    const spec = { ...ranking, ...change };
    expect(() => parseVisualizationSpec(spec)).toThrow();
    expect(() => parseVisualization({ spec, rows })).toThrow();
  }
});

test('chart series reject incompatible marks, fields and format options', () => {
  const chart = { type: 'chart', x: 'page', series: [visits] };
  expect(() =>
    parseVisualization({ spec: { ...chart, x: 'partial' }, rows })
  ).toThrow();
  for (const change of [
    { series: [] },
    { height: 0 },
    { references: [{ value: Infinity, label: 'Goal' }] },
    ...[
      { mark: 'pie' },
      { stack: 'total' },
      { hatched: true },
      { mark: 'area', stack: 'total', previous: 'previous' },
      { axis: 'right' },
      { valueFormat: { kind: 'ratio', maximumFractionDigits: 101 } },
    ].map(series => ({
      series: [visits, { ...visits, id: 'other', ...series }],
    })),
  ]) {
    const spec = { ...chart, ...change };
    expect(() => parseVisualizationSpec(spec)).toThrow();
    expect(() => parseVisualization({ spec, rows })).toThrow();
  }
  for (const change of [
    { value: 'page' },
    { partial: 'page' },
    { detail: 'visits' },
  ]) {
    const spec = parseVisualizationSpec({
      ...chart,
      series: [{ ...visits, ...change }],
    });
    expect(() => parseVisualization({ spec, rows })).toThrow();
  }
  const spec = parseVisualizationSpec({
    ...chart,
    series: [{ ...visits, value: 'missing' }],
  });
  expect(() => parseVisualization({ spec, rows })).toThrow(
    /measure column named "missing"/
  );
  expect(() => parseVisualizationSpec({ ...chart, type: 'pie' })).toThrow();
});

test('chart parts refer directly to a unique legend series in either order', () => {
  const part = { ...visits, id: 'ads', partOf: 'visits' };
  const chart = { type: 'chart', x: 'page', series: [part, visits] };
  expect(parseVisualizationSpec(chart)).toEqual(chart);
  for (const series of [
    [visits, visits],
    [part],
    [part, { ...visits, partOf: 'visits' }],
    [part, { ...visits, partOf: 'ads' }],
    [part, visits, { ...visits, id: 'other', partOf: 'ads' }],
  ]) {
    const spec = { ...chart, series };
    expect(() => parseVisualizationSpec(spec)).toThrow(/series/);
    expect(() => parseVisualization({ spec, rows })).toThrow(/series/);
  }
});

test('each visualization checks its own columns and options', () => {
  const invalid = {
    pie: { label: 'visits' },
    beeswarm: { x: 'name' },
    scatter: { x: 'page' },
    breakdown: { total: -1 },
    heatmap: { y: 'visits' },
    'funnel-flow': { columns: 1.5 },
    funnel: { group: 'visits' },
    retention: { rate: 'active' },
    journey: { path: 'end' },
    'world-map': { country: 'name' },
    table: { pagination: { pageSize: 0 } },
  } satisfies Record<keyof typeof specs, object>;
  for (const [type, change] of Object.entries(invalid)) {
    const { rows, ...fields } = specs[type as keyof typeof specs];
    const spec = { type, ...fields };
    expect(parseVisualizationSpec(spec)).toEqual(spec);
    expect(parseVisualization({ spec, rows })).toEqual({ spec, rows });
    expect(() =>
      parseVisualization({ spec: { ...spec, ...change }, rows })
    ).toThrow();
  }
});

test('rows that repeat a mark are rejected with the way to fix them', () => {
  // Drawing only the first would show a wrong total without saying so.
  const repeats = {
    pie: /one row per "page"/,
    scatter: /one row per "page"/,
    breakdown: /one row per "page"/,
    heatmap: /one row per "day" and "page"/,
    'funnel-flow': /one row per "page"/,
    funnel: /one row per "page"/,
    retention: /one row per "plan" and "week"/,
    'world-map': /one row per "code"/,
    table: /one row per "account"/,
  };
  for (const [type, message] of Object.entries(repeats)) {
    const { rows, ...fields } = specs[type as keyof typeof repeats];
    expect(() =>
      parseVisualization({
        spec: { type, ...fields },
        rows: [...rows, rows[0]],
      })
    ).toThrow(message);
  }
  expect(() =>
    parseVisualization({ spec: ranking, rows: [...rows, rows[0]] })
  ).toThrow(/1 row repeats an earlier one/);
  const chart = { type: 'chart', x: 'day', series: [visits] };
  // One instant written two ways is one place on the time axis.
  expect(() =>
    parseVisualization({
      spec: chart,
      rows: [
        { day: '2026-01-01', visits: 1 },
        { day: '2026-01-01T00:00:00Z', visits: 2 },
      ],
    })
  ).toThrow(/one row per "day".*set "group" in "series"/);
});

test('a grouped series takes one row per x value and group', () => {
  const spec = {
    type: 'chart',
    x: 'day',
    series: {
      group: 'plan',
      groupOrder: ['Pro', 'Free'],
      value: 'visits',
      mark: 'area',
      stack: 'plans',
    },
  };
  const rows = [
    { day: '2026-01-01', plan: 'Free', visits: 1 },
    { day: '2026-01-01', plan: 'Pro', visits: 2 },
    { day: '2026-01-02', plan: 'Pro', visits: 3 },
  ];
  expect(parseVisualizationSpec(spec)).toEqual(spec);
  expect(parseVisualization({ spec, rows })).toEqual({ spec, rows });
  expect(() => parseVisualization({ spec, rows: [...rows, rows[2]] })).toThrow(
    /one row per "day" and "plan"/
  );
  expect(() =>
    parseVisualization({
      spec,
      rows: Array.from({ length: 11 }, (_, index) => ({
        ...rows[0],
        plan: `Plan ${index}`,
      })),
    })
  ).toThrow(/at most 10 groups in "plan", but found 11/);
  for (const change of [
    { group: undefined },
    { id: 'visits' },
    { label: 'Visits' },
    { color: 'red' },
    { mark: 'line' },
    { previous: 'visits' },
  ]) {
    const invalid = { ...spec, series: { ...spec.series, ...change } };
    expect(() => parseVisualizationSpec(invalid)).toThrow();
  }
  // The issue names the option inside the series, as it does in a list.
  expect(() =>
    parseVisualization({
      spec: { ...spec, series: { ...spec.series, value: 'plan' } },
      rows,
    })
  ).toThrow(
    expect.objectContaining({
      issues: [
        expect.objectContaining({
          path: ['spec', 'series', 'value'].map(key =>
            expect.objectContaining({ key })
          ),
        }),
      ],
    })
  );
});

test('axis options fit the axis they describe', () => {
  const chart = {
    type: 'chart',
    x: 'visits',
    xLabel: 'Visits',
    xFormat: { kind: 'count', compact: true },
    yLabel: { start: 'Orders', end: 'Share' },
    series: [{ ...visits, mark: 'bar' }],
  };
  expect(parseVisualization({ spec: chart, rows })).toEqual({
    spec: chart,
    rows,
  });
  for (const change of [{ x: 'page' }, { categorical: true }])
    expect(() =>
      parseVisualization({ spec: { ...chart, ...change }, rows })
    ).toThrow(/Expected a numeric/);
  const across = { ...chart, orientation: 'horizontal' };
  expect(parseVisualizationSpec(across)).toEqual(across);
  expect(() =>
    parseVisualizationSpec({
      ...across,
      series: [...chart.series, { ...visits, id: 'goal' }],
    })
  ).toThrow(/mark "bar"/);
});

test('table columns are named once, and sorts and totals refer to them', () => {
  const { rows, ...fields } = specs.table;
  const spec = { type: 'table', ...fields };
  const [owner, seats] = fields.columns;
  for (const [change, message] of [
    [{ columns: [owner, owner] }, /Duplicate column ID "owner"/],
    [{ columns: [seats] }, /cannot show a total/],
    [{ defaultSort: { column: 'plan', direction: 'ascending' } }, /"plan"/],
    [{ columns: [] }, /undefined/],
    [{ columns: [{ ...owner, cell: 'x' }] }, /cell/],
  ] as const)
    expect(() => parseVisualizationSpec({ ...spec, ...change })).toThrow(
      message
    );
  const joined = { id: 'joined', label: 'Joined', type: 'datetime' };
  expect(() =>
    parseVisualization({
      spec: { ...spec, columns: [owner, seats, { ...joined, value: 'owner' }] },
      rows,
    })
  ).toThrow(/owner/);
});

test('journey paths require event names and retention accepts missing periods only as nulls', () => {
  const { rows: paths, ...journey } = specs.journey;
  for (const events of [[], ['Visit', 2], ['Visit', '']])
    expect(() =>
      parseVisualization({
        spec: { type: 'journey', ...journey },
        rows: [{ ...paths[0], events }],
      })
    ).toThrow();
  const { rows: periods, ...retention } = specs.retention;
  for (const change of [
    { week: 1.2 },
    { rate: 1.1 },
    { active: -1 },
    { active: undefined },
  ])
    expect(() =>
      parseVisualization({
        spec: { type: 'retention', ...retention },
        rows: [{ ...periods[0], ...change }],
      })
    ).toThrow();
});

test('a beeswarm accepts a numeric or ISO date column and keeps JSON values intact', () => {
  const { rows: dates, ...fields } = specs.beeswarm;
  const spec = {
    type: 'beeswarm',
    ...fields,
    x: 'ms',
    xLabel: 'Latency',
    xUnit: 'ms',
    xFormat: { kind: 'count' },
  };
  const rows = [{ name: 'Ada', ms: 42, plan: '' }];
  expect(parseVisualization({ spec, rows })).toEqual({ spec, rows });
  for (const ms of [Infinity, null, '2026-02-30', '2026-01-01'])
    expect(() =>
      parseVisualization({
        spec,
        rows: [...rows, { name: 'Sam', ms, plan: 'Pro' }],
      })
    ).toThrow(/ms.*numbers.*dates/);
  for (const joined of [
    '2026-01-01',
    '2026-01-01T10:00',
    '2026-01-01T10:00Z',
    '2026-01-01T10:00:00.123456',
    '2026-01-01T10:00:00+02:00',
  ]) {
    expect(
      parseVisualization({
        spec: { type: 'beeswarm', ...fields },
        rows: [{ ...dates[0], joined }],
      }).rows
    ).toEqual([{ ...dates[0], joined }]);
  }
  for (const joined of [
    '2026-02-30',
    '2026-01-01T25:00',
    '2026-01-01T10:00.',
    '2026-01-01T10',
    '2026-01-01 10:00',
  ]) {
    expect(() =>
      parseVisualization({
        spec: { type: 'beeswarm', ...fields },
        rows: [{ ...dates[0], joined }],
      })
    ).toThrow(/joined.*numbers.*dates/);
  }
});

test('a world map takes country codes, amounts and an ISO moment', () => {
  const { rows, ...fields } = specs['world-map'];
  const spec = { type: 'world-map', ...fields };
  for (const change of [{ code: 'fr' }, { code: 'FRA' }, { visits: -1 }])
    expect(() =>
      parseVisualization({ spec, rows: [{ ...rows[0], ...change }] })
    ).toThrow(/column named/);
  // Where a row comes from can be unknown, however the source writes it.
  for (const code of [null, 'XX', 'T1'])
    expect(() =>
      parseVisualization({ spec, rows: [{ ...rows[0], code }] })
    ).not.toThrow();
  for (const [change, message] of [
    [{ inView: 'Japan' }, /country code such as "FR"/],
    [{ daylightAt: 'noon' }, /ISO 8601/],
    [{ projection: 'mercator' }, /"flat" \| "globe"/],
    [{ maxValue: 0 }, /0/],
    [{ height: 'fill' }, /number/],
    [{ pulses: [] }, /pulses/],
  ] as const)
    expect(() => parseVisualizationSpec({ ...spec, ...change })).toThrow(
      message
    );
});

test('a time axis takes a known time zone', () => {
  const { rows: dates, ...beeswarm } = specs.beeswarm;
  for (const { spec, rows } of [
    { spec: { type: 'beeswarm', ...beeswarm }, rows: dates },
    {
      spec: {
        type: 'chart',
        x: 'day',
        series: [{ id: 'visits', label: 'Visits', value: 'visits' }],
      },
      rows: [{ day: '2026-03-08', visits: 3 }],
    },
  ]) {
    const zoned = { ...spec, timeZone: 'America/New_York' };
    expect(parseVisualizationSpec(zoned)).toEqual(zoned);
    expect(parseVisualization({ spec: zoned, rows })).toEqual({
      spec: zoned,
      rows,
    });
    const unknown = { ...spec, timeZone: 'Europe/Pari' };
    expect(() => parseVisualizationSpec(unknown)).toThrow(/IANA time zone/);
    expect(() => parseVisualization({ spec: unknown, rows })).toThrow(
      /IANA time zone/
    );
  }
});

test('only registered types and a strict spec and rows envelope are accepted', () => {
  for (const type of ['unknown', 'constructor', '__proto__', null, ['pie']]) {
    expect(() => parseVisualizationSpec({ ...ranking, type })).toThrow(
      /ranked-list/
    );
  }
  for (const input of [
    ranking,
    { spec: ranking },
    { spec: ranking, rows, title: 'Traffic' },
    { type: 'ranked-list', props: { ...ranking, rows } },
  ])
    expect(() => parseVisualization(input)).toThrow();
});

test('the index refers to a schema for every type the parser accepts', () => {
  expect(visualizationIndex.oneOf.map(({ $ref }) => $ref).sort()).toEqual(
    ['chart', 'ranked-list', ...Object.keys(specs)]
      .map(type => `${type}.schema.json`)
      .sort()
  );
});

test('a JSON Schema describes the shape the parser accepts', () => {
  expect(pieSchema).toMatchObject({
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    additionalProperties: false,
    description: expect.stringContaining('One row per part.'),
    required: ['type', 'id', 'label', 'value', 'unit'],
    properties: {
      type: { const: 'pie' },
      value: {
        type: 'string',
        minLength: 1,
        description:
          "The part's amount. Shares are computed from the sum of all rows. Names a result column that holds numbers of 0 or more.",
      },
      showLegend: { type: 'boolean' },
    },
  });
  // A list of measures or one grouped measure, each as a line, filled or stacked.
  expect(chartSchema.properties.series.oneOf).toEqual([
    expect.objectContaining({
      type: 'array',
      minItems: 1,
      items: expect.objectContaining({
        oneOf: [{}, {}, {}].map(() => expect.anything()),
      }),
    }),
    expect.objectContaining({ type: 'object' }),
    expect.objectContaining({ type: 'object' }),
    expect.objectContaining({ type: 'object' }),
  ]);
});

test.each(visualizationIndex.oneOf)(
  '$$ref describes every field for agents',
  async ({ $ref, description }) => {
    const { default: schema }: { default: SchemaNode } = await import(
      `@altertable/data-app-visualization/visualizations/${$ref}`
    );
    expect(description).toMatch(/One row per/);
    expect(schema.description).toBe(description);
    const { type: constant, ...fields } = schema.properties!;
    expect(`${constant!.const}.schema.json`).toBe($ref);
    // Series and table columns nest fields in lists and alternatives.
    const nested = [fields.series, fields.columns].flatMap(alternatives);
    for (const [name, field] of [
      ...Object.entries(fields),
      ...nested.flatMap(({ properties }) => Object.entries(properties!)),
    ]) {
      // A field that must be absent has nothing to describe.
      if (!('not' in field)) {
        expect(field.description, name).toBeTruthy();
      }
    }
  }
);

function alternatives(node: SchemaNode | undefined): SchemaNode[] {
  if (!node) {
    return [];
  }
  const inner = node.oneOf ?? (node.items ? [node.items] : []);
  return node.properties ? [node] : inner.flatMap(alternatives);
}

type SchemaNode = {
  const?: string;
  description?: string;
  properties?: Record<string, SchemaNode>;
  items?: SchemaNode;
  oneOf?: SchemaNode[];
};
