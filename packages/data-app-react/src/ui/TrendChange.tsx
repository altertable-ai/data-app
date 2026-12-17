import { AppIcon } from '@altertable/data-app-visualization/internal';

import type { comparisonChange } from './metric-comparison.ts';

const directionText = { up: 'Up', down: 'Down', flat: 'No change' } as const;
const toneText = {
  good: ' (favorable)',
  bad: ' (unfavorable)',
  neutral: '',
} as const;

type TrendChangeProps = {
  change: ReturnType<typeof comparisonChange>;
  /** The change's percent, once the caller has checked it is comparable. */
  percent: number;
  periodLabel: string;
  iconSize: number;
};

/**
 * A change's icon, percent, and comparison period. Its direction and tone, which the
 * icon and color show, are also words for assistive technology (WCAG 1.4.1).
 */
export function TrendChange({
  change,
  percent,
  periodLabel,
  iconSize,
}: TrendChangeProps) {
  return (
    <>
      <AppIcon name={change.icon} size={iconSize} />
      <span className="altertable-sr-only">
        {directionText[change.direction]}{' '}
      </span>
      {Math.abs(percent).toFixed(1)}% vs {periodLabel}
      <span className="altertable-sr-only">{toneText[change.tone]}</span>
    </>
  );
}
