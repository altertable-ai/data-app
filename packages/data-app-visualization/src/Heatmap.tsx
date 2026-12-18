import { useMemo, type ReactNode } from 'react';

import type { MenuSections } from './action-menu.tsx';
import { formatterFor, type ChartValueFormat } from './chart-model.ts';
import { colorScale, scaleBand } from './chart-scales.ts';
import { withUnit, type ChartUnit } from './chart-unit.ts';
import { ChartAxis, ChartFrame, ColorLegend } from './ChartFrame.tsx';
import { classNames } from './classNames.ts';
import type { ItemActions } from './ExplorationActionControl.tsx';
import type { DataStateProps } from './Placeholder.tsx';
import { PlotLabel } from './PlotLabel.tsx';
import { fieldReader, type RowField } from './row-field.ts';

export type HeatmapProps<Row> = DataStateProps & {
  ariaLabel: string;
  rows: readonly Row[];
  /** The column a row fills, as shown under the plot. */
  x: RowField<Row, string>;
  /** The row a row fills, as shown beside the plot. */
  y: RowField<Row, string>;
  /** A cell's value. A cell without a row, or with a null value, reads as
   * missing, not as zero. */
  value: RowField<Row, number | null | undefined>;
  /** Names what the values measure, in readings and above the color scale. */
  valueLabel: string;
  /** Names what the values count, such as `visitors` or
   * `{ one: 'page', other: 'pages' }`, in readings and menus. */
  unit?: ChartUnit;
  valueFormat?: ChartValueFormat;
  /** The columns in order, such as hours. Defaults to the order rows give. */
  xOrder?: readonly string[];
  /** The rows in order, such as weekdays. Defaults to the order rows give. */
  yOrder?: readonly string[];
  /** Writes a column's key in its axis label and cell names, such as "03" as
   * "3 AM". Defaults to the key. */
  xFormat?: (key: string) => string;
  /** Writes a row's key in its axis label and cell names. Defaults to the key. */
  yFormat?: (key: string) => string;
  /** Colors two ways from this value, such as 0 for a change. */
  midpoint?: number;
  /** Writes each value in its cell when it fits. Defaults to true. */
  cellLabels?: boolean;
  /** Actions for a cell with data. */
  itemActions?: ItemActions<Row>;
  /** More entries for a cell's menu, after its actions and before copying. */
  menu?: (row: Row) => MenuSections;
  className?: string;
  /** Draws the tooltip for a cell; the chart places it. Render
   * `<HeatmapTooltipContent reading={reading} />` inside to extend it. */
  tooltip?: (reading: HeatmapReading<Row>) => ReactNode;
};

/** One cell: its row and column, and its row of data when it has one. */
type HeatmapCell<Row> = {
  x: string;
  y: string;
  row: Row | undefined;
  value: number | undefined;
};

/** A cell as its tooltip reads it. */
export type HeatmapReading<Row> = HeatmapCell<Row> & {
  /** The cell's name: its row and column, as written. */
  label: string;
  /** The value as read: with its `unit`, such as "12 pages", or else after
   * `valueLabel`, such as "Pages: 12" or "Pages: No data". */
  text: string;
  valueLabel: string;
};

const axisHeight = 24;
const cellGap = 3;

/** A value at each pair of two categories, such as visits by weekday and hour,
 * as colored cells. Missing cells are hatched, so they never read as zero.
 * Arrow keys move along rows and columns; each cell has a tooltip and a menu. */
export function Heatmap<Row>({
  ariaLabel,
  rows,
  x: xField,
  y: yField,
  value: valueField,
  valueLabel,
  unit,
  valueFormat,
  xFormat = String,
  yFormat = String,
  xOrder,
  yOrder,
  midpoint,
  cellLabels = true,
  itemActions,
  menu,
  tooltip = reading => <HeatmapTooltipContent reading={reading} />,
  loading,
  empty,
  className,
}: HeatmapProps<Row>) {
  const format = formatterFor(valueFormat);
  function nameOf(cell: HeatmapCell<Row>) {
    return `${yFormat(cell.y)} · ${xFormat(cell.x)}`;
  }
  function text(cell: HeatmapCell<Row>) {
    if (unit && cell.value !== undefined)
      return withUnit(format(cell.value), cell.value, unit);
    return `${valueLabel}: ${cell.value === undefined ? 'No data' : format(cell.value)}`;
  }
  const { cells, xKeys, yKeys, domain, complete } = useMemo(() => {
    const readX = fieldReader(xField);
    const readY = fieldReader(yField);
    const readValue = fieldReader(valueField);
    const byCell = new Map<string, Row>();
    for (const row of rows) byCell.set(`${readY(row)}\u0000${readX(row)}`, row);
    const xs = xOrder ?? [...new Set(rows.map(readX))];
    const ys = yOrder ?? [...new Set(rows.map(readY))];
    const cells: HeatmapCell<Row>[] = ys.flatMap(y =>
      xs.map(x => {
        const row = byCell.get(`${y}\u0000${x}`);
        const raw = row === undefined ? undefined : readValue(row);
        const value =
          typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
        return { x, y, row, value };
      })
    );
    const values = cells.flatMap(cell =>
      cell.value === undefined ? [] : [cell.value]
    );
    return {
      cells,
      xKeys: xs,
      yKeys: ys,
      domain: [Math.min(...values), Math.max(...values)] as const,
      complete: values.length === cells.length,
    };
  }, [rows, xField, yField, valueField, xOrder, yOrder]);
  const hasData = cells.some(cell => cell.value !== undefined);
  const color = colorScale({ domain: hasData ? domain : [0, 1], midpoint });
  const grid = useMemo(() => {
    const columns = new Map(xKeys.map((key, index) => [key, index]));
    const lines = new Map(yKeys.map((key, index) => [key, index]));
    return (cell: HeatmapCell<Row>) => ({
      row: lines.get(cell.y) ?? 0,
      column: columns.get(cell.x) ?? 0,
    });
  }, [xKeys, yKeys]);

  return (
    <div className={classNames('altertable-heatmap', className)}>
      <ChartFrame
        ariaLabel={ariaLabel}
        rows={hasData ? cells : []}
        loading={loading}
        empty={empty}
        shape="cells"
        legend={
          <ColorLegend
            scale={color}
            valueFormat={format}
            label={valueLabel}
            missing={complete ? undefined : 'No data'}
          />
        }
        cell={grid}
        // Rows as tall as columns are wide, within bounds, so cells stay square
        // on a phone as on a wide screen.
        height={width =>
          yKeys.length *
            Math.max(12, Math.min(36, (width - 48) / xKeys.length)) +
          axisHeight
        }
        label={nameOf}
        reading={text}
        tooltip={cell =>
          tooltip({
            ...cell,
            label: nameOf(cell),
            text: text(cell),
            valueLabel,
          })
        }
        itemActions={
          itemActions && (cell => (cell.row ? itemActions(cell.row) : []))
        }
        menu={menu && (cell => (cell.row ? menu(cell.row) : []))}
      >
        {({ width, height, measure, mark, missingFill }) => {
          const gutter = Math.min(
            width / 3,
            Math.ceil(Math.max(0, ...yKeys.map(key => measure(yFormat(key))))) +
              12
          );
          // One gap in pixels between cells both ways, however wide or tall
          // the cells are, so the grid reads as one even mesh.
          const plotWidth = width - gutter;
          const plotHeight = height - axisHeight;
          const columns = scaleBand({
            keys: xKeys,
            range: [gutter, width],
            padding: cellGap / Math.max(cellGap * 2, plotWidth / xKeys.length),
          });
          const lines = scaleBand({
            keys: yKeys,
            range: [0, plotHeight],
            padding: cellGap / Math.max(cellGap * 2, plotHeight / yKeys.length),
          });
          return (
            <>
              <ChartAxis
                scale={lines}
                side="left"
                at={gutter}
                format={yFormat}
              />
              <ChartAxis
                scale={columns}
                side="bottom"
                at={height - axisHeight}
                format={xFormat}
              />
              {cells.map(cell => {
                const left = columns(cell.x);
                const top = lines(cell.y);
                const text = cell.value === undefined ? '' : format(cell.value);
                const fits =
                  cellLabels &&
                  text !== '' &&
                  measure(text) + 8 <= columns.bandwidth &&
                  lines.bandwidth >= 16;
                return (
                  <g key={`${cell.y}\u0000${cell.x}`}>
                    <rect
                      {...mark(cell)}
                      x={left}
                      y={top}
                      width={columns.bandwidth}
                      height={lines.bandwidth}
                      rx={1}
                      data-missing={cell.value === undefined || undefined}
                      style={{
                        fill:
                          cell.value === undefined
                            ? missingFill
                            : color(cell.value),
                      }}
                    />
                    {fits && cell.value !== undefined && (
                      <PlotLabel
                        x={left + columns.bandwidth / 2}
                        y={top + lines.bandwidth / 2}
                        variant="note"
                        inside={color(cell.value)}
                      >
                        {text}
                      </PlotLabel>
                    )}
                  </g>
                );
              })}
            </>
          );
        }}
      </ChartFrame>
    </div>
  );
}

export type HeatmapTooltipContentProps = { reading: HeatmapReading<unknown> };

/** The heatmap's own tooltip content, for custom tooltips that add to it. */
export function HeatmapTooltipContent({ reading }: HeatmapTooltipContentProps) {
  return (
    <>
      <strong>{reading.label}</strong>
      <span>{reading.text}</span>
    </>
  );
}
