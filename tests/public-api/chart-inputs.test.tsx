import { Breakdown, Ranking } from '@altertable/data-app-react';
import {
  LineChart,
  BarChart,
  AreaChart,
  PieChart,
  ScatterChart,
  type ScatterChartItem,
} from '@altertable/data-app-react/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';

test('standalone charts skip items they cannot draw and keep the rest', () => {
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
  const kept = { id: 'kept', label: 'Kept', value: 3 };
  for (const [kind, chart] of Object.entries(charts)) {
    function render(items: Items) {
      return renderToStaticMarkup(chart([kept, ...items]));
    }
    expect(renderToStaticMarkup(chart([]))).toContain('No data');
    for (const skipped of [
      { id: 'kept', label: 'Duplicate', value: 1 },
      { id: ' ', label: 'Blank', value: 1 },
      { id: 'nan', label: 'Missing', value: NaN },
      { id: 'infinite', label: 'Infinite', value: Infinity },
    ]) {
      const markup = render([skipped]);
      expect(markup).toContain('Kept: 3 ms');
      expect(markup).not.toContain(skipped.label);
    }
    const negative = render([{ id: 'a', label: 'Negative', value: -1 }]);
    if (kind === 'bar' || kind === 'pie')
      expect(negative).not.toContain('Negative');
    else expect(negative).toContain('Negative: -1 ms');
  }
});

test('scatter charts skip observations without a unique ID or finite coordinates', () => {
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
  const kept = 'Account A: Duration -5 ms, Revenue 0 euros';
  expect(render([])).toContain('No data');
  expect(render([observation])).toContain(kept);
  const skipped: ScatterChartItem[] = [
    { ...observation, label: 'Duplicate' },
    { ...observation, id: '  ', label: 'Blank' },
  ];
  for (const coordinate of ['x', 'y'] as const)
    for (const value of [NaN, Infinity, -Infinity])
      skipped.push({
        ...observation,
        id: `${coordinate}${value}`,
        label: 'Non-finite',
        [coordinate]: value,
      });
  for (const item of skipped) {
    const markup = render([observation, item]);
    expect(markup).toContain(kept);
    expect(markup).not.toContain(item.label);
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

test('rankings and breakdowns skip values that are not finite and nonnegative', () => {
  const kept = { id: 'kept', label: 'Kept', value: 3 };
  for (const value of [-1, NaN, Infinity]) {
    const skipped = { id: 'skipped', label: 'Skipped', value };
    const ranking = renderToStaticMarkup(<Ranking items={[kept, skipped]} />);
    expect(ranking).toContain('Kept');
    expect(ranking).not.toContain('Skipped');
    const breakdown = renderToStaticMarkup(
      <Breakdown total={10} items={[kept, skipped]} />
    );
    expect(breakdown).toContain('10 total');
    expect(breakdown).not.toContain('Skipped');
  }
  // A total smaller than its parts cannot be the whole, so the parts' sum replaces it.
  for (const total of [1, NaN])
    expect(
      renderToStaticMarkup(<Breakdown total={total} items={[kept]} />)
    ).toContain('3 total');
});
