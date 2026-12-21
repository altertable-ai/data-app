import { Chart } from './Chart.tsx';
import { RankedList } from './RankedList.tsx';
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
    case 'ranked-list':
      return <RankedList {...spec.props} ariaLabel={ariaLabel} />;
  }
}
