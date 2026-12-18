import { formatCount, formatPercent } from '@altertable/data-app/format';
import {
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from 'react';

import type { MenuSections } from './action-menu.tsx';
import { chartColor } from './chartColor.ts';
import { classNames } from './classNames.ts';
import { hasLabel, useDataWarning, useShownItems } from './data-warnings.ts';
import { type ItemActions } from './ExplorationActionControl.tsx';
import { useItemMenu } from './item-menu.tsx';
import { nodeText } from './node-text.ts';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';

export type BreakdownItem = { id: string; label: ReactNode; value: number };
export type BreakdownProps = {
  total: number;
  items: readonly BreakdownItem[];
  formatValue?: (value: number) => ReactNode;
  /** Names the part of `total` no item accounts for, drawn hatched after the
   * items when there is one. Defaults to "Rest". */
  remainderLabel?: string;
  /** Actions for an item. A sole action, or the one marked `primary`, runs
   * when its row is pressed. */
  itemActions?: ItemActions<BreakdownItem>;
  /** More entries for an item's menu, after its actions and before copying. */
  menu?: (item: BreakdownItem) => MenuSections;
} & DataStateProps &
  Omit<ComponentProps<'div'>, 'children'>;

/** Mutually exclusive parts of one observed whole. Every share uses the supplied total,
 * and whatever the parts leave of it shows as the rest. Items without a finite,
 * nonnegative value are skipped, and a total smaller than the remaining items is
 * replaced by their sum; both are reported as diagnostic warnings. */
export function Breakdown({
  total: suppliedTotal,
  items: suppliedItems,
  formatValue = formatCount,
  remainderLabel = 'Rest',
  itemActions,
  menu: menuEntries,
  loading = false,
  empty,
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
  const remainder = total - sum;
  // The part a reader points at or focuses, in the bar and the list at once.
  const [active, setActive] = useState<string | null>(null);
  function text(value: number) {
    return nodeText(formatValue(value)) || String(value);
  }
  function share(value: number) {
    return total ? value / total : 0;
  }
  const menu = useItemMenu<BreakdownItem>({
    ariaLabel: name,
    itemActions,
    menu: menuEntries,
    describe: item => ({
      label: nodeText(item.label) || item.id,
      reading: `${text(item.value)}, ${formatPercent(share(item.value))} of ${text(total)}`,
    }),
    table: () =>
      [
        'Part\tValue\tShare',
        ...items.map(
          item =>
            `${nodeText(item.label) || item.id}\t${text(item.value)}\t${formatPercent(share(item.value))}`
        ),
        ...(remainder > 0
          ? [
              `${remainderLabel}\t${text(remainder)}\t${formatPercent(share(remainder))}`,
            ]
          : []),
      ].join('\n'),
  });
  const placeholder = loading || items.length === 0;
  const parts = [
    ...items.map(item => ({ ...item, rest: false })),
    ...(remainder > 0
      ? [
          {
            id: '\u0000rest',
            label: remainderLabel,
            value: remainder,
            rest: true,
          },
        ]
      : []),
  ];
  // Pointing at a segment or a row, or focusing a row, picks out the part.
  function point(id: string) {
    return {
      'data-dim': (active !== null && active !== id) || undefined,
      onPointerEnter: () => setActive(id),
      onPointerLeave: () => setActive(null),
    };
  }

  return (
    <div
      {...props}
      className={classNames('altertable-breakdown', className)}
      role={placeholder ? 'group' : props.role}
      aria-label={name}
      aria-busy={loading || undefined}
    >
      <div className="altertable-breakdown-summary">
        <span>Share of total</span>
        {!placeholder && <strong>{formatValue(total)} total</strong>}
      </div>
      {placeholder ? (
        <Placeholder
          loading={loading}
          empty={empty}
          shape={<BreakdownShape />}
        />
      ) : (
        <>
          <div className="altertable-breakdown-bar" aria-hidden="true">
            {parts.map(part =>
              part.value > 0 ? (
                <span
                  key={part.id}
                  data-rest={part.rest || undefined}
                  {...point(part.id)}
                  style={{
                    flexGrow: part.value,
                    backgroundColor: part.rest
                      ? undefined
                      : chartColor(part.id),
                  }}
                />
              ) : null
            )}
          </div>
          <ul className="altertable-breakdown-list">
            {parts.map(part => {
              const content = (
                <>
                  <span
                    className="altertable-breakdown-swatch"
                    aria-hidden="true"
                  />
                  <span className="altertable-breakdown-label">
                    {part.label}
                  </span>
                  <span className="altertable-breakdown-value">
                    {formatValue(part.value)}
                  </span>
                  <span className="altertable-breakdown-share">
                    {formatPercent(share(part.value))}
                  </span>
                </>
              );
              const row = {
                className: 'altertable-breakdown-row',
                'data-empty': part.value === 0 || undefined,
                'data-rest': part.rest || undefined,
                style: {
                  '--altertable-breakdown-color': part.rest
                    ? undefined
                    : chartColor(part.id),
                } as CSSProperties,
                ...point(part.id),
                onFocus: () => setActive(part.id),
                onBlur: () => setActive(null),
              };
              if (part.rest)
                return (
                  <li key={part.id} {...row}>
                    {content}
                  </li>
                );
              const item = items.find(entry => entry.id === part.id);
              if (!item) return null;
              const trigger = menu.triggerProps(item);
              return (
                <li key={part.id}>
                  {menu.hasActions(item) ? (
                    <button
                      type="button"
                      data-atbl-focus="inset"
                      data-atbl-control="action"
                      {...row}
                      {...trigger}
                    >
                      {content}
                    </button>
                  ) : (
                    // Every part has a context menu, for copying it. Pointing
                    // only links the row to its segment; the row shows the
                    // same values as text.
                    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- see above
                    <div
                      {...row}
                      onContextMenu={trigger.onContextMenu}
                      onKeyDown={trigger.onKeyDown}
                    >
                      {content}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {menu.node}
    </div>
  );
}

/** A split bar and rows of parts, without values. */
function BreakdownShape() {
  return (
    <div className="altertable-breakdown-placeholder">
      <span className="altertable-placeholder-shape" />
      {[0, 1, 2].map(index => (
        <span key={index} className="altertable-placeholder-shape" />
      ))}
    </div>
  );
}
