import { BeeswarmChart } from './BeeswarmChart.tsx';
import { Breakdown } from './Breakdown.tsx';
import { toTime } from './chart-model.ts';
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
import { knownTimeZone } from './time-zone.ts';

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
              : new Date(toTime(String(value), timeZone) ?? NaN);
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
  }
}
