import {
  ChartAxis,
  ChartFrame,
  DataWidget,
  PlotLabel,
  scaleLinear,
  scaleTime,
} from '@altertable/data-app-react/ui';
import { dateTimeFormat, formatCount } from '@altertable/data-app/format';

import { useLoading } from '@/dev/fixtures/chart-variants.tsx';

interface WeekSignups {
  region: string;
  regionIndex: number;
  week: number;
  weekStart: Date;
  signups: number;
  previous: number | null;
}

const FIRST_WEEK = Date.UTC(2026, 8, 21);
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const WEEK_COUNT = 12;
const LAST_WEEK = WEEK_COUNT - 1;

function weekStart(week: number) {
  return new Date(FIRST_WEEK + week * WEEK_MS);
}

const regions: readonly (readonly [string, readonly number[]])[] = [
  [
    'North America',
    [820, 845, 870, 860, 905, 940, 930, 975, 1010, 1040, 1065, 1110],
  ],
  [
    'Asia Pacific',
    [480, 510, 560, 600, 650, 690, 740, 800, 860, 900, 960, 1020],
  ],
  [
    'Western Europe',
    [690, 700, 685, 710, 720, 705, 730, 745, 740, 760, 755, 770],
  ],
  [
    'Latin America',
    [310, 325, 340, 360, 355, 390, 420, 445, 470, 505, 530, 565],
  ],
  ['Middle East', [210, 205, 220, 240, 235, 250, 245, 230, 225, 220, 215, 205]],
  ['Nordics', [140, 150, 145, 160, 155, 165, 170, 168, 175, 180, 178, 185]],
];

const weeks: WeekSignups[] = regions.flatMap(([region, values], regionIndex) =>
  values.map((signups, week) => ({
    region,
    regionIndex,
    week,
    weekStart: weekStart(week),
    signups,
    previous: week > 0 ? (values[week - 1] ?? null) : null,
  }))
);

const maxSignups = Math.max(...weeks.map(row => row.signups));

const COLOR = 'var(--atbl-chart-1)';
const MIN_PANEL_WIDTH = 160;
const COLUMN_GAP = 24;
const ROW_GAP = 20;
const HEADER_HEIGHT = 30;
const PLOT_HEIGHT = 64;
const AXIS_HEIGHT = 28;
const PANEL_STEP = HEADER_HEIGHT + PLOT_HEIGHT + ROW_GAP;

const weekDay = dateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

function columnsFor(width: number) {
  const fit = Math.floor((width + COLUMN_GAP) / (MIN_PANEL_WIDTH + COLUMN_GAP));
  return Math.min(3, Math.max(1, fit));
}

function heightFor(width: number) {
  const panelRows = Math.ceil(regions.length / columnsFor(width));
  return panelRows * PANEL_STEP - ROW_GAP + AXIS_HEIGHT;
}

function label(row: WeekSignups) {
  return `${row.region}, week of ${weekDay.format(row.weekStart)}`;
}

function reading(row: WeekSignups) {
  const lines = [`Signups: ${formatCount(row.signups)}`];
  if (row.previous !== null) {
    const change = (row.signups - row.previous) / row.previous;
    const sign = change >= 0 ? '+' : '−';
    lines.push(
      `Change from prior week: ${sign}${(Math.abs(change) * 100).toFixed(1)}%`
    );
  }
  return lines.join('\n');
}

function compact(value: number) {
  return formatCount(value, { compact: true });
}

export function AgentSmallMultiples() {
  return (
    <DataWidget
      title="Small multiples, by an authoring agent"
      headingLevel={3}
      description="Weekly signups by region over the last 12 weeks, on one shared scale, latest week marked."
    >
      <ChartFrame
        loading={useLoading()}
        shape="cells"
        ariaLabel="Weekly signups by region, last 12 weeks"
        rows={weeks}
        label={label}
        reading={reading}
        cell={row => ({ row: row.regionIndex, column: row.week })}
        height={heightFor}
      >
        {({ width, mark, measure }) => {
          const columns = columnsFor(width);
          const lastPanelRow = Math.ceil(regions.length / columns) - 1;
          const panelWidth = (width - (columns - 1) * COLUMN_GAP) / columns;
          const ticks = scaleLinear({
            domain: [0, maxSignups],
            range: [PLOT_HEIGHT, 0],
            tickCount: 2,
          }).ticks;
          const gutter =
            Math.max(...ticks.map(tick => measure(compact(tick)))) + 8;

          return regions.map(([region], regionIndex) => {
            const column = regionIndex % columns;
            const panelRow = Math.floor(regionIndex / columns);
            const left = column * (panelWidth + COLUMN_GAP);
            const top = panelRow * PANEL_STEP;
            const plotTop = top + HEADER_HEIGHT;
            const plotBottom = plotTop + PLOT_HEIGHT;
            const plotLeft = left + gutter;
            const plotRight = left + panelWidth - 6;
            const x = scaleTime({
              domain: [weekStart(0), weekStart(LAST_WEEK)],
              range: [plotLeft + 4, plotRight],
            });
            const y = scaleLinear({
              domain: [0, maxSignups],
              range: [plotBottom, plotTop],
              tickCount: 2,
            });
            const step = x(weekStart(1)) - x(weekStart(0));
            const regionWeeks = weeks.filter(
              row => row.regionIndex === regionIndex
            );
            const latest = regionWeeks[regionWeeks.length - 1];
            const line = regionWeeks
              .map(row => `${x(row.weekStart)},${y(row.signups)}`)
              .join(' L');

            return (
              <g key={region}>
                <ChartAxis
                  scale={y}
                  side="left"
                  at={plotLeft}
                  grid={plotRight - plotLeft}
                  format={compact}
                />
                {panelRow === lastPanelRow && (
                  <ChartAxis
                    scale={x}
                    side="bottom"
                    at={plotBottom}
                    format={date => weekDay.format(date)}
                  />
                )}
                <PlotLabel
                  x={left}
                  y={top + 9}
                  anchor="start"
                  variant="note"
                  tone="text"
                >
                  {region}
                </PlotLabel>
                <PlotLabel x={plotRight} y={top + 9} anchor="end">
                  {latest ? formatCount(latest.signups) : null}
                </PlotLabel>
                <path
                  d={`M${line} L${x(weekStart(LAST_WEEK))},${y(0)} L${x(weekStart(0))},${y(0)} Z`}
                  style={{ fill: COLOR, fillOpacity: 0.16 }}
                />
                <path
                  d={`M${line}`}
                  strokeWidth={2}
                  style={{ fill: 'none', stroke: COLOR }}
                />
                {regionWeeks.map(row => {
                  const cx = x(row.weekStart);
                  const isLatest = row === latest;
                  return (
                    <g key={row.week} {...mark(row)}>
                      <rect
                        x={cx - step / 2}
                        y={plotTop}
                        width={step}
                        height={PLOT_HEIGHT}
                        style={{ fill: 'transparent' }}
                      />
                      <circle
                        cx={cx}
                        cy={y(row.signups)}
                        r={isLatest ? 4 : 2}
                        strokeWidth={isLatest ? 2 : 0}
                        style={{
                          fill: COLOR,
                          stroke: 'var(--atbl-surface, white)',
                        }}
                      />
                    </g>
                  );
                })}
              </g>
            );
          });
        }}
      </ChartFrame>
    </DataWidget>
  );
}
