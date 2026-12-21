import { BeeswarmChart } from './BeeswarmChart.tsx';
import { Breakdown } from './Breakdown.tsx';
import { Chart } from './Chart.tsx';
import { FunnelChart } from './FunnelChart.tsx';
import { FunnelFlow } from './FunnelFlow.tsx';
import { Heatmap } from './Heatmap.tsx';
import { JourneyChart } from './JourneyChart.tsx';
import { PieChart } from './PieChart.tsx';
import { RankedList } from './RankedList.tsx';
import { RetentionChart } from './RetentionChart.tsx';
import { ScatterChart } from './ScatterChart.tsx';
import type { VisualizationSpec } from './spec.ts';

type VisualizationProps = {
  spec: VisualizationSpec;
  ariaLabel: string;
};

/** Draw a parsed spec with an accessible name supplied by the host. */
export function Visualization({ spec, ariaLabel }: VisualizationProps) {
  switch (spec.type) {
    case 'chart':
      return <Chart {...spec.props} ariaLabel={ariaLabel} />;
    case 'pie':
      return <PieChart {...spec.props} ariaLabel={ariaLabel} />;
    case 'beeswarm':
      return (
        <BeeswarmChart
          {...spec.props}
          ariaLabel={ariaLabel}
          x={row => {
            const value = row[spec.props.x] ?? NaN;
            return typeof value === 'number' ? value : new Date(value);
          }}
        />
      );
    case 'scatter':
      return <ScatterChart {...spec.props} ariaLabel={ariaLabel} />;
    case 'breakdown':
      return <Breakdown {...spec.props} ariaLabel={ariaLabel} />;
    case 'heatmap':
      return <Heatmap {...spec.props} ariaLabel={ariaLabel} />;
    case 'funnel-flow':
      return <FunnelFlow {...spec.props} ariaLabel={ariaLabel} />;
    case 'funnel':
      return <FunnelChart {...spec.props} ariaLabel={ariaLabel} />;
    case 'retention':
      return <RetentionChart {...spec.props} ariaLabel={ariaLabel} />;
    case 'journey':
      return <JourneyChart {...spec.props} ariaLabel={ariaLabel} />;
    case 'ranked-list':
      return <RankedList {...spec.props} ariaLabel={ariaLabel} />;
  }
}
