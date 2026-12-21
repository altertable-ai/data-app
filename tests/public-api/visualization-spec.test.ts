import { Visualization } from '@altertable/data-app-visualization';
import {
  parseVisualization,
  parseVisualizationSpec,
} from '@altertable/data-app-visualization/spec';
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
  for (const joined of ['2026-02-30', '2026-01-01T10:00'])
    expect(() =>
      parseVisualization({
        spec: { type: 'beeswarm', ...fields },
        rows: [{ ...dates[0], joined }],
      })
    ).toThrow(/joined.*numbers.*dates/);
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
    expect(() =>
      parseVisualizationSpec({ ...spec, timeZone: 'Europe/Pari' })
    ).toThrow(/IANA time zone/);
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
