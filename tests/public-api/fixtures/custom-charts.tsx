import {
  ChartAxis,
  ChartFrame,
  Heatmap,
  injectDataAppStyles,
  PlotLabel,
  scaleBand,
  scaleLinear,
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
          items={goals}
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
                    <rect
                      {...mark(goal)}
                      x={x(0)}
                      y={y(goal.id)}
                      width={x(goal.won) - x(0)}
                      height={y.bandwidth}
                    />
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
        <output aria-label="Opened">{opened}</output>
        <output aria-label="Warnings">{warnings.join('\n')}</output>
      </main>
    </VisualizationProvider>
  );
}

createRoot(document.getElementById('root')!).render(<Fixture />);
