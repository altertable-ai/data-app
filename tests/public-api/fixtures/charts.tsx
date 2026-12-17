import {
  Chart,
  injectDataAppStyles,
  useChartLink,
} from '@altertable/data-app-react/ui';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';

injectDataAppStyles();
const day = 86_400_000;
const days = [2.4, 2.8, 3.34, 3.1, 0.87].map((seconds, index) => ({
  day: new Date(Date.UTC(2026, 11, 1) + index * day),
  seconds,
  previous: index === 4 ? 2.9 : 2.5,
  errors: index + 1,
}));
const countries = [
  { country: 'France', revenue: 120 },
  { country: 'Japan', revenue: 80 },
  { country: 'France', revenue: 999 },
];

function seconds(value: number) {
  return `${value.toFixed(2)}s`;
}

function Example() {
  const link = useChartLink();
  const [opened, setOpened] = useState('none');
  const [range, setRange] = useState('none');
  return (
    <>
      <Chart
        ariaLabel="Load time"
        link={link}
        rows={days}
        x={row => row.day}
        valueFormat={seconds}
        series={[
          {
            id: 'load',
            label: 'Load time',
            mark: 'area',
            value: row => row.seconds,
            previous: row => row.previous,
            callouts: ['max', 'last'],
          },
          {
            id: 'errors',
            label: 'Errors',
            mark: 'bar',
            axis: 'end',
            value: row => row.errors,
            valueFormat: { kind: 'count' },
          },
        ]}
      />
      <Chart
        ariaLabel="Errors"
        link={link}
        rows={days}
        x={row => row.day}
        series={[{ id: 'errors', label: 'Errors', value: row => row.errors }]}
      />
      <Chart
        ariaLabel="Range selection"
        rows={days}
        x={row => row.day}
        onRangeSelect={({ start, end }) =>
          setRange(`${start.toISOString()}–${end.toISOString()}`)
        }
        series={[{ id: 'load', label: 'Load', value: row => row.seconds }]}
      />
      <Chart
        ariaLabel="Revenue by country"
        rows={countries}
        x={row => row.country}
        itemActions={row => [
          {
            id: 'open',
            label: `Open ${row.country}`,
            onSelect: () => setOpened(row.country),
          },
        ]}
        series={[
          {
            id: 'revenue',
            label: 'Revenue',
            mark: 'bar',
            value: row => row.revenue,
          },
        ]}
      />
      <output aria-label="Opened">{opened}</output>
      <output aria-label="Selected range">{range}</output>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Example />);
