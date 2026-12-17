import { RankedList } from '@altertable/data-app-visualization';
import {
  hasLabel,
  useAuthoringWarning,
  useShownItems,
} from '@altertable/data-app-visualization/internal';
import { formatCount } from '@altertable/data-app/format';
import { type ComponentProps, type ReactNode } from 'react';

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
 * Items without a finite, nonnegative value are skipped and reported as diagnostic warnings.
 * @deprecated Use `<RankedList>` from `@altertable/data-app-react/ui`, which adds the
 * change since a previous period, row actions, and "Show more". */
export function Ranking({
  items: suppliedItems,
  formatValue = formatCount,
  className,
  'aria-label': ariaLabel = 'Ranking',
  ...listProps
}: RankingProps) {
  const items = useShownItems(
    ariaLabel,
    'items',
    suppliedItems,
    (item, unique) =>
      !hasLabel(item.label)
        ? 'with a blank label'
        : Number.isFinite(item.value) && item.value >= 0
          ? unique(item.id)
          : 'without a finite, nonnegative value'
  );
  // Other list props and formatters that return markup have no place to go.
  const dropped = Object.keys(listProps);
  const sample = items[0] && formatValue(items[0].value);
  useAuthoringWarning(
    ariaLabel,
    [
      'Ranking is deprecated. Use RankedList from @altertable/data-app-react/ui.',
      dropped.length > 0 && `Ranking ignores ${dropped.join(', ')}.`,
      sample != null &&
        typeof sample !== 'string' &&
        typeof sample !== 'number' &&
        'Ranking shows values as counts when formatValue returns markup; use RankedList with valueFormat.',
    ]
      .filter(Boolean)
      .join(' ')
  );
  const hasDetail = items.some(item => item.detail != null);
  return (
    <RankedList
      ariaLabel={ariaLabel}
      className={className}
      rows={items}
      id="id"
      label="label"
      value="value"
      detail={hasDetail ? 'detail' : undefined}
      // RankedList formats values as text; a formatter that returns markup reads as a count.
      valueFormat={value => {
        const text = formatValue(value);
        if (typeof text === 'string') return text;
        return typeof text === 'number' ? String(text) : formatCount(value);
      }}
    />
  );
}
