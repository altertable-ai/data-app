import {
  ChartAxis,
  ChartFrame,
  ChartLegend,
  ChartReferenceLine,
  DataWidget,
  scaleLinear,
} from '@altertable/data-app-react/ui';
import { formatCount, formatPercent } from '@altertable/data-app/format';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

interface Bin {
  start: number;
  end: number;
  count: number;
}

const BIN_WIDTH = 50;

const bins: Bin[] = [
  120, 610, 1480, 2150, 2010, 1620, 1190, 860, 620, 450, 330, 245, 180, 135,
  100, 76, 58, 44, 33, 25,
].map((count, index) => ({
  start: index * BIN_WIDTH,
  end: (index + 1) * BIN_WIDTH,
  count,
}));

const MAX_MS = bins.length * BIN_WIDTH;
const total = bins.reduce((sum, bin) => sum + bin.count, 0);
const maxCount = Math.max(...bins.map(bin => bin.count));
const p50 = percentile(0.5);
const p95 = percentile(0.95);

// Interpolates within the bin that holds the quantile, assuming responses
// spread evenly across each bin.
function percentile(quantile: number) {
  const target = quantile * total;
  let below = 0;
  for (const bin of bins) {
    if (below + bin.count >= target) {
      return bin.start + ((target - below) / bin.count) * BIN_WIDTH;
    }
    below += bin.count;
  }
  return MAX_MS;
}

const AXIS_HEIGHT = 28;
const PLOT_TOP = 20;
const TYPICAL = 'var(--atbl-chart-1)';
const SLOW = 'var(--atbl-negative, var(--atbl-danger))';

function ms(value: number) {
  return `${formatCount(Math.round(value))} ms`;
}

function isSlow(bin: Bin) {
  return bin.start >= p95;
}

const responseLegend = (
  <ChartLegend>
    <ChartLegend.Item group="typical">
      <ChartLegend.Marker kind="bar" color={TYPICAL} />
      <ChartLegend.Label>Up to p95</ChartLegend.Label>
    </ChartLegend.Item>
    <ChartLegend.Item group="slow">
      <ChartLegend.Marker kind="bar" color={SLOW} />
      <ChartLegend.Label>Slower than p95</ChartLegend.Label>
    </ChartLegend.Item>
  </ChartLegend>
);

export function AgentHistogram() {
  return (
    <DataWidget
      title="Histogram, by an authoring agent"
      headingLevel={3}
      description={`API response times over the last 24 hours, in ${BIN_WIDTH} ms bins. Half of requests finish within ${ms(p50)}; the slowest 5% take over ${ms(p95)}.`}
    >
      <ChartFrame
        loading={useLoading()}
        shape="columns"
        legend={responseLegend}
        group={bin => (isSlow(bin) ? 'slow' : 'typical')}
        ariaLabel="Distribution of API response times, in 50 ms bins"
        rows={bins}
        label={bin => `${formatCount(bin.start)}–${ms(bin.end)}`}
        reading={bin =>
          `Requests: ${formatCount(bin.count)}\nShare: ${formatPercent(bin.count / total, { maximumFractionDigits: 1 })}`
        }
        height={width => (width < 480 ? 220 : 280)}
      >
        {({ width, height, mark, measure }) => {
          const plotBottom = height - AXIS_HEIGHT;
          const y = scaleLinear({
            domain: [0, maxCount],
            range: [plotBottom, PLOT_TOP],
            tickCount: width < 480 ? 4 : 5,
          });
          const plotLeft =
            Math.max(...y.ticks.map(tick => measure(formatCount(tick)))) + 8;
          // Half the last tick label, so "1,000 ms" stays inside the frame.
          const plotRight = width - measure(ms(MAX_MS)) / 2;
          const x = scaleLinear({
            domain: [0, MAX_MS],
            range: [plotLeft, plotRight],
            tickCount: width < 480 ? 3 : 6,
          });
          return (
            <>
              <ChartAxis
                scale={y}
                side="left"
                at={plotLeft}
                grid={plotRight - plotLeft}
                format={formatCount}
              />
              <ChartAxis scale={x} side="bottom" at={plotBottom} format={ms} />
              {bins.map(bin => {
                const left = x(bin.start) + 1;
                const barWidth = Math.max(1, x(bin.end) - x(bin.start) - 2);
                return (
                  <g key={bin.start} {...mark(bin)}>
                    {/* Full-height target, so short tail bars stay easy to point at. */}
                    <rect
                      x={left}
                      y={PLOT_TOP}
                      width={barWidth}
                      height={plotBottom - PLOT_TOP}
                      style={{ fill: 'transparent' }}
                    />
                    <rect
                      x={left}
                      y={y(bin.count)}
                      width={barWidth}
                      height={plotBottom - y(bin.count)}
                      style={{ fill: isSlow(bin) ? SLOW : TYPICAL }}
                    />
                  </g>
                );
              })}
              <ChartReferenceLine
                scale={x}
                side="bottom"
                value={p50}
                span={[PLOT_TOP, plotBottom]}
                label={`p50 ${ms(p50)}`}
              />
              <ChartReferenceLine
                scale={x}
                side="bottom"
                value={p95}
                span={[PLOT_TOP, plotBottom]}
                label={`p95 ${ms(p95)}`}
              />
            </>
          );
        }}
      </ChartFrame>
    </DataWidget>
  );
}
