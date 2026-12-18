import {
  ChartFrame,
  ChartLegend,
  DataWidget,
  PlotLabel,
  scaleLinear,
  type ChartFrameState,
} from '@altertable/data-app-react/ui';
import { formatMetric } from '@altertable/data-app/format';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

interface ChannelRate {
  channel: string;
  q3: number;
  q4: number;
  change: number;
}

const channels: ChannelRate[] = (
  [
    ['Email', 0.042, 0.051],
    ['Paid search', 0.031, 0.028],
    ['Organic search', 0.027, 0.034],
    ['Social', 0.012, 0.015],
    ['Referral', 0.038, 0.036],
    ['Display', 0.006, 0.005],
    ['Affiliate', 0.022, 0.029],
    ['Direct', 0.035, 0.037],
  ] as const
)
  .map(([channel, q3, q4]) => ({ channel, q3, q4, change: q4 - q3 }))
  // Keyboard order follows the Q4 column, top to bottom.
  .sort((a, b) => b.q4 - a.q4);

const IMPROVED = 'var(--atbl-positive)';
const DECLINED = 'var(--atbl-negative, var(--atbl-danger))';

const HEADER_Y = 12;
const PLOT_TOP = 36;
const PLOT_BOTTOM_PADDING = 12;
const ROW_SPACING = 30;
/** Smallest vertical distance between two label centers in one column. */
const LABEL_STEP = 16;
/** Gap between a column's dots and its labels, and between a name and its value. */
const GAP = 8;
/** Narrowest run the lines need between the columns to read as slopes. */
const MIN_SLOPE_WIDTH = 64;

function percent(value: number) {
  return formatMetric(value, { kind: 'ratio', maximumFractionDigits: 1 });
}

function points(value: number) {
  return `${value >= 0 ? '+' : '−'}${(Math.abs(value) * 100).toFixed(1)} pts`;
}

function trend(row: ChannelRate) {
  return row.change >= 0 ? 'improved' : 'declined';
}

function tone(row: ChannelRate) {
  return row.change >= 0 ? IMPROVED : DECLINED;
}

const trendLegend = (
  <ChartLegend>
    <ChartLegend.Item group="improved">
      <ChartLegend.Marker kind="line" color={IMPROVED} />
      <ChartLegend.Label>Improved</ChartLegend.Label>
    </ChartLegend.Item>
    <ChartLegend.Item group="declined">
      <ChartLegend.Marker kind="line" color={DECLINED} />
      <ChartLegend.Label>Declined</ChartLegend.Label>
    </ChartLegend.Item>
  </ChartLegend>
);

export function AgentSlope() {
  return (
    <DataWidget
      title="Slope chart, by an authoring agent"
      headingLevel={3}
      description="Conversion rate by marketing channel, Q3 against Q4."
    >
      <ChartFrame
        loading={useLoading()}
        shape="rows"
        legend={trendLegend}
        group={trend}
        ariaLabel="Conversion rate by marketing channel, Q3 and Q4"
        rows={channels}
        label={row => row.channel}
        reading={row =>
          `Q3: ${percent(row.q3)}\nQ4: ${percent(row.q4)}\nChange: ${points(row.change)}`
        }
        height={channels.length * ROW_SPACING + PLOT_TOP + PLOT_BOTTOM_PADDING}
      >
        {frame => <SlopePlot {...frame} />}
      </ChartFrame>
    </DataWidget>
  );
}

function SlopePlot({
  width,
  height,
  measure,
  mark,
}: ChartFrameState<ChannelRate>) {
  const plotBottom = height - PLOT_BOTTOM_PADDING;
  const { left, right } = columnLayout(width, measure);
  const y = scaleLinear({
    domain: [
      Math.min(...channels.flatMap(row => [row.q3, row.q4])),
      Math.max(...channels.flatMap(row => [row.q3, row.q4])),
    ],
    range: [plotBottom, PLOT_TOP],
  });
  const q3Y = dodge(channels, row => y(row.q3), PLOT_TOP, plotBottom);
  const q4Y = dodge(channels, row => y(row.q4), PLOT_TOP, plotBottom);

  return (
    <>
      <PlotLabel x={left.x} y={HEADER_Y} variant="note">
        Q3
      </PlotLabel>
      <PlotLabel x={right.x} y={HEADER_Y} variant="note">
        Q4
      </PlotLabel>
      {[left, right].map((column, index) => (
        <line
          key={index === 0 ? 'q3' : 'q4'}
          x1={column.x}
          x2={column.x}
          y1={PLOT_TOP - 8}
          y2={plotBottom}
          style={{ stroke: 'var(--atbl-border)' }}
        />
      ))}
      {channels.map(row => {
        const start = { x: left.x, y: y(row.q3) };
        const end = { x: right.x, y: y(row.q4) };
        const q3Width = measure(percent(row.q3), 'value');
        const q4Width = measure(percent(row.q4), 'value');
        return (
          <g key={row.channel} {...mark(row)}>
            {/* A wide, invisible stroke makes the thin line easy to point at. */}
            <line
              x1={start.x}
              y1={start.y}
              x2={end.x}
              y2={end.y}
              strokeWidth={14}
              style={{ stroke: 'transparent' }}
            />
            <line
              x1={start.x}
              y1={start.y}
              x2={end.x}
              y2={end.y}
              strokeWidth={2}
              style={{ stroke: tone(row) }}
            />
            <circle
              cx={start.x}
              cy={start.y}
              r={4}
              style={{ fill: tone(row) }}
            />
            <circle cx={end.x} cy={end.y} r={4} style={{ fill: tone(row) }} />
            <PlotLabel
              x={start.x - GAP}
              y={q3Y.get(row) ?? start.y}
              anchor="end"
            >
              {percent(row.q3)}
            </PlotLabel>
            {left.names ? (
              <PlotLabel
                x={start.x - GAP - q3Width - GAP}
                y={q3Y.get(row) ?? start.y}
                anchor="end"
                variant="note"
              >
                {row.channel}
              </PlotLabel>
            ) : null}
            <PlotLabel x={end.x + GAP} y={q4Y.get(row) ?? end.y} anchor="start">
              {percent(row.q4)}
            </PlotLabel>
            {right.names ? (
              <PlotLabel
                x={end.x + GAP + q4Width + GAP}
                y={q4Y.get(row) ?? end.y}
                anchor="start"
                variant="note"
              >
                {row.channel}
              </PlotLabel>
            ) : null}
          </g>
        );
      })}
    </>
  );
}

interface Column {
  /** Where the column's dots sit. */
  x: number;
  /** Whether the column labels channel names beside its values. */
  names: boolean;
}

/**
 * Places both columns so their labels stay inside the plot. Names go on both
 * sides when they fit; on a narrow plot the Q4 side drops them first, then the
 * Q3 side, leaving names to the tooltip.
 */
function columnLayout(
  width: number,
  measure: (text: string, variant: 'value' | 'note') => number
): { left: Column; right: Column } {
  function labelWidth(value: (row: ChannelRate) => number, names: boolean) {
    return Math.max(
      ...channels.map(
        row =>
          measure(percent(value(row)), 'value') +
          (names ? GAP + measure(row.channel, 'note') : 0)
      )
    );
  }
  const tiers = [
    { leftNames: true, rightNames: true },
    { leftNames: true, rightNames: false },
  ];
  function place({ leftNames, rightNames }: (typeof tiers)[number]) {
    return {
      left: { x: labelWidth(row => row.q3, leftNames) + GAP, names: leftNames },
      right: {
        x: width - labelWidth(row => row.q4, rightNames) - GAP,
        names: rightNames,
      },
    };
  }
  return (
    tiers
      .map(place)
      .find(({ left, right }) => right.x - left.x >= MIN_SLOPE_WIDTH) ??
    place({ leftNames: false, rightNames: false })
  );
}

/**
 * Moves label centers apart by at least LABEL_STEP, keeping their order and
 * staying between top and bottom.
 */
function dodge<Item>(
  items: readonly Item[],
  position: (item: Item) => number,
  top: number,
  bottom: number
) {
  const order = items
    .map(item => ({ item, y: position(item) }))
    .sort((a, b) => a.y - b.y);
  let previous = top - LABEL_STEP;
  const down = order.map(({ item, y }) => {
    previous = Math.max(y, previous + LABEL_STEP);
    return { item, y: previous };
  });
  let next = bottom + LABEL_STEP;
  return new Map(
    down.toReversed().map(({ item, y }) => {
      next = Math.min(y, next - LABEL_STEP);
      return [item, next];
    })
  );
}
