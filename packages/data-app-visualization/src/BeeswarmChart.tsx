import { dateTimeFormat, numberFormat } from '@altertable/data-app/format';
import { useMemo, useRef, type ComponentRef, type ReactNode } from 'react';

import type { MenuSections } from './action-menu.tsx';
import { formatterFor, type ChartValueFormat } from './chart-model.ts';
import { scaleLinear, scaleTime } from './chart-scales.ts';
import { withUnit, type ChartUnit } from './chart-unit.ts';
import { chartItemColor } from './chartColor.ts';
import { ChartAxis, ChartFrame } from './ChartFrame.tsx';
import { ChartLegend } from './ChartLegend.tsx';
import { classNames } from './classNames.ts';
import { useShownItems } from './data-warnings.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import { plotHeight, useFrameSize } from './frame-size.ts';
import type { DataStateProps } from './Placeholder.tsx';
import { fieldReader, type RowField } from './row-field.ts';
import {
  swarmLayout,
  swarmRadius,
  type SwarmDot,
  type SwarmLayout,
} from './swarm-layout.ts';

export type BeeswarmChartProps<Row> = DataStateProps & {
  ariaLabel: string;
  /** What the chart draws: a dot per row. */
  rows: readonly Row[];
  /** A row's name, as its tooltip and menu read it. */
  label: RowField<Row, string>;
  /** Where a row's dot sits: dates draw a time axis, numbers a linear one.
   * Rows without a finite value are left out and reported. */
  x: RowField<Row, Date | number>;
  /** Names `x` in readings, such as "Joined" or "Duration". */
  xLabel: string;
  /** Names number values of `x`, such as `ms`, in readings. Dates need none. */
  xUnit?: ChartUnit;
  /** Formats a number value of `x` without its unit, which `xUnit` adds. */
  xFormat?: ChartValueFormat;
  /** What one row is, such as `{ one: 'person', other: 'people' }`. A dot
   * that stands for several rows reads as a count of it, such as "4 people". */
  unit: ChartUnit;
  /** Colors dots by this key, keys the colors above the plot, and names it in
   * each dot's reading, so color never carries it alone. */
  group?: RowField<Row, string>;
  /** The drawing's height in pixels, or a function of its width. Dots shrink
   * to fit it, then each stands for several rows of one group. */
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
export type BeeswarmReading<Row> =
  | {
      kind: 'row';
      row: Row;
      /** The row's label, or how many rows the dot stands for, such as
       * "4 people". */
      label: string;
      xLabel: string;
      /** The row's x, or the range of the rows' x, formatted, such as
       * "Mar 4, 2024" or "180 ms – 196 ms". */
      xText: string;
      group: string | undefined;
    }
  | {
      kind: 'rows';
      rows: readonly Row[];
      /** The row's label, or how many rows the dot stands for, such as
       * "4 people". */
      label: string;
      xLabel: string;
      /** The row's x, or the range of the rows' x, formatted, such as
       * "Mar 4, 2024" or "180 ms – 196 ms". */
      xText: string;
      group: string | undefined;
      /** The first rows' labels, then how many more, such as
       * "Ada, Ben, Chloé and 1 more". */
      names: string;
    };

/** A row as the chart places it, with x as a number. */
type Point<Row> = {
  row: Row;
  label: string;
  x: number;
  time: boolean;
  group: string | undefined;
};

type Dot<Row> = SwarmDot<Point<Row>>;

/** Room under the plot for the axis labels, and above it for the top dots. */
const axisHeight = 24;
const plotTop = 4;
/** Dots draw a little inside the space they own, so neighbors stay apart. */
const dotInset = 0.85;
const day = 86_400_000;

/** One dot per row along a time or number axis, packed outward from a center
 * line so dense stretches swell, such as people by the day they joined or
 * requests by duration. A dot never moves along the axis. Dots shrink to fit
 * the height; when even small dots overflow it, each stands for several rows
 * of one group, and the key says how many. */
export function BeeswarmChart<Row>({
  ariaLabel,
  rows,
  label: labelField,
  x: xField,
  xLabel,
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
  const read = useMemo(() => {
    const label = fieldReader(labelField);
    const x = fieldReader(xField);
    const group =
      groupField === undefined ? undefined : fieldReader(groupField);
    return rows.map((row): Point<Row> => {
      const value = x(row);
      return {
        row,
        label: label(row),
        x: value instanceof Date ? value.getTime() : value,
        time: value instanceof Date,
        group: group?.(row),
      };
    });
  }, [rows, labelField, xField, groupField]);
  const points = useShownItems(ariaLabel, 'rows', read, point =>
    // Rows straight from SQL may hold null where the type says a number.
    typeof point.x === 'number' && Number.isFinite(point.x)
      ? undefined
      : 'without a finite x value'
  );
  const time = points[0]?.time ?? false;
  const groups = useMemo(
    () => [
      ...new Set(
        points.flatMap(point => (point.group === undefined ? [] : point.group))
      ),
    ],
    [points]
  );
  function colorOf(group: string | undefined) {
    if (group === undefined) return 'var(--atbl-chart-1)';
    return chartItemColor(group, groups.indexOf(group));
  }

  // The layout needs the width before the frame draws, so the chart measures
  // the frame's box itself: which dots exist depends on the room they have.
  const boxRef = useRef<ComponentRef<'div'>>(null);
  const size = useFrameSize(boxRef);
  const width = size?.width ?? 0;
  const height =
    typeof suppliedHeight === 'function'
      ? suppliedHeight(width)
      : (suppliedHeight ?? plotHeight(size?.width));
  const plotBottom = height - axisHeight;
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
        })
      : scaleLinear({
          domain: low === high ? [low - 1, high + 1] : [low, high],
          range,
        });
    const layout: SwarmLayout<Point<Row>> = swarmLayout(
      points.map(point => ({
        item: point,
        position: scale(point.x),
        group: point.group,
      })),
      Math.max(0, plotBottom - plotTop)
    );
    return { scale, layout };
  }, [points, time, width, plotBottom]);

  const formatNumber = formatterFor(xFormat);
  function formatX(value: number) {
    if (time) return formatTime(value);
    const text = formatNumber(value);
    return xUnit === undefined ? text : withUnit(text, value, xUnit);
  }
  function reading(dot: Dot<Row>): BeeswarmReading<Row> {
    const [first] = dot.items;
    if (dot.items.length === 1 && first)
      return {
        kind: 'row',
        row: first.row,
        label: first.label,
        xLabel,
        xText: formatX(first.x),
        group: dot.group,
      };
    let low = Infinity;
    let high = -Infinity;
    for (const item of dot.items) {
      low = Math.min(low, item.x);
      high = Math.max(high, item.x);
    }
    return {
      kind: 'rows',
      rows: dot.items.map(item => item.row),
      label: countOf(dot.items.length, unit),
      xLabel,
      xText: low === high ? formatX(low) : `${formatX(low)} – ${formatX(high)}`,
      group: dot.group,
      names: namesOf(dot),
    };
  }
  function readingText(dot: Dot<Row>) {
    const dotReading = reading(dot);
    return [
      `${xLabel}: ${dotReading.xText}`,
      dotReading.group,
      dotReading.kind === 'rows' ? dotReading.names : undefined,
    ]
      .filter(line => line !== undefined)
      .join('\n');
  }
  function only(dot: Dot<Row>) {
    return dot.items.length === 1 ? dot.items[0]?.row : undefined;
  }

  const layout = drawn?.layout;
  const legend = (groups.length > 0 || layout?.kind === 'grouped') && (
    <ChartLegend aria-label={`${ariaLabel} key`}>
      {layout?.kind === 'grouped' && (
        <ChartLegend.Item key="">
          <ChartLegend.Marker kind="point" color="var(--atbl-muted)" />
          <ChartLegend.Label>
            {`1 dot = ${countOf(layout.itemsPerDot, unit)}`}
          </ChartLegend.Label>
        </ChartLegend.Item>
      )}
      {groups.map(group => (
        <ChartLegend.Item key={group} group={group}>
          <ChartLegend.Marker kind="point" color={colorOf(group)} />
          <ChartLegend.Label>{group}</ChartLegend.Label>
        </ChartLegend.Item>
      ))}
    </ChartLegend>
  );

  return (
    <div ref={boxRef} className={classNames('altertable-beeswarm', className)}>
      <ChartFrame
        ariaLabel={ariaLabel}
        rows={layout?.dots ?? []}
        // Until the box is measured there are no dots yet, only room for them.
        loading={loading || (points.length > 0 && !drawn)}
        empty={empty}
        shape={<BeeswarmShape />}
        height={height}
        legend={legend}
        group={groupField === undefined ? undefined : dot => dot.group ?? ''}
        label={dot => reading(dot).label}
        reading={readingText}
        tooltip={dot => tooltip(reading(dot))}
        itemActions={
          itemActions &&
          (dot => {
            const row = only(dot);
            return row === undefined ? [] : itemActions(row);
          })
        }
        menu={
          menu &&
          (dot => {
            const row = only(dot);
            return row === undefined ? [] : menu(row);
          })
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
                side="bottom"
                at={plotBottom}
                grid={plotBottom}
              />
              {drawn.layout.dots.map((dot, index) => (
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
                    style={{ fill: colorOf(dot.group) }}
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

/** A count with its unit, such as "4 people". */
function countOf(count: number, unit: ChartUnit) {
  return withUnit(numberFormat('en-US').format(count), count, unit);
}

/** The first rows' labels, then how many more, for a dot of several rows. */
function namesOf<Row>(dot: Dot<Row>) {
  const shown = dot.items.slice(0, 3).map(item => item.label);
  const more = dot.items.length - shown.length;
  return more > 0 ? `${shown.join(', ')} and ${more} more` : shown.join(', ');
}

/** A date, with its time when it has one, in UTC as every chart reads dates. */
function formatTime(time: number) {
  const options: Intl.DateTimeFormatOptions =
    time % day === 0
      ? { month: 'short', day: 'numeric', year: 'numeric' }
      : {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        };
  return dateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(time);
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
      <span>
        {reading.xLabel}: {reading.xText}
      </span>
      {reading.group !== undefined && <span>{reading.group}</span>}
      {reading.kind === 'rows' && <span>{reading.names}</span>}
    </>
  );
}
