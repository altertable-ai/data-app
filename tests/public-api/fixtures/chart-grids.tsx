import {
  AreaChart,
  BarChart,
  LineChart,
  ComposedChart,
  ScatterChart,
  RetentionChart,
  FunnelChart,
  injectDataAppStyles,
} from '@altertable/data-app-react/ui';
import { applyAppearance } from '@altertable/data-app/appearance';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';

injectDataAppStyles();
const items = [0, 50, 100].map((value, index) => ({
  id: String(index),
  label: `Sample ${index}`,
  value,
}));
const dailyItems = [29, 30, 31, 32].map((day, index) => {
  const time = Date.UTC(2026, 10, day);
  return {
    id: String(index),
    label: new Date(time).toISOString().slice(0, 10),
    value: index + 1,
    time,
  };
});
const longDailyItems = Array.from({ length: 60 }, (_, index) => {
  const time = Date.UTC(2026, 9, 3 + index);
  return {
    id: String(index),
    label: new Date(time).toISOString().slice(0, 10),
    value: (index * 7) % 11,
    time,
  };
});
const currencyItems = [
  { id: 'compute', label: 'Compute', value: 7200 },
  { id: 'storage', label: 'Storage', value: 4800 },
  { id: 'logging', label: 'Logging', value: 0 },
];
const retention = [
  {
    id: 'cohort',
    label: 'Cohort',
    cohortSize: 100,
    points: [1, 0.7, 0.3].map((rate, offset) => ({
      offset,
      label: `Day ${offset}`,
      rate,
      retainedCount: rate * 100,
    })),
  },
];
function Example() {
  const [grid, setGrid] = useState(true);
  const [dailyLoaded, setDailyLoaded] = useState(false);
  const [selectedService, setSelectedService] = useState('');
  const gridProps = grid ? {} : { horizontalGrid: false };
  return (
    <>
      <button onClick={() => setGrid(value => !value)}>Toggle grids</button>
      <button onClick={() => applyAppearance({ theme: 'dark' })}>
        Dark theme
      </button>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
          gap: 24,
        }}
      >
        <BarChart
          {...gridProps}
          items={items}
          unit="requests"
          ariaLabel="Grid bar"
        />
        <div>
          <output aria-label="Selected service">{selectedService}</output>
          <BarChart
            {...gridProps}
            items={currencyItems}
            unit="USD"
            ariaLabel="Currency bar"
            scrollToEnd={false}
            showYAxis
            valueFormat={{ kind: 'currency', currency: 'USD' }}
            itemActions={item => [
              {
                id: 'inspect',
                label: 'Inspect',
                onSelect: () => setSelectedService(item.label),
              },
            ]}
          />
        </div>
        <BarChart
          {...gridProps}
          items={items}
          unit="requests"
          ariaLabel="Count value axis"
          showYAxis
          valueFormat={{ kind: 'count' }}
        />
        <BarChart
          {...gridProps}
          items={items.map(item => ({ ...item, value: item.value / 100 }))}
          unit="conversion"
          ariaLabel="Ratio value axis"
          showYAxis
          valueFormat={{ kind: 'ratio' }}
        />
        <LineChart
          {...gridProps}
          items={items}
          unit="requests"
          ariaLabel="Grid line"
        />
        <AreaChart
          {...gridProps}
          items={items}
          unit="requests"
          ariaLabel="Grid area"
        />
        <ComposedChart {...gridProps} data={items} ariaLabel="Grid composed">
          <ComposedChart.XAxis dataKey="label" />
          <ComposedChart.YAxis />
          <ComposedChart.Area dataKey="value" />
          <ComposedChart.Tooltip />
        </ComposedChart>
        <ScatterChart
          {...gridProps}
          rows={items.map(item => ({ ...item, x: item.value, y: item.value }))}
          id="id"
          label="label"
          x="x"
          y="y"
          xLabel="Traffic"
          yLabel="Latency"
          xUnit="requests"
          yUnit="ms"
          ariaLabel="Grid scatter"
        />
        <RetentionChart
          {...gridProps}
          series={retention}
          unit="users"
          ariaLabel="Grid retention"
        />
        <FunnelChart
          {...gridProps}
          steps={items.map(item => ({ id: item.id, label: item.label }))}
          series={[{ id: 'visits', label: 'Visits', values: [100, 70, 30] }]}
          unit="users"
          ariaLabel="Grid funnel"
        />
        <ComposedChart data={items} ariaLabel="Authored grid">
          <ComposedChart.XAxis dataKey="label" />
          <ComposedChart.YAxis />
          {/* oxlint-disable-next-line react/jsx-no-useless-fragment -- Charts find grids nested in fragments. */}
          <>
            <ComposedChart.CartesianGrid strokeDasharray="3 3" />
          </>
          <ComposedChart.Line dataKey="value" />
        </ComposedChart>
      </div>
      <LineChart items={items} unit="requests" ariaLabel="Wide line" />
      <BarChart
        items={items}
        unit="requests"
        ariaLabel="Wide bar"
        showYAxis
        valueFormat={{ kind: 'count' }}
      />
      <button onClick={() => setDailyLoaded(value => !value)}>
        {dailyLoaded ? 'Clear daily results' : 'Load daily results'}
      </button>
      <LineChart
        items={dailyLoaded ? longDailyItems : []}
        unit="orders"
        ariaLabel="Loaded daily line"
      />
      <AreaChart
        items={dailyLoaded ? longDailyItems : []}
        unit="orders"
        ariaLabel="Loaded daily area"
      />
      <LineChart items={dailyItems} unit="orders" ariaLabel="Daily line" />
      <BarChart items={dailyItems} unit="orders" ariaLabel="Daily bar" />
      <LineChart
        items={longDailyItems}
        unit="orders"
        ariaLabel="Long daily line"
      />
      <BarChart
        items={longDailyItems}
        unit="orders"
        ariaLabel="Long daily bar"
      />
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Example />);
