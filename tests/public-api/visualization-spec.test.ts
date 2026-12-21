import { parseVisualization } from '@altertable/data-app-visualization/spec';
import { expect, test } from 'vitest';

import { specs } from '@/tests/public-api/fixtures/visualization-specs';

const rows = [
  { page: '/docs', visits: 42, previous: null, partial: false },
  { page: '/home', visits: 24, previous: 36, partial: true },
];
const ranking = { rows, id: 'page', label: 'page', value: 'visits' };
const visits = { id: 'visits', label: 'Visits', value: 'visits' };

test('parse a ranked list or composed series without React props', () => {
  const list = {
    type: 'ranked-list',
    props: {
      ...ranking,
      previous: 'previous',
      selected: 'partial',
      detail: 'visits',
      headings: { label: 'Page', value: 'Visits' },
      favorableDirection: 'up',
    },
  };
  const chart = {
    type: 'chart',
    props: {
      rows,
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
    },
  };
  for (const spec of [list, chart])
    expect(parseVisualization(spec)).toEqual(spec);
});

test('column names must exist and match every row, including later rows', () => {
  for (const change of [
    { rows: [] },
    { rows: [rows[0], { page: '/bad', visits: '24' }] },
    { previous: 'missing' },
    { selected: 'visits' },
    { value: 'previous' },
    { id: 'visits' },
    { label: 'partial' },
    { href: 'visits' },
    { value: () => 1 },
    { valueFormat: String },
    { menu: [] },
    { ariaLabel: 'Pages' },
    { title: 'Pages' },
  ]) {
    expect(() =>
      parseVisualization({
        type: 'ranked-list',
        props: { ...ranking, ...change },
      })
    ).toThrow();
  }
});

test('chart series reject incompatible marks, fields and format options', () => {
  const chart = { rows, x: 'page', series: [visits] };
  for (const change of [
    { series: [] },
    { x: 'partial' },
    { height: 0 },
    { references: [{ value: Infinity, label: 'Goal' }] },
    ...[
      { mark: 'pie' },
      { stack: 'total' },
      { hatched: true },
      { mark: 'area', stack: 'total', previous: 'previous' },
      { value: 'page' },
      { partial: 'page' },
      { detail: 'visits' },
      { axis: 'right' },
      { valueFormat: { kind: 'ratio', maximumFractionDigits: 101 } },
    ].map(series => ({
      series: [visits, { ...visits, id: 'other', ...series }],
    })),
  ]) {
    expect(() =>
      parseVisualization({ type: 'chart', props: { ...chart, ...change } })
    ).toThrow();
  }
  expect(() =>
    parseVisualization({
      type: 'chart',
      props: { ...chart, series: [{ ...visits, value: 'missing' }] },
    })
  ).toThrow(/measure column named "missing"/);
  expect(() => parseVisualization({ type: 'pie', props: chart })).toThrow();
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
    const props = specs[type as keyof typeof specs];
    expect(parseVisualization({ type, props })).toEqual({ type, props });
    expect(() =>
      parseVisualization({ type, props: { ...props, ...change } })
    ).toThrow();
  }
});

test('journey paths require event names and retention accepts missing periods only as nulls', () => {
  const journey = specs.journey;
  for (const events of [[], ['Visit', 2], ['Visit', '']])
    expect(() =>
      parseVisualization({
        type: 'journey',
        props: { ...journey, rows: [{ events, users: 20, end: null }] },
      })
    ).toThrow();
  const retention = specs.retention;
  for (const change of [
    { week: 1.2 },
    { rate: 1.1 },
    { active: -1 },
    { active: undefined },
  ])
    expect(() =>
      parseVisualization({
        type: 'retention',
        props: { ...retention, rows: [{ ...retention.rows[0], ...change }] },
      })
    ).toThrow();
});

test('a beeswarm accepts a numeric or ISO date column and keeps JSON values intact', () => {
  const numeric = {
    ...specs.beeswarm,
    rows: [{ name: 'Ada', ms: 42, plan: '' }],
    x: 'ms',
    xLabel: 'Latency',
    xUnit: 'ms',
    xFormat: { kind: 'count' },
  };
  expect(
    parseVisualization({ type: 'beeswarm', props: numeric }).props
  ).toEqual(numeric);
  for (const ms of [Infinity, null, '2026-02-30', '2026-01-01']) {
    const rows = [...numeric.rows, { name: 'Sam', ms, plan: 'Pro' }];
    expect(() =>
      parseVisualization({ type: 'beeswarm', props: { ...numeric, rows } })
    ).toThrow();
  }
  expect(() =>
    parseVisualization({
      type: 'beeswarm',
      props: {
        ...specs.beeswarm,
        rows: [{ name: 'Ada', joined: '2026-02-30', plan: '' }],
      },
    })
  ).toThrow();
});

test('only registered types accept props and every parse checks its own rows', () => {
  for (const type of ['unknown', 'constructor', '__proto__', null, ['pie']]) {
    expect(() => parseVisualization({ type, props: specs.pie })).toThrow(
      /ranked-list/
    );
  }
  expect(() =>
    parseVisualization({ type: 'pie', props: specs.pie, title: 'Traffic' })
  ).toThrow();
  const valid = { type: 'ranked-list', props: ranking };
  expect(parseVisualization(valid)).toEqual(valid);
  expect(() =>
    parseVisualization({
      type: valid.type,
      props: { ...ranking, rows: [{ page: 'A', visits: 'bad' }] },
    })
  ).toThrow(/visits/);
  expect(parseVisualization(valid)).toEqual(valid);
});
