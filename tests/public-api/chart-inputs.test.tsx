import { Breakdown, chartColor } from '@altertable/data-app-react';
import {
  FunnelChart,
  RetentionChart,
  LineChart,
  BarChart,
  AreaChart,
  PieChart,
  ScatterChart,
  type ScatterChartItem,
} from '@altertable/data-app-react/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';

test('standalone charts preserve their item validation and empty-result contract', () => {
  type Items = readonly { id: string; label: string; value: number }[];
  const charts = {
    bar: (items: Items) => (
      <BarChart items={items} unit="ms" ariaLabel="Values" />
    ),
    line: (items: Items) => (
      <LineChart items={items} unit="ms" ariaLabel="Values" />
    ),
    area: (items: Items) => (
      <AreaChart items={items} unit="ms" ariaLabel="Values" />
    ),
    pie: (items: Items) => (
      <PieChart items={items} unit="ms" ariaLabel="Values" />
    ),
  };
  for (const [kind, chart] of Object.entries(charts)) {
    function render(
      items: readonly { id: string; label: string; value: number }[]
    ) {
      return renderToStaticMarkup(chart(items));
    }
    expect(render([])).toContain('No data');
    expect(() =>
      render([
        { id: 'same', label: 'A', value: 1 },
        { id: 'same', label: 'B', value: 2 },
      ])
    ).toThrow(/unique/);
    expect(() => render([{ id: '', label: 'A', value: 1 }])).toThrow(
      /blank ID/
    );
    expect(() => render([{ id: 'a', label: 'A', value: NaN }])).toThrow(
      /finite/
    );
    if (kind === 'bar' || kind === 'pie') {
      expect(() => render([{ id: 'a', label: 'A', value: -1 }])).toThrow(
        /nonnegative/
      );
    } else {
      expect(render([{ id: 'a', label: 'A', value: -1 }])).toContain(
        'A: -1 ms'
      );
    }
  }
});

test('scatter charts validate observation identities and both numeric coordinates', () => {
  function render(items: readonly ScatterChartItem[]) {
    return renderToStaticMarkup(
      <ScatterChart
        items={items}
        xLabel="Duration"
        yLabel="Revenue"
        xUnit="ms"
        yUnit="euros"
        ariaLabel="Revenue by duration"
      />
    );
  }
  const observation = { id: 'a', label: 'Account A', x: -5, y: 0 };
  expect(render([])).toContain('No data');
  expect(render([observation])).toContain(
    'Account A: Duration -5 ms, Revenue 0 euros'
  );
  expect(() => render([observation, observation])).toThrow(/unique/);
  expect(() => render([{ ...observation, id: '  ' }])).toThrow(/blank ID/);
  for (const coordinate of ['x', 'y'] as const) {
    for (const value of [NaN, Infinity, -Infinity]) {
      expect(() => render([{ ...observation, [coordinate]: value }])).toThrow(
        /finite values for x and y/
      );
    }
  }
});

test('pie actions receive original rows even when domain fields match plot metadata', () => {
  const rows = [
    {
      id: 'zero',
      label: 'Zero',
      value: 0,
      path: '/zero',
      share: 42,
      color: 'domain-zero',
    },
    {
      id: 'a',
      label: 'Alpha',
      value: 3,
      path: '/alpha',
      share: 43,
      color: 'domain-alpha',
    },
    {
      id: 'b',
      label: 'Beta',
      value: 7,
      path: '/beta',
      share: 44,
      color: 'domain-beta',
    },
  ];
  for (const showLegend of [true, false]) {
    const received: (typeof rows)[number][] = [];
    renderToStaticMarkup(
      <PieChart
        items={rows}
        ariaLabel="Values"
        unit="orders"
        showLegend={showLegend}
        itemActions={row => {
          received.push(row);
          return [{ id: 'inspect', label: 'Inspect', onSelect() {} }];
        }}
      />
    );
    expect(received.length).toBeGreaterThan(0);
    for (const row of received)
      expect(row).toBe(rows.find(original => original.id === row.id));
  }
});

test('parts and populations keep a translated Other separate from named categories', () => {
  const items = [
    { id: 'other', label: 'Autres', value: 1 },
    { id: 'a', label: 'Alpha', value: 3 },
  ];
  const props = { ariaLabel: 'Population', unit: 'users' };
  const views = {
    breakdown: <Breakdown items={items} total={4} />,
    pie: <PieChart {...props} items={items} />,
    funnel: (
      <FunnelChart
        {...props}
        steps={[{ id: 'joined', label: 'Joined' }]}
        series={items.map(item => ({ ...item, values: [item.value] }))}
      />
    ),
    retention: (
      <RetentionChart
        {...props}
        series={items.map(item => ({
          ...item,
          cohortSize: item.value,
          points: [
            { offset: 0, label: 'Day 0', rate: 1, retainedCount: item.value },
          ],
        }))}
      />
    ),
  };
  for (const view of Object.values(views)) {
    const markup = renderToStaticMarkup(view);
    expect(markup).toContain(chartColor(0));
    expect(markup).toContain(chartColor('other'));
  }
  expect(chartColor(10)).toBe(chartColor(0));
});
