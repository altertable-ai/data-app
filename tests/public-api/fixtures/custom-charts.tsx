import {
  BeeswarmChart,
  BeeswarmTooltipContent,
  ChartAxis,
  ChartFrame,
  ChartLegend,
  ChartReferenceLine,
  Heatmap,
  HeatmapTooltipContent,
  injectDataAppStyles,
  PlotLabel,
  scaleBand,
  scaleLinear,
  scaleTime,
  VisualizationProvider,
} from '@altertable/data-app-react/ui';
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

injectDataAppStyles();

const sales = [
  { day: 'Mon', shift: 'Morning', orders: 12 },
  { day: 'Tue', shift: 'Morning', orders: 30 },
  { day: 'Wed', shift: 'Morning', orders: 0 },
  { day: 'Mon', shift: 'Evening', orders: 8 },
  // Tuesday evening has no row: it reads as missing, not zero.
  { day: 'Wed', shift: 'Evening', orders: 21 },
];

const work = [
  { id: 'migration', label: 'Migration', start: 0, end: 6 },
  { id: 'audit', label: 'Audit', start: 3, end: null },
];

const releases = [
  { name: 'v1', day: new Date('2026-03-03') },
  { name: 'v2', day: new Date('2026-03-10') },
];

const hires = [
  { name: '  ', team: 'Sales', joined: 0 },
  { name: 'Ada', team: 'Product', joined: new Date('2024-01-08') },
  { name: 'Ben', team: 'Engineering', joined: new Date('2024-01-08') },
  { name: 'Chloé', team: 'Engineering', joined: new Date('2024-01-09') },
  { name: 'Dev', team: 'Product', joined: new Date('2024-03-04') },
  { name: 'Elif', team: 'Engineering', joined: new Date('2024-06-17') },
  { name: 'Farah', team: '  ', joined: new Date('2024-06-18') },
  // Rows from SQL may hold null, or a number, where the type promises a date.
  { name: 'Unknown', team: 'Product', joined: null as unknown as Date },
  { name: 'Epoch', team: 'Product', joined: 1_700_000_000 },
];

// More requests than a short chart fits, even as small dots: dots keep their
// exact x, so about 120 requests on each duration stack higher than 100 pixels.
const requests = Array.from({ length: 597 }, (_, index) => ({
  route: index % 2 ? 'GET /query' : 'POST /query',
  ms: 1000 + (index % 5) * 100,
  status: index % 7 === 0 ? 'error' : 'ok',
}));

const scores = [
  { team: 'Unknown', score: new Date(NaN) },
  ...Array.from({ length: 50 }, (_, index) => ({
    team: `Team ${index + 1}`,
    score: 75,
  })),
];

const goals = [
  { id: 'north', region: 'North', won: 80, target: 100 },
  { id: 'south', region: 'South', won: 120, target: 100 },
];

function Fixture() {
  const [warnings, setWarnings] = useState<string[]>([]);
  const [opened, setOpened] = useState('');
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
      <main style={{ maxWidth: 640, padding: 24 }}>
        <Heatmap
          ariaLabel="Orders by shift"
          rows={sales}
          x="day"
          y="shift"
          value="orders"
          valueLabel="Orders"
          xFormat={day => `${day}.`}
          tooltip={reading => (
            <>
              <HeatmapTooltipContent reading={reading} />
              {reading.row === undefined && <span>Closed that shift</span>}
            </>
          )}
          itemActions={row => [
            {
              id: 'open',
              label: `Open ${row.day}`,
              onSelect: () => setOpened(`${row.shift} ${row.day}`),
            },
          ]}
        />
        <ChartFrame
          ariaLabel="Goals by region"
          rows={goals}
          label={goal => goal.region}
          reading={goal => `Won: ${goal.won}\nTarget: ${goal.target}`}
          height={120}
        >
          {({ width, height, mark }) => {
            const x = scaleLinear({ domain: [0, 120], range: [80, width] });
            const y = scaleBand({
              keys: goals.map(goal => goal.id),
              range: [0, height - 24],
            });
            return (
              <>
                <ChartAxis scale={x} side="bottom" at={height - 24} />
                {goals.map(goal => (
                  <g key={goal.id}>
                    <g
                      {...mark(goal)}
                      opacity={0.8}
                      style={goal.id === 'north' ? { opacity: 0.7 } : undefined}
                    >
                      <rect
                        x={x(0)}
                        y={y(goal.id)}
                        width={x(goal.won) - x(0)}
                        height={y.bandwidth}
                      />
                    </g>
                    <PlotLabel
                      x={x(goal.won) + 4}
                      y={y(goal.id)}
                      anchor="start"
                    >
                      {goal.won}
                    </PlotLabel>
                  </g>
                ))}
                {/* Raw text skips the shared label treatment. */}
                <text x={0} y={12}>
                  Goals
                </text>
              </>
            );
          }}
        </ChartFrame>
        <div>
          <ChartFrame
            ariaLabel="Open work"
            rows={work}
            label={task => task.label}
            reading={task => (task.end === null ? 'Ongoing' : 'Done')}
            height={100}
            group={task => (task.end === null ? 'ongoing' : 'done')}
            legend={
              <ChartLegend align="end">
                <ChartLegend.Item group="done">
                  <ChartLegend.Marker kind="square" />
                  <ChartLegend.Label>Done</ChartLegend.Label>
                </ChartLegend.Item>
                <ChartLegend.Item group="ongoing">
                  <ChartLegend.Marker kind="square" hollow />
                  <ChartLegend.Label>Ongoing</ChartLegend.Label>
                </ChartLegend.Item>
              </ChartLegend>
            }
          >
            {({ width, height, mark, inGroup, ongoingFill }) => {
              const x = scaleLinear({ domain: [0, 10], range: [0, width] });
              const y = scaleBand({
                keys: work.map(task => task.id),
                range: [0, height],
              });
              return (
                <>
                  {work.map(task => (
                    <rect
                      key={task.id}
                      {...mark(task)}
                      x={x(task.start)}
                      y={y(task.id)}
                      width={x(task.end ?? 8) - x(task.start)}
                      height={y.bandwidth}
                      style={{
                        fill:
                          task.end === null
                            ? ongoingFill('var(--atbl-chart-2)')
                            : 'var(--atbl-chart-1)',
                      }}
                    />
                  ))}
                  {/* A guide that belongs to the done tasks but is no mark. */}
                  <line
                    {...inGroup('done')}
                    x1={0}
                    x2={width}
                    y1={height / 2}
                    y2={height / 2}
                    style={{ stroke: 'var(--atbl-chart-1)' }}
                  />
                  <ChartReferenceLine
                    scale={x}
                    side="bottom"
                    value={8}
                    span={[0, height]}
                    label="Now"
                  />
                </>
              );
            }}
          </ChartFrame>
          {/* A legend beside the frame instead of in its legend slot. */}
          <ChartLegend>
            <ChartLegend.Item>
              <ChartLegend.Marker kind="square" />
              <ChartLegend.Label>Tasks</ChartLegend.Label>
            </ChartLegend.Item>
          </ChartLegend>
        </div>
        <ChartFrame
          ariaLabel="Release days"
          rows={releases}
          label={release => release.name}
          reading={release => release.day.toISOString().slice(0, 10)}
          height={60}
        >
          {({ width, height, mark }) => {
            const x = scaleTime({
              domain: [new Date('2026-03-01'), new Date('2026-03-15')],
              range: [0, width],
            });
            return (
              <>
                <ChartAxis
                  scale={x}
                  side="bottom"
                  at={height - 20}
                  format={date => `Day ${date.getUTCDate()}`}
                />
                {releases.map(release => (
                  <circle
                    key={release.name}
                    {...mark(release)}
                    cx={x(release.day)}
                    cy={16}
                    r={5}
                  />
                ))}
              </>
            );
          }}
        </ChartFrame>
        <ChartFrame
          ariaLabel="Release days, down"
          rows={releases}
          label={release => release.name}
          reading={release => release.day.toISOString().slice(0, 10)}
          height={240}
        >
          {({ height, mark }) => {
            const y = scaleTime({
              domain: [new Date('2026-03-01'), new Date('2026-03-15')],
              range: [8, height - 8],
            });
            return (
              <>
                <ChartAxis scale={y} side="left" at={64} />
                {releases.map(release => (
                  <circle
                    key={release.name}
                    {...mark(release)}
                    cx={96}
                    cy={y(release.day)}
                    r={5}
                  />
                ))}
              </>
            );
          }}
        </ChartFrame>
        <BeeswarmChart
          ariaLabel="Join dates"
          rows={hires}
          label="name"
          x="joined"
          xLabel="Joined"
          unit={{ one: 'person', other: 'people' }}
          group="team"
          height={120}
          itemActions={hire => [
            {
              id: 'open',
              label: `Open ${hire.name}`,
              onSelect: () => setOpened(hire.name),
            },
          ]}
        />
        <BeeswarmChart
          ariaLabel="Request latency"
          rows={requests}
          label="route"
          x="ms"
          xLabel="Duration"
          xUnit="ms"
          unit={{ one: 'request', other: 'requests' }}
          group="status"
          height={100}
          tooltip={reading => (
            <>
              <BeeswarmTooltipContent reading={reading} />
              {reading.kind === 'rows' && <span>Grouped to fit</span>}
            </>
          )}
        />
        <BeeswarmChart
          ariaLabel="Team scores"
          rows={scores}
          label="team"
          group="team"
          x="score"
          xLabel="Score"
          xFormat={value => `${value}%`}
          unit="teams"
          height={100}
        />
        <output aria-label="Opened">{opened}</output>
        <output aria-label="Warnings">{warnings.join('\n')}</output>
      </main>
    </VisualizationProvider>
  );
}

createRoot(document.getElementById('root')!).render(<Fixture />);
