import {
  ChartAxis,
  ChartFrame,
  ChartLegend,
  ChartReferenceLine,
  DataWidget,
  PlotLabel,
  areaPath,
  linePath,
  scaleLinear,
  scaleTime,
  type PathPoint,
} from '@altertable/data-app-react/ui';
import { formatDate, formatMetric } from '@altertable/data-app/format';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

type RevenueDay =
  | { kind: 'actual'; day: string; time: number; revenue: number }
  | {
      kind: 'forecast';
      day: string;
      time: number;
      expected: number;
      low: number;
      high: number;
    };

const DAY_MS = 86_400_000;
const TODAY = Date.UTC(2026, 11, 17);
const HISTORY_DAYS = 60;
const FORECAST_DAYS = 30;
const FIRST_DAY = TODAY - (HISTORY_DAYS - 1) * DAY_MS;
// The 80% range is the expected value plus or minus 1.28 standard deviations.
const Z_80 = 1.28;

function noise(seed: number) {
  const value = Math.sin(seed * 12.9898) * 43_758.5453;
  return value - Math.floor(value);
}

function weekdayFactor(time: number) {
  const weekday = new Date(time).getUTCDay();
  return weekday === 0 || weekday === 6 ? 0.78 : 1.07;
}

function trend(dayIndex: number) {
  return 28_000 + dayIndex * 95;
}

function isoDay(time: number) {
  return new Date(time).toISOString().slice(0, 10);
}

type ActualDay = Extract<RevenueDay, { kind: 'actual' }>;
type ForecastDay = Extract<RevenueDay, { kind: 'forecast' }>;

const actualDays = Array.from(
  { length: HISTORY_DAYS },
  (_, index): ActualDay => {
    const time = FIRST_DAY + index * DAY_MS;
    const revenue =
      trend(index) * weekdayFactor(time) * (0.93 + noise(index + 1) * 0.14);
    return {
      kind: 'actual',
      day: isoDay(time),
      time,
      revenue: Math.round(revenue),
    };
  }
);

const forecastDays = Array.from(
  { length: FORECAST_DAYS },
  (_, index): ForecastDay => {
    const ahead = index + 1;
    const time = TODAY + ahead * DAY_MS;
    const expected = trend(HISTORY_DAYS - 1 + ahead) * weekdayFactor(time);
    const spread = Z_80 * expected * 0.035 * Math.sqrt(ahead);
    return {
      kind: 'forecast',
      day: isoDay(time),
      time,
      expected: Math.round(expected),
      low: Math.round(expected - spread),
      high: Math.round(expected + spread),
    };
  }
);

const days: readonly RevenueDay[] = [...actualDays, ...forecastDays];
const lastActual = lastOf(actualDays);
const lastForecast = lastOf(forecastDays);
const maxRevenue = Math.max(
  ...actualDays.map(day => day.revenue),
  ...forecastDays.map(day => day.high)
);

function lastOf<Item>(items: readonly Item[]): Item {
  const item = items[items.length - 1];
  if (item === undefined) throw new Error('Expected at least one day');
  return item;
}

// The forecast starts from the last actual day, so the line and the range
// leave from where revenue is today.
const forecastWithStart = [
  {
    time: lastActual.time,
    expected: lastActual.revenue,
    low: lastActual.revenue,
    high: lastActual.revenue,
  },
  ...forecastDays,
];

const ACTUAL = 'var(--atbl-chart-1)';
const AXIS_HEIGHT = 28;
const PLOT_TOP = 20;
const PLOT_END_GAP = 24;

function usd(value: number) {
  return formatMetric(value, {
    kind: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

function usdCompact(value: number) {
  return formatMetric(value, {
    kind: 'currency',
    currency: 'USD',
    compact: true,
  });
}

function label(day: RevenueDay) {
  return day.kind === 'actual'
    ? formatDate(day.day)
    : `${formatDate(day.day)}, forecast`;
}

function reading(day: RevenueDay) {
  return day.kind === 'actual'
    ? `Revenue: ${usd(day.revenue)}`
    : `Expected: ${usd(day.expected)}\n80% range: ${usd(day.low)} to ${usd(day.high)}`;
}

const forecastLegend = (
  <ChartLegend>
    <ChartLegend.Item>
      <ChartLegend.Marker kind="line" color={ACTUAL} />
      <ChartLegend.Label>Actual</ChartLegend.Label>
    </ChartLegend.Item>
    <ChartLegend.Item>
      <ChartLegend.Marker kind="line" color={ACTUAL} hollow />
      <ChartLegend.Label>Forecast</ChartLegend.Label>
    </ChartLegend.Item>
    <ChartLegend.Item>
      <ChartLegend.Marker kind="area" color={ACTUAL} />
      <ChartLegend.Label>80% range</ChartLegend.Label>
    </ChartLegend.Item>
  </ChartLegend>
);

export function AgentForecast() {
  return (
    <DataWidget
      title="Forecast, by an authoring agent"
      headingLevel={3}
      description="Daily revenue for the last 60 days, and the forecast for the next 30 with the range it should land in 8 times out of 10."
    >
      <ChartFrame
        loading={useLoading()}
        legend={forecastLegend}
        ariaLabel="Daily revenue for the last 60 days and forecast for the next 30, with an 80% range"
        rows={days}
        label={label}
        reading={reading}
        height={width => (width < 480 ? 240 : 320)}
        shape="lines"
      >
        {({ width, height, mark, measure }) => {
          const plotBottom = height - AXIS_HEIGHT;
          const y = scaleLinear({
            domain: [0, maxRevenue],
            range: [plotBottom, PLOT_TOP],
          });
          const plotLeft =
            Math.max(...y.ticks.map(tick => measure(usdCompact(tick)))) + 8;
          const plotRight = width - PLOT_END_GAP;
          const x = scaleTime({
            domain: [FIRST_DAY, lastForecast.time],
            range: [plotLeft, plotRight],
          });
          const step = x(TODAY + DAY_MS) - x(TODAY);

          const actualPath = linePath(
            actualDays.map((day): PathPoint => [x(day.time), y(day.revenue)])
          );
          const forecastPath = linePath(
            forecastWithStart.map((day): PathPoint => [
              x(day.time),
              y(day.expected),
            ])
          );
          const bandPath = areaPath(
            forecastWithStart.map((day): PathPoint => [
              x(day.time),
              y(day.high),
            ]),
            forecastWithStart.map((day): PathPoint => [x(day.time), y(day.low)])
          );

          // Below the range's end, where the plot is empty, so it never
          // meets the Today label at the top.
          const rangeText = `${usdCompact(lastForecast.low)}–${usdCompact(lastForecast.high)}`;
          const rangeLabel =
            measure(`80% range ${rangeText}`, 'value') <= plotRight - x(TODAY)
              ? `80% range ${rangeText}`
              : rangeText;

          return (
            <>
              <ChartAxis
                scale={y}
                side="left"
                at={plotLeft}
                grid={plotRight - plotLeft}
                format={usdCompact}
              />
              <ChartAxis scale={x} side="bottom" at={plotBottom} />
              <path
                d={bandPath}
                style={{ fill: ACTUAL, fillOpacity: 0.16, stroke: 'none' }}
              />
              <path
                d={actualPath}
                strokeWidth={2}
                style={{ fill: 'none', stroke: ACTUAL }}
              />
              <path
                d={forecastPath}
                strokeWidth={2}
                strokeDasharray="4 3"
                style={{ fill: 'none', stroke: ACTUAL }}
              />
              {days.map(day => (
                <rect
                  key={day.day}
                  {...mark(day)}
                  x={x(day.time) - step / 2}
                  y={PLOT_TOP}
                  width={step}
                  height={plotBottom - PLOT_TOP}
                  style={{ fill: 'transparent' }}
                />
              ))}
              <ChartReferenceLine
                scale={x}
                side="bottom"
                value={new Date(TODAY)}
                span={[PLOT_TOP, plotBottom]}
                label="Today"
              />
              <PlotLabel
                x={plotRight}
                y={y(lastForecast.low)}
                anchor="end"
                placement="below"
              >
                {rangeLabel}
              </PlotLabel>
            </>
          );
        }}
      </ChartFrame>
    </DataWidget>
  );
}
