import { useId, useMemo, type ReactNode } from 'react';

import type { MenuSections } from './action-menu.tsx';
import { formatterFor, type ChartValueFormat } from './chart-model.ts';
import { colorScale, scaleBand } from './chart-scales.ts';
import { ChartAxis, ChartFrame, ColorLegend } from './ChartFrame.tsx';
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
  valueFormat?: ChartValueFormat;
  /** The columns in order, such as hours. Defaults to the order rows give. */
  xOrder?: readonly string[];
  /** The rows in order, such as weekdays. Defaults to the order rows give. */
  yOrder?: readonly string[];
  /** Colors two ways from this value, such as 0 for a change. */
  midpoint?: number;
  /** Writes each value in its cell when it fits. Defaults to true. */
  cellLabels?: boolean;
  /** Actions for a cell with data. */
  itemActions?: ItemActions<Row>;
  /** More entries for a cell's menu, after its actions and before copying. */
  menu?: (row: Row) => MenuSections;
  /** Replaces a cell's tooltip content. */
  tooltip?: (cell: HeatmapCell<Row>) => ReactNode;
};

/** One cell: its row and column, and its row of data when it has one. */
export type HeatmapCell<Row> = {
  x: string;
  y: string;
  row: Row | undefined;
  value: number | undefined;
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
  valueFormat,
  xOrder,
  yOrder,
  midpoint,
  cellLabels = true,
  itemActions,
  menu,
  tooltip,
  loading,
  empty,
}: HeatmapProps<Row>) {
  const hatchId = useId();
  const format = formatterFor(valueFormat);
  const { cells, xKeys, yKeys, domain } = useMemo(() => {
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
    <div className="altertable-heatmap">
      {hasData && !loading && (
        <ColorLegend scale={color} format={format} label={valueLabel} />
      )}
      <ChartFrame
        ariaLabel={ariaLabel}
        items={hasData ? cells : []}
        loading={loading}
        empty={empty}
        shape={<HeatmapShape />}
        grid={grid}
        height={() =>
          yKeys.length * Math.max(20, Math.min(36, 220 / yKeys.length)) +
          axisHeight
        }
        label={cell => `${cell.y} · ${cell.x}`}
        reading={cell =>
          `${valueLabel}: ${cell.value === undefined ? 'No data' : format(cell.value)}`
        }
        tooltip={tooltip}
        itemActions={
          itemActions && (cell => (cell.row ? itemActions(cell.row) : []))
        }
        menu={menu && (cell => (cell.row ? menu(cell.row) : []))}
      >
        {({ width, height, measure, mark }) => {
          const gutter = Math.min(
            width / 3,
            Math.ceil(Math.max(0, ...yKeys.map(measure))) + 12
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
              <defs>
                <pattern
                  id={hatchId}
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <line
                    className="altertable-heatmap-hatch"
                    x1="0"
                    x2="0"
                    y1="0"
                    y2="6"
                  />
                </pattern>
              </defs>
              <ChartAxis scale={lines} side="left" at={gutter} />
              <ChartAxis
                scale={columns}
                side="bottom"
                at={height - axisHeight}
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
                      rx={Math.min(4, columns.bandwidth / 4)}
                      data-missing={cell.value === undefined || undefined}
                      style={{
                        fill:
                          cell.value === undefined
                            ? `url(#${hatchId})`
                            : color(cell.value),
                      }}
                    />
                    {fits && cell.value !== undefined && (
                      <PlotLabel
                        x={left + columns.bandwidth / 2}
                        y={top + lines.bandwidth / 2}
                        variant="note"
                        inside={
                          color.intensity(cell.value) > 0.6 ? 'strong' : 'faint'
                        }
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

/** A grid of cells, without values. */
function HeatmapShape() {
  return (
    <div className="altertable-heatmap-placeholder">
      {Array.from({ length: 28 }, (_, index) => (
        <span key={index} className="altertable-placeholder-shape" />
      ))}
    </div>
  );
}
