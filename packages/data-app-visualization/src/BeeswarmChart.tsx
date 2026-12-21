import { numberFormat } from '@altertable/data-app/format';
import { useMemo, useRef, type ComponentRef, type ReactNode } from 'react';

import type { MenuSections } from './action-menu.tsx';
import {
  exactTimeLabel,
  formatterFor,
  type ChartValueFormat,
} from './chart-model.ts';
import { scaleLinear, scaleTime } from './chart-scales.ts';
import { withUnit, type ChartUnit } from './chart-unit.ts';
import { chartItemColor } from './chartColor.ts';
import { ChartAxis, ChartFrame } from './ChartFrame.tsx';
import { ChartLegend } from './ChartLegend.tsx';
import { classNames } from './classNames.ts';
import { hasLabel, useShownItems } from './data-warnings.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import { frameHeight, useFrameSize } from './frame-size.ts';
import type { DataStateProps } from './Placeholder.tsx';
import { fieldReader, type RowField } from './row-field.ts';
import { swarmLayout, swarmRadius, type SwarmDot } from './swarm-layout.ts';
import { useTimeZone } from './time-zone.ts';

export type BeeswarmChartProps<Row> = DataStateProps & {
  ariaLabel: string;
  /** One row per observation, before grouping or counting. */
  rows: readonly Row[];
  /** The row name for tooltips and menus. Blank names are skipped and reported. */
  label: RowField<Row, string>;
  /** The first usable Date or finite number sets a time or numeric axis.
   * Invalid values and values of the other type are skipped and reported. */
  x: RowField<Row, Date | number>;
  /** Names `x` in readings, such as "Joined" or "Duration". */
  xLabel: string;
  /** The zone whose hours and days a time axis follows. Defaults to UTC. */
  timeZone?: string;
  /** Names number values of `x`, such as `ms`, in readings. Dates need none. */
  xUnit?: ChartUnit;
  /** Formats numeric ticks and readings. `xUnit` adds the unit to readings. */
  xFormat?: ChartValueFormat;
  /** What one row is, such as `{ one: 'person', other: 'people' }`. A dot
   * that stands for several rows reads as a count of it, such as "4 people". */
  unit: ChartUnit;
  /** Colors dots by category and names it in the legend and readings.
   * Rows with blank categories remain ungrouped. */
  group?: RowField<Row, string>;
  /** The drawing's height in pixels, or a function of its width. Dots shrink
   * to fit, then combine rows within each group. The plot grows if even one
   * dot per group cannot fit. */
  height?: number | ((width: number) => number);
  /** Actions for a dot of one row. A sole action, or the one marked
   * `primary`, runs on press; every dot has a menu that copies it. */
  itemActions?: ItemActions<Row>;
  /** More entries for the menu of a dot of one row. */
  menu?: (row: Row) => MenuSections;
  /** Draws the tooltip for a dot; the chart places it. Render
   * `<BeeswarmTooltipContent reading={reading} />` inside to extend it. */
  tooltip?: (reading: BeeswarmReading<Row>) => ReactNode;
  className?: string;
};

/** A dot as its tooltip reads it: one row, or several when the chart groups
 * rows to fit its height. */
export type BeeswarmReading<Row> = {
  /** The row's label or the number of records in the dot, such as "4 people". */
  label: string;
  xLabel: string;
  /** The formatted value or range of values, such as "180 ms – 196 ms". */
  xText: string;
  group: string | undefined;
} & (
  | { kind: 'row'; row: Row }
  | {
      kind: 'rows';
      rows: readonly Row[];
      /** The first rows' labels, then how many more, such as
       * "Ada, Ben, Chloé and 1 more". */
      names: string;
    }
);

/** A row as the chart places it, with x as a number. */
type Point<Row> = {
  row: Row;
  label: string;
  x: number;
  group: string | undefined;
};

/** A placed dot with what every reader of it needs, built once per layout. */
type Mark<Row> = SwarmDot<Point<Row>> & {
  reading: BeeswarmReading<Row>;
  /** The reading's lines under its label, joined. */
  text: string;
  color: string;
};

/** Room under the plot for the axis labels, and above it for the top dots. */
const axisHeight = 24;
const plotTop = 4;
/** Dots draw a little inside the space they own, so neighbors stay apart. */
const dotInset = 0.85;
const day = 86_400_000;

/** Shows the distribution of individual observations on a date or numeric
 * axis, combining nearby rows within each group when dots cannot fit.
 * A combined dot sits at the mean of its values and reports their range. */
export function BeeswarmChart<Row>({
  ariaLabel,
  rows,
  label: labelField,
  x: xField,
  xLabel,
  timeZone: suppliedTimeZone,
  xUnit,
  xFormat,
  unit,
  group: groupField,
  height: suppliedHeight,
  itemActions,
  menu,
  tooltip = reading => <BeeswarmTooltipContent reading={reading} />,
  loading = false,
  empty,
  className,
}: BeeswarmChartProps<Row>) {
  const timeZone = useTimeZone(ariaLabel, suppliedTimeZone);
  // The first usable x decides the axis; a row whose x is of the other kind,
  // or none, is left out and reported.
  const { read, time } = useMemo(() => {
    const label = fieldReader(labelField);
    const x = fieldReader(xField);
    const group =
      groupField === undefined ? undefined : fieldReader(groupField);
    let time: boolean | undefined;
    const read = rows.map((row): Point<Row> => {
      const name = label(row);
      const value = x(row);
      const category = group?.(row);
      const date = value instanceof Date;
      const position = date ? value.getTime() : value;
      if (hasLabel(name) && Number.isFinite(position)) time ??= date;
      return {
        row,
        label: name,
        x: date === time ? position : NaN,
        group: hasLabel(category) ? category : undefined,
      };
    });
    return { read, time };
  }, [rows, labelField, xField, groupField]);
  const points = useShownItems(ariaLabel, 'rows', read, point => {
    if (!hasLabel(point.label)) return 'with a blank label';
    if (Number.isFinite(point.x)) return undefined;
    return time ? 'without a valid date for x' : 'without a finite x value';
  });
  // Groups in the order they first appear, each with its color.
  const colors = useMemo(() => {
    const groups = new Set<string>();
    for (const point of points)
      if (point.group !== undefined) groups.add(point.group);
    return new Map(
      [...groups].map((group, index) => [group, chartItemColor(group, index)])
    );
  }, [points]);

  // The layout needs the width before the frame draws, so the chart measures
  // the frame's box itself: which dots exist depends on the room they have.
  // This is the one chart that needs it; a second would call for a public way
  // to derive ChartFrame's rows from its size.
  const boxRef = useRef<ComponentRef<'div'>>(null);
  const size = useFrameSize(boxRef);
  const width = size?.width ?? 0;
  const requestedHeight = frameHeight(suppliedHeight, size?.width);
  const drawn = useMemo(() => {
    if (width === 0 || points.length === 0) return null;
    let low = Infinity;
    let high = -Infinity;
    for (const point of points) {
      low = Math.min(low, point.x);
      high = Math.max(high, point.x);
    }
    // Edge dots keep their full radius inside the plot.
    const range = [swarmRadius.largest, width - swarmRadius.largest] as const;
    const scale = time
      ? scaleTime({
          domain: low === high ? [low - day, high + day] : [low, high],
          range,
          timeZone,
        })
      : scaleLinear({
          domain: low === high ? [low - 1, high + 1] : [low, high],
          range,
        });
    const layout = swarmLayout(
      points.map(point => ({
        item: point,
        position: scale(point.x),
        group: point.group,
      })),
      Math.max(0, requestedHeight - axisHeight - plotTop)
    );
    let height = requestedHeight;
    let min = Infinity;
    let max = 0;
    for (const dot of layout.dots) {
      height = Math.max(
        height,
        plotTop + 2 * (Math.abs(dot.offset) + layout.radius) + axisHeight
      );
      min = Math.min(min, dot.items.length);
      max = Math.max(max, dot.items.length);
    }
    return { scale, layout, height, min, max };
  }, [points, time, timeZone, width, requestedHeight]);
  const height = drawn?.height ?? requestedHeight;
  const plotBottom = height - axisHeight;
  const formatNumber = useMemo(() => formatterFor(xFormat), [xFormat]);

  const marks = useMemo(() => {
    if (!drawn) return [];
    function formatX(value: number) {
      if (time) return exactTimeLabel(value, timeZone);
      const text = formatNumber(value);
      return xUnit === undefined ? text : withUnit(text, value, xUnit);
    }
    return drawn.layout.dots.map((dot): Mark<Row> => {
      const [first] = dot.items;
      const last = dot.items.at(-1) ?? first;
      const reading: BeeswarmReading<Row> =
        dot.items.length === 1
          ? {
              kind: 'row',
              row: first.row,
              label: first.label,
              xLabel,
              xText: formatX(first.x),
              group: dot.group,
            }
          : {
              kind: 'rows',
              rows: dot.items.map(item => item.row),
              label: countOf(dot.items.length, unit),
              xLabel,
              // A dot's rows are in axis order, so the first and last bound it.
              xText:
                first.x === last.x
                  ? formatX(first.x)
                  : `${formatX(first.x)} – ${formatX(last.x)}`,
              group: dot.group,
              names: namesOf(dot.items),
            };
      return {
        ...dot,
        reading,
        text: readingLines(reading).join('\n'),
        color:
          (dot.group === undefined ? undefined : colors.get(dot.group)) ??
          (colors.size ? 'var(--atbl-muted)' : 'var(--atbl-chart-1)'),
      };
    });
  }, [drawn, time, timeZone, formatNumber, xUnit, xLabel, unit, colors]);

  const grouped = drawn && drawn.max > 1;
  const legend = (colors.size > 0 || grouped) && (
    <ChartLegend aria-label={`${ariaLabel} key`}>
      {grouped && (
        <ChartLegend.Item key="">
          <ChartLegend.Marker kind="point" color="var(--atbl-muted)" />
          <ChartLegend.Label>
            {drawn.min === drawn.max
              ? `1 dot = ${countOf(drawn.max, unit)}`
              : `Up to ${countOf(drawn.max, unit)} per dot`}
          </ChartLegend.Label>
        </ChartLegend.Item>
      )}
      {[...colors].map(([group, color]) => (
        <ChartLegend.Item key={group} group={group}>
          <ChartLegend.Marker kind="point" color={color} />
          <ChartLegend.Label>{group}</ChartLegend.Label>
        </ChartLegend.Item>
      ))}
    </ChartLegend>
  );

  return (
    <div ref={boxRef} className={classNames('altertable-beeswarm', className)}>
      <ChartFrame
        ariaLabel={ariaLabel}
        rows={marks}
        // Until the box is measured there are no dots yet, only room for them.
        loading={loading || (points.length > 0 && !drawn)}
        empty={empty}
        shape={<BeeswarmShape />}
        height={height}
        legend={legend}
        // A row without a group belongs to no legend entry.
        group={groupField === undefined ? undefined : mark => mark.group ?? ''}
        label={mark => mark.reading.label}
        reading={mark => mark.text}
        tooltip={mark => tooltip(mark.reading)}
        // Actions and menus belong to a row, so a dot of several has none.
        itemActions={
          itemActions &&
          (mark =>
            mark.reading.kind === 'row' ? itemActions(mark.reading.row) : [])
        }
        menu={
          menu &&
          (mark => (mark.reading.kind === 'row' ? menu(mark.reading.row) : []))
        }
      >
        {({ mark }) => {
          if (!drawn) return null;
          const center = plotTop + (plotBottom - plotTop) / 2;
          const { radius } = drawn.layout;
          return (
            <>
              <ChartAxis
                scale={drawn.scale}
                format={
                  !time && xFormat
                    ? value => formatNumber(Number(value))
                    : undefined
                }
                side="bottom"
                at={plotBottom}
                grid={plotBottom}
              />
              {marks.map((dot, index) => (
                <g key={index} {...mark(dot)}>
                  {/* The whole space a dot owns takes the pointer, so small
                      dots stay easy to point at. */}
                  <circle
                    className="altertable-beeswarm-target"
                    cx={dot.position}
                    cy={center + dot.offset}
                    r={radius}
                  />
                  <circle
                    cx={dot.position}
                    cy={center + dot.offset}
                    r={radius * dotInset}
                    style={{ fill: dot.color }}
                  />
                </g>
              ))}
            </>
          );
        }}
      </ChartFrame>
    </div>
  );
}

/** A reading's lines under its label, as its tooltip and accessible name
 * read them. */
function readingLines(reading: BeeswarmReading<unknown>) {
  return [
    `${reading.xLabel}: ${reading.xText}`,
    ...(reading.group === undefined ? [] : [reading.group]),
    ...(reading.kind === 'rows' ? [reading.names] : []),
  ];
}

/** A count with its unit, such as "4 people". */
function countOf(count: number, unit: ChartUnit) {
  return withUnit(numberFormat('en-US').format(count), count, unit);
}

/** The first rows' labels, then how many more, for a dot of several rows. */
function namesOf<Row>(items: readonly Point<Row>[]) {
  const shown = items.slice(0, 3).map(item => item.label);
  const more = items.length - shown.length;
  return more > 0 ? `${shown.join(', ')} and ${more} more` : shown.join(', ');
}

// A swarm swelling toward the right, as x and y percentages.
const shapeDots = [
  [6, 50],
  [14, 50],
  [22, 44],
  [22, 56],
  [31, 50],
  [38, 40],
  [38, 60],
  [46, 50],
  [52, 34],
  [52, 66],
  [58, 46],
  [58, 56],
  [65, 28],
  [65, 72],
  [70, 40],
  [70, 62],
  [76, 22],
  [76, 52],
  [76, 80],
  [83, 34],
  [83, 66],
  [90, 18],
  [90, 46],
  [90, 76],
  [95, 30],
  [95, 62],
];

/** A swarm of dots, without values. */
function BeeswarmShape() {
  return (
    <div className="altertable-beeswarm-placeholder">
      {shapeDots.map(([x, y], index) => (
        <span
          key={index}
          className="altertable-placeholder-shape"
          style={{ left: `${x}%`, top: `${y}%` }}
        />
      ))}
    </div>
  );
}

export type BeeswarmTooltipContentProps = {
  reading: BeeswarmReading<unknown>;
};

/** The beeswarm's own tooltip content, for custom tooltips that add to it. */
export function BeeswarmTooltipContent({
  reading,
}: BeeswarmTooltipContentProps) {
  return (
    <>
      <strong>{reading.label}</strong>
      {readingLines(reading).map((line, index) => (
        <span key={index}>{line}</span>
      ))}
    </>
  );
}
