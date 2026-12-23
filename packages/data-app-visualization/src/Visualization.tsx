import { BeeswarmChart } from './BeeswarmChart.tsx';
import { Breakdown } from './Breakdown.tsx';
import { parseChartTime } from './chart-time.ts';
import { Chart } from './Chart.tsx';
import { FunnelChart } from './FunnelChart.tsx';
import { FunnelFlow } from './FunnelFlow.tsx';
import { Heatmap } from './Heatmap.tsx';
import { JourneyChart } from './JourneyChart.tsx';
import { PieChart } from './PieChart.tsx';
import { RankedList } from './RankedList.tsx';
import { RetentionChart } from './RetentionChart.tsx';
import { fieldReader } from './row-field.ts';
import { ScatterChart } from './ScatterChart.tsx';
import type { VisualizationSpec } from './spec.ts';
import type { TableColumn } from './table-columns.tsx';
import { Table } from './Table.tsx';
import { knownTimeZone } from './time-zone.ts';
import { WorldMap } from './WorldMap.tsx';

type VisualizationProps<Row> = {
  spec: VisualizationSpec<NoInfer<Row>>;
  rows: readonly Row[];
  ariaLabel: string;
};

/** Draw a parsed spec with an accessible name supplied by the host. */
export function Visualization<Row>({
  spec,
  rows,
  ariaLabel,
}: VisualizationProps<Row>) {
  const timeZone = knownTimeZone(
    'timeZone' in spec ? spec.timeZone : undefined
  );
  const readLabel = fieldReader<Row, string | number>;
  switch (spec.type) {
    case 'chart':
      return (
        <Chart
          {...spec}
          x={fieldReader<Row, string | number>(spec.x)}
          rows={rows}
          ariaLabel={ariaLabel}
        />
      );
    case 'pie':
      return <PieChart {...spec} rows={rows} ariaLabel={ariaLabel} />;
    case 'beeswarm':
      return (
        <BeeswarmChart
          {...spec}
          rows={rows}
          ariaLabel={ariaLabel}
          x={row => {
            const value = row[spec.x];
            return typeof value === 'number'
              ? value
              : new Date(parseChartTime(String(value), timeZone) ?? NaN);
          }}
        />
      );
    case 'scatter':
      return <ScatterChart {...spec} rows={rows} ariaLabel={ariaLabel} />;
    case 'breakdown':
      return (
        <Breakdown
          {...spec}
          label={readLabel(spec.label)}
          rows={rows}
          ariaLabel={ariaLabel}
        />
      );
    case 'heatmap':
      return <Heatmap {...spec} rows={rows} ariaLabel={ariaLabel} />;
    case 'funnel-flow':
      return (
        <FunnelFlow
          {...spec}
          label={readLabel(spec.label)}
          rows={rows}
          ariaLabel={ariaLabel}
        />
      );
    case 'funnel':
      return <FunnelChart {...spec} rows={rows} ariaLabel={ariaLabel} />;
    case 'retention':
      return <RetentionChart {...spec} rows={rows} ariaLabel={ariaLabel} />;
    case 'journey':
      return <JourneyChart {...spec} rows={rows} ariaLabel={ariaLabel} />;
    case 'ranked-list':
      return (
        <RankedList
          {...spec}
          detail={
            spec.detail === undefined ? undefined : readLabel(spec.detail)
          }
          label={readLabel(spec.label)}
          rows={rows}
          ariaLabel={ariaLabel}
        />
      );
    case 'world-map':
      return (
        <WorldMap
          {...spec}
          country={fieldReader<Row, string | null | undefined>(spec.country)}
          daylightAt={readInstant(spec.daylightAt)}
          rows={rows}
          ariaLabel={ariaLabel}
        />
      );
    case 'table': {
      const [first, ...others] = spec.columns;
      return (
        <Table
          {...spec}
          id={readLabel(spec.id)}
          columns={[tableColumn<Row>(first), ...others.map(tableColumn<Row>)]}
          rows={rows}
          ariaLabel={ariaLabel}
        />
      );
    }
  }
}

type TableSpec<Row> = Extract<
  VisualizationSpec<NoInfer<Row>>,
  { type: 'table' }
>;

/** Reads JSON cells, which hold times as ISO strings. */
function tableColumn<Row>(
  column: TableSpec<Row>['columns'][number]
): TableColumn<Row> {
  switch (column.type) {
    case 'number':
      return column;
    case 'datetime': {
      const read = fieldReader<Row, string | null | undefined>(column.value);
      return { ...column, value: row => readMoment(read(row)) };
    }
    default:
      return {
        ...column,
        value: fieldReader<Row, string | number | boolean | null | undefined>(
          column.value
        ),
      };
  }
}

/** Leaves calendar days as text, which tables show without a time. */
function readMoment(value: string | null | undefined) {
  if (!value || value.length === 10) {
    return value;
  }
  return readInstant(value);
}

function readInstant(value: string | undefined) {
  const time = value === undefined ? null : parseChartTime(value);
  return time === null ? null : new Date(time);
}
