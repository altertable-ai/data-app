import {
  useSvgId,
  FunnelChart,
  RetentionChart,
  JourneyChart,
  VisualizationProvider,
  RankedList,
  PieChart,
  type FunnelChartProps,
  type RetentionChartProps,
  type JourneyChartProps,
} from '@altertable/data-app-react/ui';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';

const shared = {
  ariaLabel: 'Product analytics',
  unit: 'users',
  valueFormat: (value: number) => value.toFixed(1),
  className: 'app-chart',
};
const funnel: FunnelChartProps = {
  ...shared,
  steps: [
    { id: 'a', label: 'Visit' },
    { id: 'b', label: 'Activate' },
  ],
  series: [{ id: 'all', label: 'All users', values: [100, 40] }],
};
const retention: RetentionChartProps = {
  ...shared,
  series: [
    {
      id: 'a',
      label: 'Sep 1',
      cohortSize: 100,
      points: [
        { offset: 0, label: 'Week 0', rate: 0, retainedCount: 0 },
        { offset: 1, label: 'Week 1', rate: null, retainedCount: null },
      ],
    },
    {
      id: 'b',
      label: 'Sep 8',
      cohortSize: 50,
      points: [
        { offset: 0, label: 'Week 0', rate: 0.4, retainedCount: 25 },
        {
          offset: 1,
          label: 'Week 1',
          rate: 0.8,
          retainedCount: 40,
          incomplete: true,
        },
      ],
    },
  ],
};
const journey: JourneyChartProps = {
  ...shared,
  paths: [
    {
      id: 'a',
      steps: [
        { event: 'Home', property: null },
        { event: 'Signup', property: null },
        { event: 'Home', property: null },
      ],
      count: 40,
      converted: true,
      truncated: false,
    },
    {
      id: 'b',
      steps: [
        { event: 'Home', property: null },
        { event: 'Docs', property: null },
      ],
      count: 60,
      converted: false,
      truncated: false,
    },
  ],
};

test('funnel summarizes conversion and skips populations it cannot draw', () => {
  const html = renderToStaticMarkup(<FunnelChart {...funnel} />);
  expect(readText(html)).toContain('Visit → Activate 40% converted');
  expect(html).toContain('app-chart');
  const zero = renderToStaticMarkup(
    <FunnelChart
      {...funnel}
      series={[{ id: 'zero', label: 'Empty', values: [0, 0] }]}
    />
  );
  expect(zero).not.toMatch(/NaN|Infinity/);
  expect(
    renderToStaticMarkup(<FunnelChart {...funnel} series={[]} />)
  ).toContain('No data');
  const second = { id: 'paid', label: 'Paid users', values: [50, 30] };
  for (const values of [
    [100],
    [100, -1],
    [100, NaN],
    [100, Infinity],
    [100, 101],
  ])
    expect(
      readText(
        renderToStaticMarkup(
          <FunnelChart
            {...funnel}
            series={[
              ...funnel.series,
              second,
              { id: 'x', label: 'Invalid', values },
            ]}
          />
        )
      )
    ).toContain('Visit → Activate All users 40% Paid users 60%');
  expect(
    renderToStaticMarkup(
      <FunnelChart
        {...funnel}
        series={[funnel.series[0]!, { ...funnel.series[0]!, label: 'Copy' }]}
      />
    )
  ).not.toContain('Copy');
  // Steps are the chart's declared structure, not query data.
  expect(() =>
    renderToStaticMarkup(
      <FunnelChart {...funnel} steps={[funnel.steps[0]!, funnel.steps[0]!]} />
    )
  ).toThrow(/unique/);
});

test('retention renders nothing it cannot read from valid cohorts', () => {
  expect(
    renderToStaticMarkup(<RetentionChart {...retention} series={[]} />)
  ).toContain('No data');
  for (const point of [
    { offset: 0, label: 'Day 0', rate: 2, retainedCount: 1 },
    { offset: 0, label: 'Day 0', rate: 0, retainedCount: 101 },
    { offset: 0, label: 'Day 0', rate: null, retainedCount: 0 },
    { offset: -1, label: 'Day -1', rate: 0, retainedCount: 0 },
    { offset: 0, label: 'Day 0', rate: NaN, retainedCount: 0 },
  ])
    expect(
      renderToStaticMarkup(
        <RetentionChart
          {...shared}
          series={[
            { id: 'x', label: 'Invalid', cohortSize: 100, points: [point] },
          ]}
        />
      )
    ).toContain('No data');
  expect(
    renderToStaticMarkup(
      <RetentionChart
        {...retention}
        series={[
          retention.series[0]!,
          { ...retention.series[0]!, label: 'Copy' },
        ]}
      />
    )
  ).not.toContain('Copy');
});

/** The text a reader gets from markup, including screen-reader-only text. */
function readText(html: string) {
  return html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
}

test('expanded visualizations show all branches, legend entries and ranked rows', () => {
  const rows = Array.from({ length: 9 }, (_, i) => ({
    name: 'Channel ' + i,
    path: ['Visit', 'Channel ' + i, 'Order ' + i],
    count: 10,
  }));
  const counts = { rows, id: 'name', label: 'name', value: 'count' } as const;
  const html = renderToStaticMarkup(
    <VisualizationProvider mode="static">
      <JourneyChart
        ariaLabel="Paths"
        unit="users"
        rows={rows}
        path="path"
        count="count"
      />
      <PieChart ariaLabel="Share" unit="users" {...counts} />
      <RankedList ariaLabel="Ranking" {...counts} limit={2} />
    </VisualizationProvider>
  );
  expect(readText(html)).toContain('Step 3: Order 8');
  expect(readText(html)).toContain('Step 4: End of path');
  expect(html).not.toMatch(
    /More after|Show more events|Show 2 more|aria-expanded=/
  );
});

test('journey starts with two prefix-aware steps and derives population counts and shares', () => {
  const html = renderToStaticMarkup(<JourneyChart {...journey} />);
  expect(readText(html)).toContain('Step 1: Home 100.0 users');
  expect(readText(html)).toContain('Step 2: Signup 40.0 users');
  expect(html).toContain('40%');
  expect(readText(html)).not.toContain('Step 3: Home');
  expect(html).toContain('More after Signup, step 2');
  expect(
    renderToStaticMarkup(<JourneyChart {...journey} paths={[]} />)
  ).toContain('No data');
  const truncated = renderToStaticMarkup(
    <JourneyChart
      {...shared}
      paths={[
        {
          id: 'x',
          steps: [{ event: 'Start', property: null }],
          count: 0,
          converted: false,
          truncated: true,
        },
      ]}
    />
  );
  expect(readText(truncated)).toContain('Step 1: Start 0.0 users');
  expect(truncated).not.toMatch(/NaN|Infinity|Drop-off|More after/);
  for (const path of [
    { ...journey.paths[0]!, count: -1 },
    { ...journey.paths[0]!, count: Infinity },
    { ...journey.paths[0]!, steps: [] },
    { ...journey.paths[0]!, count: 1 },
  ])
    expect(
      renderToStaticMarkup(
        <JourneyChart {...journey} paths={[...journey.paths, path]} />
      )
    ).toBe(html);
});

test('SVG definition IDs are distinct and preserve different React identifier prefixes', () => {
  function Gradient() {
    const id = useSvgId();
    return (
      <svg>
        <defs>
          <linearGradient id={id} />
        </defs>
        <rect fill={`url(#${id})`} />
      </svg>
    );
  }
  const markup = renderToStaticMarkup(
    <>
      <Gradient />
      <Gradient />
    </>,
    { identifierPrefix: 'report: west' }
  );
  const ids = [...markup.matchAll(/id="([^"]+)"/g)].map(match => match[1]!);
  expect(ids).toHaveLength(2);
  expect(new Set(ids).size).toBe(2);
  for (const id of ids) {
    expect(id).toMatch(/^[a-zA-Z][a-zA-Z0-9_-]*$/);
    expect(markup).toContain(`url(#${id})`);
  }
  expect(
    renderToStaticMarkup(<Gradient />, { identifierPrefix: 'report: west' })
  ).not.toBe(
    renderToStaticMarkup(<Gradient />, { identifierPrefix: 'reportwest' })
  );
});

test('journey terminal labels follow their conversion outcome', () => {
  for (const [converted, label] of [
    [true, 'Converted'],
    [false, 'Drop-off'],
    [null, 'End of path'],
  ] as const) {
    const html = renderToStaticMarkup(
      <JourneyChart
        {...shared}
        paths={[
          {
            id: 'start',
            steps: [{ event: 'Start', property: null }],
            count: 10,
            converted,
            truncated: false,
          },
        ]}
      />
    );
    expect(readText(html)).toContain(`Step 2: ${label} 10.0 users`);
  }
});
