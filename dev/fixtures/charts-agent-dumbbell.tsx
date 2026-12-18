import {
  ChartAxis,
  ChartFrame,
  ChartLegend,
  DataWidget,
  scaleBand,
  scaleLinear,
  type ExplorationAction,
} from '@altertable/data-app-react/ui';
import { formatMetric } from '@altertable/data-app/format';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

interface CountryRate {
  country: string;
  before: number;
  after: number;
  change: number;
}

const rates: CountryRate[] = [
  ['France', 0.032, 0.041],
  ['Germany', 0.045, 0.038],
  ['Spain', 0.021, 0.029],
  ['Italy', 0.028, 0.026],
  ['Brazil', 0.015, 0.024],
  ['Japan', 0.058, 0.052],
  ['Canada', 0.04, 0.047],
  ['Mexico', 0.019, 0.017],
]
  .map(([country, before, after]) => ({
    country: String(country),
    before: Number(before),
    after: Number(after),
    change: Number(after) - Number(before),
  }))
  .sort((a, b) => b.change - a.change);

const LABEL_WIDTH = 80;
const AXIS_HEIGHT = 28;
const IMPROVED = 'var(--atbl-positive)';
const DECLINED = 'var(--atbl-negative, var(--atbl-danger))';

function percent(value: number) {
  return formatMetric(value, { kind: 'ratio', maximumFractionDigits: 1 });
}

function points(value: number) {
  return `${value >= 0 ? '+' : '−'}${(Math.abs(value) * 100).toFixed(1)} pts`;
}

function tone(row: CountryRate) {
  return row.change >= 0 ? IMPROVED : DECLINED;
}

function logCountry(row: CountryRate): readonly ExplorationAction[] {
  return [
    {
      id: 'log-country',
      label: 'Log country',
      primary: true,
      onSelect: () => {
        console.log('Country selected', row);
      },
    },
  ];
}

const changeLegend = (
  <ChartLegend>
    <ChartLegend.Item>
      <ChartLegend.Marker kind="point" color="var(--atbl-muted)" hollow />
      <ChartLegend.Label>Before</ChartLegend.Label>
    </ChartLegend.Item>
    <ChartLegend.Item group="improved">
      <ChartLegend.Marker kind="point" color={IMPROVED} />
      <ChartLegend.Label>After, improved</ChartLegend.Label>
    </ChartLegend.Item>
    <ChartLegend.Item group="declined">
      <ChartLegend.Marker kind="point" color={DECLINED} />
      <ChartLegend.Label>After, declined</ChartLegend.Label>
    </ChartLegend.Item>
  </ChartLegend>
);

export function AgentDumbbell() {
  return (
    <DataWidget
      title="Dumbbell, by an authoring agent"
      headingLevel={3}
      description="Conversion rate before and after the redesign, by country, sorted by change."
    >
      <ChartFrame
        loading={useLoading()}
        shape="rows"
        legend={changeLegend}
        group={row => (row.change >= 0 ? 'improved' : 'declined')}
        ariaLabel="Conversion rate before and after the redesign, by country"
        items={rates}
        label={row => row.country}
        reading={row =>
          `Before: ${percent(row.before)}\nAfter: ${percent(row.after)}\nChange: ${points(row.change)}`
        }
        itemActions={logCountry}
        height={rates.length * 36 + AXIS_HEIGHT}
      >
        {({ width, height, mark }) => {
          const plotBottom = height - AXIS_HEIGHT;
          const x = scaleLinear({
            domain: [0, 0.07],
            range: [LABEL_WIDTH, width - 12],
          });
          const y = scaleBand({
            keys: rates.map(row => row.country),
            range: [0, plotBottom],
          });
          return (
            <>
              <ChartAxis
                scale={x}
                side="bottom"
                at={plotBottom}
                grid={plotBottom}
                format={percent}
              />
              <ChartAxis scale={y} side="left" at={LABEL_WIDTH} grid={0} />
              {rates.map(row => {
                const cy = y(row.country) + y.bandwidth / 2;
                return (
                  <g key={row.country} {...mark(row)}>
                    <rect
                      x={0}
                      y={y(row.country)}
                      width={width}
                      height={y.bandwidth}
                      style={{ fill: 'transparent' }}
                    />
                    <line
                      x1={x(row.before)}
                      x2={x(row.after)}
                      y1={cy}
                      y2={cy}
                      strokeWidth={3}
                      style={{ stroke: tone(row) }}
                    />
                    <circle
                      cx={x(row.before)}
                      cy={cy}
                      r={6}
                      strokeWidth={2}
                      style={{
                        fill: 'var(--atbl-surface, white)',
                        stroke: tone(row),
                      }}
                    />
                    <circle
                      cx={x(row.after)}
                      cy={cy}
                      r={6}
                      style={{ fill: tone(row) }}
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
