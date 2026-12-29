import { type MetricReading } from '@altertable/data-app/internal';

import { useDateFormatting } from '../date-formatting.ts';
import { ContentSkeleton } from './ContentSkeleton.tsx';
import {
  comparisonChange,
  type MetricComparison,
} from './metric-comparison.ts';
import { type MetricDefinition, metricComparison } from './metric.ts';
import { TrendChange } from './TrendChange.tsx';

type UnboundComparisonProps = MetricComparison & {
  label: string;
};

export type ComparisonProps =
  | UnboundComparisonProps
  | {
      metric: MetricDefinition;
      reading: MetricReading;
    };

export function Comparison(props: ComparisonProps) {
  const dateFormatting = useDateFormatting();
  if ('metric' in props) {
    if (props.reading.loading) return <ContentSkeleton variant="panel" />;
    const comparison = metricComparison(
      props.metric,
      props.reading,
      dateFormatting
    );
    if (!comparison) return null;

    return <ComparisonContent {...comparison} label={props.metric.label} />;
  }

  return <ComparisonContent {...props} />;
}

function ComparisonContent({
  label,
  current,
  previous,
  favorableDirection,
}: UnboundComparisonProps) {
  const max =
    Math.max(Math.abs(current.value), Math.abs(previous?.value ?? 0)) || 1;
  const change = comparisonChange({ current, previous, favorableDirection });
  const { percent, tone } = change;

  return (
    <figure
      className="altertable-comparison-visual"
      aria-label={`${label} comparison`}
    >
      <figcaption>{label}</figcaption>
      <div className="altertable-comparison-row" data-period="current">
        <div>
          <span>{current.periodLabel ?? 'Current period'}</span>
          <strong>{current.formattedValue}</strong>
        </div>
        <ComparisonTrack value={current.value} max={max} />
      </div>
      {previous && (
        <div className="altertable-comparison-row" data-period="previous">
          <div>
            <span>{previous.periodLabel ?? 'Previous period'}</span>
            <strong data-missing={previous.value === null || undefined}>
              {previous.formattedValue}
            </strong>
          </div>
          <ComparisonTrack value={previous.value ?? 0} max={max} />
        </div>
      )}
      <p className="altertable-comparison-change" data-tone={tone}>
        {percent === null ? (
          'No comparable previous value'
        ) : (
          <TrendChange
            change={change}
            percent={percent}
            periodLabel={previous?.periodLabel ?? 'previous period'}
            iconSize={17}
          />
        )}
      </p>
    </figure>
  );
}

type ComparisonTrackProps = { value: number; max: number };

/** A small value still shows a sliver, so zero and missing values show no bar. */
function ComparisonTrack({ value, max }: ComparisonTrackProps) {
  return (
    <span className="altertable-comparison-track">
      {value !== 0 && (
        <span style={{ width: `${Math.max(0, value / max) * 100}%` }} />
      )}
    </span>
  );
}
