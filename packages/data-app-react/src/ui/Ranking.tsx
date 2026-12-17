import { classNames } from '@altertable/data-app-visualization/internal';
import {
  hasLabel,
  useShownItems,
} from '@altertable/data-app-visualization/internal';
import { formatCount } from '@altertable/data-app/format';
import { type ReactNode, type ComponentProps } from 'react';

export type RankingItem = {
  id: string;
  label: ReactNode;
  value: number;
  detail?: ReactNode;
};
export type RankingProps = {
  items: readonly RankingItem[];
  formatValue?: (value: number) => ReactNode;
} & Omit<ComponentProps<'ol'>, 'children'>;

/** Ordered values scaled to the largest visible item, not shares of a whole.
 * Items without a finite, nonnegative value are skipped and reported as diagnostic warnings. */
export function Ranking({
  items: suppliedItems,
  formatValue = formatCount,
  className,
  ...props
}: RankingProps) {
  const items = useShownItems(
    props['aria-label'] ?? 'Ranking',
    'items',
    suppliedItems,
    (item, unique) =>
      !hasLabel(item.label)
        ? 'with a blank label'
        : Number.isFinite(item.value) && item.value >= 0
          ? unique(item.id)
          : 'without a finite, nonnegative value'
  );
  const max = Math.max(0, ...items.map(item => item.value));

  return (
    <ol {...props} className={classNames('altertable-ranking', className)}>
      {items.map(item => (
        <li key={item.id}>
          <div className="altertable-ranking-reading">
            <span>{item.label}</span>
            <strong>{formatValue(item.value)}</strong>
          </div>
          <div className="altertable-ranking-track" aria-hidden="true">
            <span style={{ width: `${max ? (item.value / max) * 100 : 0}%` }} />
          </div>
          {item.detail != null && (
            <div className="altertable-ranking-detail">{item.detail}</div>
          )}
        </li>
      ))}
    </ol>
  );
}
