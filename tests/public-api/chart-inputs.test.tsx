import { Ranking } from '@altertable/data-app-react';
import {
  Breakdown,
  FunnelChart,
  FunnelFlow,
  RetentionChart,
  LineChart,
  BarChart,
  AreaChart,
  PieChart,
  ScatterChart,
  JourneyChart,
  RankedList,
} from '@altertable/data-app-react/ui';
import {
  ColorLegend,
  colorScale,
  Table,
} from '@altertable/data-app-visualization';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';

type ScatterPoint = { id: string; label: string; x: number; y: number };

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
      <PieChart
        rows={items}
        id="id"
        label="label"
        value="value"
        unit="ms"
        ariaLabel="Values"
      />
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
      expect(markup).toContain('Kept');
      expect(markup).not.toContain(skipped.label);
    }
    const negative = render([{ id: 'a', label: 'Negative', value: -1 }]);
    if (kind === 'bar' || kind === 'pie')
      expect(negative).not.toContain('Negative');
    else expect(negative).toContain('Negative');
  }
});

test('scatter axes shorten thousands as value axes and metrics do', () => {
  const markup = renderToStaticMarkup(
    <ScatterChart
      rows={[{ id: 'a', label: 'Account A', x: 2000, y: 4000 }]}
      id="id"
      label="label"
      x="x"
      y="y"
      xLabel="Orders"
      yLabel="Revenue"
      xUnit="orders"
      yUnit="total"
      yFormat={{ kind: 'currency', currency: 'USD', maximumFractionDigits: 0 }}
      ariaLabel="Revenue by orders"
    />
  );
  expect(markup).toContain('>2K<');
  expect(markup).toContain('>$4K<');
  expect(markup).toContain('Orders 2,000 orders, Revenue $4,000 total');
});

test('scatter charts skip observations without a unique ID or finite coordinates', () => {
  function render(items: readonly ScatterPoint[]) {
    return renderToStaticMarkup(
      <ScatterChart
        rows={items}
        id="id"
        label="label"
        x="x"
        y="y"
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
  const skipped: ScatterPoint[] = [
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
        rows={rows}
        id="id"
        label="label"
        value="value"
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

test('funnel and retention actions receive the step or period they act on', () => {
  const steps = [
    { id: 'visit', label: 'Visit' },
    { id: 'buy', label: 'Buy' },
  ];
  const stepsActed: unknown[] = [];
  renderToStaticMarkup(
    <FunnelChart
      ariaLabel="Checkout"
      unit="visitors"
      steps={steps}
      series={[{ id: 'all', label: 'All', values: [10, 4] }]}
      itemActions={step => {
        stepsActed.push(step);
        return [{ id: 'open', label: 'Open', onSelect() {} }];
      }}
    />
  );
  expect(stepsActed.length).toBeGreaterThan(0);
  for (const step of stepsActed) expect(steps).toContain(step);
  const periods: unknown[] = [];
  renderToStaticMarkup(
    <RetentionChart
      ariaLabel="Retention"
      unit="users"
      series={[
        {
          id: 'june',
          label: 'June',
          cohortSize: 10,
          points: [
            { offset: 0, label: 'Week 0', rate: 1, retainedCount: 10 },
            { offset: 1, label: 'Week 1', rate: 0.5, retainedCount: 5 },
          ],
        },
      ]}
      itemActions={period => {
        periods.push(period);
        return [{ id: 'open', label: 'Open', onSelect() {} }];
      }}
    />
  );
  expect(periods).toContainEqual({ offset: 1, label: 'Week 1' });
});

test('rankings and breakdowns skip values that are not finite and nonnegative', () => {
  const kept = { id: 'kept', label: 'Kept', value: 3 };
  for (const value of [-1, NaN, Infinity]) {
    const skipped = { id: 'skipped', label: 'Skipped', value };
    const ranking = renderToStaticMarkup(<Ranking items={[kept, skipped]} />);
    expect(ranking).toContain('Kept');
    expect(ranking).not.toContain('Skipped');
    const breakdown = renderToStaticMarkup(
      <Breakdown
        ariaLabel="Orders by status"
        total={10}
        rows={[kept, skipped]}
        id="id"
        label="label"
        value="value"
      />
    );
    expect(breakdown).toContain('10 total');
    expect(breakdown).not.toContain('Skipped');
  }
  // A total smaller than its parts cannot be the whole, so the parts' sum replaces it.
  for (const total of [1, NaN])
    expect(
      renderToStaticMarkup(
        <Breakdown
          ariaLabel="Orders by status"
          total={total}
          rows={[kept]}
          id="id"
          label="label"
          value="value"
        />
      )
    ).toContain('3 total');
});

test('a breakdown names what its parts leave of the total', () => {
  const items = [
    { id: 'http', label: 'HTTP', value: 12 },
    { id: 'postgres', label: 'Postgres', value: 8 },
  ];
  const rest = renderToStaticMarkup(
    <Breakdown
      ariaLabel="Orders by status"
      total={25}
      rows={items}
      id="id"
      label="label"
      value="value"
      remainderLabel="Unattributed"
    />
  );
  expect(rest).toContain('Unattributed');
  expect(rest).toContain('20%');
  // Parts that make up the whole leave no rest.
  expect(
    renderToStaticMarkup(
      <Breakdown
        ariaLabel="Orders by status"
        total={20}
        rows={items}
        id="id"
        label="label"
        value="value"
      />
    )
  ).not.toContain('Rest');
  // Without parts, it says why instead of drawing an empty bar.
  expect(
    renderToStaticMarkup(
      <Breakdown
        ariaLabel="Orders by status"
        total={0}
        rows={[] as { id: string; label: string; value: number }[]}
        id="id"
        label="label"
        value="value"
        empty="No traffic yet"
      />
    )
  ).toContain('No traffic yet');
});

test('items straight from SQL with null IDs, labels, or events are skipped instead of failing the chart', () => {
  // SQL returns null where app types promise strings, such as an ungrouped dimension.
  const missing = null as unknown as string;
  const kept = { id: 'desktop', label: 'Desktop', value: 5227 };
  const items = [
    kept,
    { id: missing, label: 'Null ID', value: 385 },
    { id: 'unlabeled', label: missing, value: 193 },
    { id: 'not-a-number', label: NaN as unknown as string, value: 7 },
  ];
  for (const markup of [
    renderToStaticMarkup(
      <BarChart items={items} unit="visitors" ariaLabel="Devices" />
    ),
    renderToStaticMarkup(
      <LineChart items={items} unit="visitors" ariaLabel="Devices" />
    ),
    renderToStaticMarkup(
      <AreaChart items={items} unit="visitors" ariaLabel="Devices" />
    ),
    renderToStaticMarkup(
      <PieChart
        rows={items}
        id="id"
        label="label"
        value="value"
        unit="visitors"
        ariaLabel="Devices"
      />
    ),
    renderToStaticMarkup(<Ranking items={items} />),
    renderToStaticMarkup(
      <Breakdown
        ariaLabel="Orders by status"
        total={6000}
        rows={items}
        id="id"
        label="label"
        value="value"
      />
    ),
  ]) {
    expect(markup).toContain('Desktop');
    expect(markup).not.toContain('Null ID');
    expect(markup).not.toContain('193');
    expect(markup).not.toContain('NaN');
  }
  const scatter = renderToStaticMarkup(
    <ScatterChart
      rows={[
        { id: 'a', label: 'Account A', x: 1, y: 2 },
        { id: missing, label: 'Null ID', x: 3, y: 4 },
        { id: 'b', label: missing, x: 5, y: 6 },
      ]}
      id="id"
      label="label"
      x="x"
      y="y"
      xLabel="Duration"
      yLabel="Revenue"
      xUnit="ms"
      yUnit="euros"
      ariaLabel="Revenue by duration"
    />
  );
  expect(scatter).toContain('Account A');
  expect(scatter).not.toContain('Null ID');
  expect(scatter).not.toContain('Duration 5 ms');
  const journey = renderToStaticMarkup(
    <JourneyChart
      ariaLabel="Paths"
      unit="users"
      paths={[
        {
          id: 'kept',
          steps: [{ event: 'Signed up', property: null }],
          count: 10,
          converted: null,
          truncated: false,
        },
        {
          id: 'no-steps',
          steps: null as unknown as [],
          count: 4,
          converted: null,
          truncated: false,
        },
        {
          id: 'null-step',
          steps: [null as unknown as { event: string; property: null }],
          count: 3,
          converted: null,
          truncated: false,
        },
        {
          id: 'missing',
          steps: [{ event: missing, property: null }],
          count: 5,
          converted: null,
          truncated: false,
        },
      ]}
    />
  );
  expect(journey).toContain('Signed up');
});

test('a unit with singular and plural forms fits each count', () => {
  const html = renderToStaticMarkup(
    <FunnelFlow
      ariaLabel="Signup"
      rows={[
        { id: 'visit', label: 'Visit', value: 3 },
        { id: 'signup', label: 'Signup', value: 1 },
      ]}
      id="id"
      label="label"
      value="value"
      unit={{ one: 'person', other: 'people' }}
    />
  );
  // The rendered text, without its tags.
  const text = html.split(/<[^>]*>/).join('');
  expect(text).toContain('3 people');
  expect(text).toContain('1 person');
  expect(text).not.toContain('1 people');
});

test('a funnel step without a count reads as zero in its actions', () => {
  const steps: { id: string; label: string; value: number }[] = JSON.parse(
    '[{"id":"visit","label":"Visit","value":3},{"id":"signup","label":"Signup","value":null}]'
  );
  const html = renderToStaticMarkup(
    <FunnelFlow
      ariaLabel="Signup"
      rows={steps}
      id="id"
      label="label"
      value="value"
      valueFormat={value => value.toFixed(1)}
      itemActions={step => [{ id: 'open', label: step.label, onSelect() {} }]}
    />
  );
  expect(html).toContain('0.0');
});

test('a loading funnel outlines the bars it will draw', () => {
  const html = renderToStaticMarkup(
    <FunnelChart
      loading
      unit="users"
      ariaLabel="Signup"
      steps={[]}
      series={[]}
    />
  );
  expect(html).toContain('data-mark="bar"');
});

test('a ranked list colors changes only when told which way is good', () => {
  function tones(favorableDirection?: 'up' | 'down') {
    const html = renderToStaticMarkup(
      <RankedList
        ariaLabel="Errors by service"
        rows={[{ service: 'api', errors: 12, before: 10 }]}
        id="service"
        label="service"
        value="errors"
        previous="before"
        favorableDirection={favorableDirection}
      />
    );
    return html.match(/data-tone="(\w+)"/)?.[1];
  }
  expect(tones()).toBe('neutral');
  expect(tones('up')).toBe('positive');
  expect(tones('down')).toBe('negative');
});

test('funnel, retention, and journey charts draw rows as they drew their own shapes', () => {
  const steps = [
    { id: 'visit', label: 'Visited' },
    { id: 'pay', label: 'Paid' },
  ];
  expect(
    renderToStaticMarkup(
      <FunnelChart
        ariaLabel="Funnel"
        unit="users"
        rows={[
          { plan: 'Free', step: 'visit', name: 'Visited', users: 100 },
          { plan: 'Free', step: 'pay', name: 'Paid', users: 20 },
          { plan: 'Trial', step: 'visit', name: 'Visited', users: 50 },
          { plan: 'Trial', step: 'pay', name: 'Paid', users: 25 },
        ]}
        id="step"
        label="name"
        value="users"
        group="plan"
      />
    )
  ).toBe(
    renderToStaticMarkup(
      <FunnelChart
        ariaLabel="Funnel"
        unit="users"
        steps={steps}
        series={[
          { id: 'Free', label: 'Free', values: [100, 20] },
          { id: 'Trial', label: 'Trial', values: [50, 25] },
        ]}
      />
    )
  );
  expect(
    renderToStaticMarkup(
      <RetentionChart
        ariaLabel="Retention"
        unit="users"
        rows={[0, 1, 2].map(week => ({
          cohort: 'Nov 2',
          size: 10,
          week,
          rate: 1 - week * 0.3,
          retained: 10 - week * 3,
          partial: week === 2,
        }))}
        group="cohort"
        cohortSize="size"
        offset="week"
        offsetLabel={row => `Week ${row.week}`}
        rate="rate"
        retained="retained"
        partial="partial"
      />
    )
  ).toBe(
    renderToStaticMarkup(
      <RetentionChart
        ariaLabel="Retention"
        unit="users"
        series={[
          {
            id: 'Nov 2',
            label: 'Nov 2',
            cohortSize: 10,
            points: [0, 1, 2].map(week => ({
              offset: week,
              label: `Week ${week}`,
              rate: 1 - week * 0.3,
              retainedCount: 10 - week * 3,
              incomplete: week === 2,
            })),
          },
        ]}
      />
    )
  );
  const events = ['Signed up', 'Subscribed'];
  expect(
    renderToStaticMarkup(
      <JourneyChart
        ariaLabel="Journey"
        unit="users"
        rows={[{ events, users: 40, outcome: 'converted' as const }]}
        path="events"
        count="users"
        outcome="outcome"
      />
    )
  ).toBe(
    renderToStaticMarkup(
      <JourneyChart
        ariaLabel="Journey"
        unit="users"
        paths={[
          {
            id: 'a',
            steps: events.map(event => ({ event, property: null })),
            count: 40,
            converted: true,
            truncated: false,
          },
        ]}
      />
    )
  );
});

test('a table shows what a row cannot do and values it cannot read', () => {
  const markup = renderToStaticMarkup(
    <Table
      ariaLabel="Accounts"
      rows={[{ id: 'a', name: 'Acme', renewal: new Date(NaN) }]}
      id="id"
      columns={[
        { id: 'name', label: 'Name', value: 'name' },
        { id: 'renewal', label: 'Renewal', value: 'renewal' },
      ]}
      itemActions={() => [
        { id: 'open', label: 'Open', disabled: true, onSelect: () => {} },
      ]}
    />
  );
  expect(markup).toContain('No value');
  // The row has no direct button for its disabled action, so its menu shows it.
  expect(markup).toMatch(/<button(?![^>]*aria-hidden)[^>]*more actions"/);
});

test('a journey keeps paths that differ only in how they ended', () => {
  const markup = renderToStaticMarkup(
    <JourneyChart
      ariaLabel="Paths"
      unit="users"
      rows={[
        { path: ['Signed up'], count: 40, outcome: 'converted' as const },
        { path: ['Signed up'], count: 60, outcome: 'dropped' as const },
      ]}
      path="path"
      count="count"
      outcome="outcome"
    />
  );
  expect(markup).toContain('Converted');
  expect(markup).toContain('Drop-off');
});

test('decimal parts that make up the whole leave no rest', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  for (const [total, values] of [
    [1, [0.7, 0.2, 0.1]],
    [0.3, [0.1, 0.2]],
  ] as const)
    expect(
      renderToStaticMarkup(
        <Breakdown
          ariaLabel="Share"
          total={total}
          rows={values.map(value => ({ id: `${value}`, value }))}
          id="id"
          label="id"
          value="value"
        />
      )
    ).not.toContain('Rest');
  expect(warn).not.toHaveBeenCalled();
  warn.mockRestore();
});

test('a table keeps its sort while the sorted column is hidden', () => {
  const markup = renderToStaticMarkup(
    <Table
      ariaLabel="Accounts"
      rows={[
        { id: 'a', name: 'Low', seats: 1 },
        { id: 'b', name: 'High', seats: 9 },
      ]}
      id="id"
      columns={[
        { id: 'name', label: 'Name', value: 'name' },
        { id: 'seats', label: 'Seats', type: 'number', value: 'seats' },
      ]}
      defaultSort={{ column: 'seats', direction: 'descending' }}
      columnVisibility={{ seats: false }}
    />
  );
  expect(markup).not.toContain('Seats');
  expect(markup.indexOf('High')).toBeLessThan(markup.indexOf('Low'));
});

test('a color legend marks its midpoint only inside its values', () => {
  function legend(domain: readonly [number, number]) {
    return renderToStaticMarkup(
      <ColorLegend scale={colorScale({ domain, midpoint: 0 })} />
    );
  }
  expect(legend([-10, 10])).toContain('inset-inline-start:50%');
  expect(legend([2, 10])).not.toContain('inset-inline-start:');
});

test('a table reads a timestamp formatted as a date on its own zone’s day', () => {
  const rows = [
    { id: 'day', at: '2026-03-02' },
    { id: 'text', at: '2026-03-02T23:30:00Z' },
    { id: 'date', at: new Date('2026-03-04T12:00:00Z') },
    { id: 'none', at: 'soon' },
  ];
  const markup = renderToStaticMarkup(
    <Table
      ariaLabel="Renewals"
      timeZone="Europe/Paris"
      rows={rows}
      id="id"
      columns={[
        { id: 'id', label: 'Name', value: 'id' },
        {
          id: 'at',
          label: 'Renewal',
          type: 'datetime',
          value: 'at',
          valueFormat: { kind: 'date' },
        },
      ]}
    />
  );
  expect(markup.match(/Mar \d, 2026/g)).toEqual([
    'Mar 2, 2026',
    'Mar 3, 2026',
    'Mar 4, 2026',
  ]);
  expect(markup).toContain('No value');
});

test('a funnel flow whose step grows shows no drop-off instead of a negative one', () => {
  const markup = renderToStaticMarkup(
    <FunnelFlow
      ariaLabel="Checkout"
      rows={[
        { step: 'Cart', visits: 400 },
        { step: 'Pay', visits: 500 },
        { step: 'Done', visits: 100 },
      ]}
      id="step"
      label="step"
      value="visits"
    />
  );
  expect(markup).toContain('No drop-off');
  expect(markup).not.toMatch(/[-\u2212]\d+%/);
});
