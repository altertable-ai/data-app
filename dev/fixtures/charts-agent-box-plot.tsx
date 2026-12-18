import {
  ChartAxis,
  ChartFrame,
  ChartLegend,
  DataWidget,
  scaleBand,
  scaleLinear,
} from '@altertable/data-app-react/ui';
import { formatNumber } from '@altertable/data-app/format';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

interface PlanOrderValues {
  plan: string;
  min: number;
  p25: number;
  median: number;
  mean: number;
  p75: number;
  max: number;
}

// Pre-aggregated order values in dollars. Right-skewed, so each mean sits
// above its median.
const plans: PlanOrderValues[] = [
  { plan: 'Starter', min: 8, p25: 22, median: 35, mean: 41, p75: 52, max: 140 },
  { plan: 'Basic', min: 15, p25: 40, median: 62, mean: 71, p75: 90, max: 260 },
  {
    plan: 'Plus',
    min: 30,
    p25: 85,
    median: 120,
    mean: 138,
    p75: 170,
    max: 480,
  },
  {
    plan: 'Pro',
    min: 60,
    p25: 160,
    median: 230,
    mean: 262,
    p75: 320,
    max: 820,
  },
  {
    plan: 'Enterprise',
    min: 150,
    p25: 420,
    median: 610,
    mean: 705,
    p75: 880,
    max: 1650,
  },
];

const ROW_HEIGHT = 44;
const AXIS_HEIGHT = 28;
const LABEL_GAP = 12;
const BOX = 'var(--atbl-chart-1)';
const CENTER = 'var(--atbl-text)';
const WHISKER = 'var(--atbl-muted)';

function usd(value: number) {
  return formatNumber(value, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

function usdTick(value: number) {
  return formatNumber(value, {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  });
}

function reading(row: PlanOrderValues) {
  return [
    `Min: ${usd(row.min)}`,
    `25th percentile: ${usd(row.p25)}`,
    `Median: ${usd(row.median)}`,
    `Mean: ${usd(row.mean)}`,
    `75th percentile: ${usd(row.p75)}`,
    `Max: ${usd(row.max)}`,
  ].join('\n');
}

const boxLegend = (
  <ChartLegend>
    <ChartLegend.Item>
      <ChartLegend.Marker kind="line" color={WHISKER} />
      <ChartLegend.Label>Min to max</ChartLegend.Label>
    </ChartLegend.Item>
    <ChartLegend.Item>
      <ChartLegend.Marker kind="square" color={BOX} />
      <ChartLegend.Label>Middle half (25th–75th)</ChartLegend.Label>
    </ChartLegend.Item>
    <ChartLegend.Item>
      <ChartLegend.Marker kind="line" color={CENTER} />
      <ChartLegend.Label>Median</ChartLegend.Label>
    </ChartLegend.Item>
    <ChartLegend.Item>
      <ChartLegend.Marker kind="point" color={CENTER} hollow />
      <ChartLegend.Label>Mean</ChartLegend.Label>
    </ChartLegend.Item>
  </ChartLegend>
);

export function AgentBoxPlot() {
  return (
    <DataWidget
      title="Box plot, by an authoring agent"
      headingLevel={3}
      description="Order value distribution by plan: range, middle half, median, and mean."
    >
      <ChartFrame
        loading={useLoading()}
        shape="rows"
        legend={boxLegend}
        ariaLabel="Order value distribution by plan"
        rows={plans}
        label={row => row.plan}
        reading={reading}
        height={plans.length * ROW_HEIGHT + AXIS_HEIGHT}
      >
        {({ width, height, mark, measure }) => {
          const plotBottom = height - AXIS_HEIGHT;
          const plotLeft =
            Math.max(...plans.map(row => measure(row.plan))) + LABEL_GAP;
          const maxValue = Math.max(...plans.map(row => row.max));
          // Room for the last tick's label, centered on the plot's right edge.
          const plotRight = width - measure(usdTick(maxValue)) / 2 - 4;
          const x = scaleLinear({
            domain: [0, maxValue],
            range: [plotLeft, plotRight],
            // About one tick per 80 pixels, so compact labels never touch.
            tickCount: Math.max(2, Math.floor((plotRight - plotLeft) / 120)),
          });
          const y = scaleBand({
            keys: plans.map(row => row.plan),
            range: [0, plotBottom],
          });
          const boxHeight = Math.min(22, y.bandwidth * 0.6);
          const capHeight = boxHeight / 2;
          return (
            <>
              <ChartAxis
                scale={x}
                side="bottom"
                at={plotBottom}
                grid={plotBottom}
                format={usdTick}
              />
              <ChartAxis scale={y} side="left" at={plotLeft} grid={0} />
              {plans.map(row => {
                const cy = y(row.plan) + y.bandwidth / 2;
                const boxTop = cy - boxHeight / 2;
                return (
                  <g key={row.plan} {...mark(row)}>
                    <rect
                      x={plotLeft}
                      y={y(row.plan)}
                      width={plotRight - plotLeft}
                      height={y.bandwidth}
                      style={{ fill: 'transparent' }}
                    />
                    <line
                      x1={x(row.min)}
                      x2={x(row.max)}
                      y1={cy}
                      y2={cy}
                      strokeWidth={1.5}
                      style={{ stroke: WHISKER }}
                    />
                    {[row.min, row.max].map(value => (
                      <line
                        key={value}
                        x1={x(value)}
                        x2={x(value)}
                        y1={cy - capHeight / 2}
                        y2={cy + capHeight / 2}
                        strokeWidth={1.5}
                        style={{ stroke: WHISKER }}
                      />
                    ))}
                    <rect
                      x={x(row.p25)}
                      y={boxTop}
                      width={Math.max(1, x(row.p75) - x(row.p25))}
                      height={boxHeight}
                      rx={2}
                      strokeWidth={1.5}
                      style={{ fill: BOX, fillOpacity: 0.35, stroke: BOX }}
                    />
                    <line
                      x1={x(row.median)}
                      x2={x(row.median)}
                      y1={boxTop - 2}
                      y2={boxTop + boxHeight + 2}
                      strokeWidth={2.5}
                      style={{ stroke: CENTER }}
                    />
                    <circle
                      cx={x(row.mean)}
                      cy={cy}
                      r={4}
                      strokeWidth={2}
                      style={{
                        fill: 'var(--atbl-surface, white)',
                        stroke: CENTER,
                      }}
                    />
                  </g>
                );
              })}
            </>
          );
        }}
      </ChartFrame>
    </DataWidget>
  );
}
