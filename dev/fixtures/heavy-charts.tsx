import { Grid, GridItem, Stack } from '@altertable/data-app-react';
import {
  BarChart,
  DataWidget,
  LineChart,
  ScatterChart,
  injectDataAppStyles,
  useChartCursorGroup,
  type ChartCursorGroup,
} from '@altertable/data-app-react/ui';
import { applyAppearance } from '@altertable/data-app/appearance';
import { createRoot } from 'react-dom/client';

// The workload `bun run perf` measures: a dashboard with many long charts,
// like the pages behind #169, #201, and #204. `?samples=` changes the length.
const samples = Number(
  new URLSearchParams(location.search).get('samples') ?? 2160
);
const start = Date.UTC(2026, 0, 1);
const hour = 3_600_000;

injectDataAppStyles();
applyAppearance({ theme: 'light' });

/** Deterministic noise, so every run renders the same data. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

function hourlySeries(seed: number) {
  const next = random(seed);
  return Array.from({ length: samples }, (_, index) => {
    const time = start + index * hour;
    const daily = Math.sin((index / 24) * Math.PI * 2);
    return {
      id: String(time),
      label: `${new Date(time).toISOString().slice(5, 13).replace('T', ' ')}h`,
      time,
      value: Math.round(1000 + daily * 300 + next() * 200),
    };
  });
}

const lines = [1, 2, 3, 4].map(seed => hourlySeries(seed));
const bars = [5, 6, 7, 8].map(seed => hourlySeries(seed));
const nextPoint = random(9);
const points = Array.from({ length: samples }, (_, index) => ({
  id: String(index),
  label: `Account ${index}`,
  x: Math.round(nextPoint() * 1000),
  y: Math.round(nextPoint() * 1000),
}));

type ChartsProps = { cursorGroup: ChartCursorGroup };

function LineCharts({ cursorGroup }: ChartsProps) {
  return lines.map((items, index) => (
    <GridItem key={index}>
      <DataWidget title={`Requests ${index + 1}`}>
        <LineChart
          items={items}
          unit="requests"
          ariaLabel={`Hourly requests ${index + 1}`}
          cursorGroup={cursorGroup}
        />
      </DataWidget>
    </GridItem>
  ));
}

function BarCharts({ cursorGroup }: ChartsProps) {
  return bars.map((items, index) => (
    <GridItem key={index}>
      <DataWidget title={`Jobs ${index + 1}`}>
        <BarChart
          items={items}
          unit="jobs"
          ariaLabel={`Hourly jobs ${index + 1}`}
          cursorGroup={cursorGroup}
        />
      </DataWidget>
    </GridItem>
  ));
}

function HeavyCharts() {
  const cursorGroup = useChartCursorGroup();
  return (
    <Stack>
      <Grid columns={2} minItemWidth="wide">
        <LineCharts cursorGroup={cursorGroup} />
        <BarCharts cursorGroup={cursorGroup} />
        <GridItem span={2}>
          <DataWidget title="Accounts">
            <ScatterChart
              rows={points}
              id="id"
              label="label"
              x="x"
              y="y"
              xLabel="Queries"
              yLabel="Storage"
              xUnit="queries"
              yUnit="GB"
              ariaLabel="Queries and storage by account"
            />
          </DataWidget>
        </GridItem>
      </Grid>
    </Stack>
  );
}

createRoot(document.getElementById('root')!).render(<HeavyCharts />);
