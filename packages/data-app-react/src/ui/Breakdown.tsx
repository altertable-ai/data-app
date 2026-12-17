import { chartColor } from '@altertable/data-app-visualization/internal';
import { classNames } from '@altertable/data-app-visualization/internal';
import {
  hasLabel,
  useShownItems,
  useDataWarning,
} from '@altertable/data-app-visualization/internal';
import { formatCount, formatPercent } from '@altertable/data-app/format';
import { type CSSProperties, type ReactNode, type ComponentProps } from 'react';

export type BreakdownItem = { id: string; label: ReactNode; value: number };
export type BreakdownProps = {
  total: number;
  items: readonly BreakdownItem[];
  formatValue?: (value: number) => ReactNode;
} & Omit<ComponentProps<'div'>, 'children'>;

/** Mutually exclusive parts of one observed whole. Every share uses the supplied total.
 * Items without a finite, nonnegative value are skipped, and a total smaller than the
 * remaining items is replaced by their sum; both are reported as diagnostic warnings. */
export function Breakdown({
  total: suppliedTotal,
  items: suppliedItems,
  formatValue = formatCount,
  className,
  ...props
}: BreakdownProps) {
  const name = props['aria-label'] ?? 'Breakdown';
  const items = useShownItems(name, 'items', suppliedItems, (item, unique) =>
    !hasLabel(item.label)
      ? 'with a blank label'
      : Number.isFinite(item.value) && item.value >= 0
        ? unique(item.id)
        : 'without a finite, nonnegative value'
  );
  const sum = items.reduce((sum, item) => sum + item.value, 0);
  // A total smaller than its parts cannot be the observed whole.
  const total =
    Number.isFinite(suppliedTotal) && suppliedTotal >= sum
      ? suppliedTotal
      : sum;
  useDataWarning(
    name,
    total === suppliedTotal
      ? undefined
      : 'Used the sum of items because the total was smaller or not finite.'
  );
  const dominant = total > 0 && items.some(item => item.value / total >= 0.85);

  return (
    <div
      {...props}
      className={classNames('altertable-breakdown', className)}
      data-dominant={dominant || undefined}
    >
      <div className="altertable-breakdown-summary">
        <span>Share of total</span>
        <strong>{formatValue(total)} total</strong>
      </div>
      <div className="altertable-breakdown-bar" aria-hidden="true">
        {items.map(item => (
          <span
            key={item.id}
            style={{
              width: `${total ? (item.value / total) * 100 : 0}%`,
              backgroundColor: chartColor(item.id),
            }}
          />
        ))}
      </div>
      <dl className="altertable-breakdown-list">
        {items.map(item => {
          const share = total ? item.value / total : 0;
          const color = {
            '--altertable-breakdown-color': chartColor(item.id),
          } as CSSProperties;

          return (
            <div
              className="altertable-breakdown-row"
              data-empty={item.value === 0 || undefined}
              key={item.id}
              style={color}
            >
              <dt>
                <span
                  className="altertable-breakdown-swatch"
                  aria-hidden="true"
                />
                {item.label}
              </dt>
              <dd className="altertable-breakdown-value">
                {formatValue(item.value)}
              </dd>
              <dd className="altertable-breakdown-share">
                {formatPercent(share)}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
