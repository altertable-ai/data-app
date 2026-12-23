import {
  BeeswarmChart,
  Chart,
  injectDataAppStyles,
  Table,
  useChartLink,
  VisualizationProvider,
} from '@altertable/data-app-react/ui';
import { Visualization } from '@altertable/data-app-visualization';
import { parseVisualization } from '@altertable/data-app-visualization/spec';
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

injectDataAppStyles();

/** Midnights in New York, where clocks skip an hour on March 8. */
const days = [
  '2026-03-07T05:00:00Z',
  '2026-03-08T05:00:00Z',
  '2026-03-09T04:00:00Z',
  '2026-03-10T04:00:00Z',
].map((start, index) => ({ start: new Date(start), orders: 10 + index }));

const dates = days.map(({ start, orders }) => ({
  date: start.toISOString().slice(0, 10),
  orders,
}));

/** Every hour of New York's March 8. */
const hours = Array.from({ length: 23 }, (_, index) => ({
  start: new Date(Date.parse('2026-03-08T05:00:00Z') + index * 3_600_000),
  orders: index,
}));

function UnknownZone() {
  const [warnings, setWarnings] = useState<string[]>([]);
  const reportWarning = useMemo(
    () => ({
      warn: (_kind: string, _name: string, message: string) =>
        setWarnings(current =>
          current.includes(message) ? current : [...current, message]
        ),
      clear: () => {},
    }),
    []
  );
  return (
    <VisualizationProvider reportWarning={reportWarning}>
      <Chart
        ariaLabel="Orders in an unknown zone"
        rows={hours}
        x="start"
        timeZone="Europe/Pari"
        series={[{ id: 'orders', label: 'Orders', value: 'orders' }]}
      />
      <output aria-label="Warnings">{warnings}</output>
    </VisualizationProvider>
  );
}

function LinkedDays() {
  const link = useChartLink();
  return (
    <>
      <Chart
        ariaLabel="Orders by calendar date"
        rows={dates}
        x="date"
        timeZone="America/New_York"
        link={link}
        series={[{ id: 'orders', label: 'Orders', value: 'orders' }]}
      />
      <Table
        ariaLabel="Dates"
        id="date"
        rows={dates}
        columns={[
          { id: 'date', type: 'datetime', label: 'Date', value: 'date' },
          { id: 'orders', type: 'number', label: 'Orders', value: 'orders' },
        ]}
        timeZone="America/New_York"
        link={link}
      />
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <main style={{ maxWidth: 900, padding: 24 }}>
    <Chart
      ariaLabel="Orders by day"
      rows={days}
      x="start"
      timeZone="America/New_York"
      series={[{ id: 'orders', label: 'Orders', mark: 'bar', value: 'orders' }]}
    />
    <LinkedDays />
    <Chart
      ariaLabel="Orders by day in Havana"
      // Its clock skips midnight on March 8.
      rows={dates}
      x="date"
      timeZone="America/Havana"
      series={[{ id: 'orders', label: 'Orders', value: 'orders' }]}
    />
    <UnknownZone />
    <Chart
      ariaLabel="Orders by hour"
      rows={hours}
      x="start"
      timeZone="America/New_York"
      series={[{ id: 'orders', label: 'Orders', value: 'orders' }]}
    />
    <BeeswarmChart
      ariaLabel="Orders"
      rows={hours.map(row => ({ ...row, name: `Order ${row.orders}` }))}
      label="name"
      x="start"
      xLabel="Placed"
      unit="orders"
      timeZone="America/New_York"
    />
    <Visualization
      ariaLabel="Signups"
      {...parseVisualization({
        rows: [
          { name: 'Ada', joined: '2026-03-07' },
          { name: 'Sam', joined: '2026-03-09' },
        ],
        spec: {
          type: 'beeswarm',
          label: 'name',
          x: 'joined',
          xLabel: 'Joined',
          unit: 'people',
          timeZone: 'America/New_York',
        },
      })}
    />
  </main>
);
