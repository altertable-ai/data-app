import { formatPercent } from '@altertable/data-app/format';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';

import type { MenuSections } from './action-menu.tsx';
import { formatterFor } from './chart-model.ts';
import { withUnit } from './chart-unit.ts';
import { chartColor } from './chartColor.ts';
import { classNames } from './classNames.ts';
import { hasLabel, useDataWarning, useShownItems } from './data-warnings.ts';
import { useDrawnParts } from './drawn-parts.ts';
import { type ItemActions } from './ExplorationActionControl.tsx';
import { useItemMenu } from './item-menu.tsx';
import { nodeText } from './node-text.ts';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
import { fieldReader } from './row-field.ts';
import type { SharedProps, SpecProps } from './visualization-props.ts';

export type BreakdownProps<Row> = SharedProps<Row, SpecProps<'breakdown'>> & {
  ariaLabel: string;
  /** Actions for an item. A sole action, or the one marked `primary`, runs
   * when its row is pressed. */
  itemActions?: ItemActions<Row>;
  /** More entries for an item's menu, after its actions and before copying. */
  menu?: (row: Row) => MenuSections;
} & DataStateProps;

/** Mutually exclusive parts of one observed whole. Every share uses the supplied total,
 * and whatever the parts leave of it shows as the rest. Items without a finite,
 * nonnegative value are skipped, and a total smaller than the remaining items is
 * replaced by their sum; both are reported as diagnostic warnings. Past ten parts,
 * static mode sums the smallest. */
export function Breakdown<Row>({
  ariaLabel: name,
  total: suppliedTotal,
  rows,
  id: idField,
  label: labelField,
  value: valueField,
  unit,
  valueFormat,
  remainderLabel = 'Rest',
  itemActions,
  menu: menuEntries,
  loading = false,
  empty,
  className,
}: BreakdownProps<Row>) {
  const format = formatterFor(valueFormat ?? { kind: 'count' });
  function withCount(value: number) {
    return unit ? withUnit(format(value), value, unit) : format(value);
  }
  type Item = { row: Row; id: string; label: ReactNode; value: number };
  /** One drawn part. The sum of small items has no item, and what the items
   * leave of the total has no color either. */
  type Part = Omit<Item, 'row'> & { item: Item | null; color?: string };
  const read = useMemo(() => {
    const [id, label, value] = [
      fieldReader(idField),
      fieldReader(labelField),
      fieldReader(valueField),
    ];
    return rows.map((row): Item => ({
      row,
      id: id(row),
      label: label(row),
      value: value(row),
    }));
  }, [rows, idField, labelField, valueField]);
  const items = useShownItems(name, 'rows', read, (item, unique) =>
    !hasLabel(item.label)
      ? 'with a blank label'
      : Number.isFinite(item.value) && item.value >= 0
        ? unique(item.id)
        : 'without a finite, nonnegative value'
  );
  const sum = items.reduce((sum, item) => sum + item.value, 0);
  // Decimal parts of a whole can add up to a hair more or less than it.
  const whole =
    Math.abs(suppliedTotal - sum) <= sum * 1e-9 ? sum : suppliedTotal;
  // A total smaller than its parts cannot be the observed whole.
  const total = Number.isFinite(whole) && whole >= sum ? whole : sum;
  useDataWarning(
    name,
    total === whole
      ? undefined
      : 'Used the sum of items because the total was smaller or not finite.'
  );
  const remainder = total - sum;
  // The part a reader points at or focuses, in the bar and the list at once.
  const [active, setActive] = useState<string | null>(null);
  function share(value: number) {
    return total ? value / total : 0;
  }
  const menu = useItemMenu<Item>({
    ariaLabel: name,
    itemActions: itemActions && (part => itemActions(part.row)),
    menu: menuEntries && (part => menuEntries(part.row)),
    describe: item => ({
      label: nodeText(item.label) || item.id,
      reading: `${withCount(item.value)}, ${formatPercent(share(item.value))} of ${withCount(total)}`,
    }),
    table: () => [
      ['Part', 'Value', 'Share'],
      ...items.map(item => [
        nodeText(item.label) || item.id,
        format(item.value),
        formatPercent(share(item.value)),
      ]),
      ...(remainder > 0
        ? [[remainderLabel, format(remainder), formatPercent(share(remainder))]]
        : []),
    ],
  });
  const placeholder = loading || items.length === 0;
  const { drawn, others } = useDrawnParts(items);
  const parts: Part[] = drawn.map(item => ({
    ...item,
    item,
    color: chartColor(item.id),
  }));
  if (others)
    parts.push({
      ...others,
      id: '\u0000others',
      color: chartColor('other'),
      item: null,
    });
  if (remainder > 0)
    parts.push({
      id: '\u0000rest',
      label: remainderLabel,
      value: remainder,
      item: null,
    });
  // Pointing at a segment or a row, or focusing a row, picks out the part.
  function point(id: string) {
    return {
      'data-dim': (active !== null && active !== id) || undefined,
      onPointerEnter: () => setActive(id),
      onPointerLeave: () => setActive(null),
    };
  }

  return (
    <figure
      className={classNames('altertable-breakdown', className)}
      aria-label={name}
      aria-busy={loading || undefined}
    >
      <div className="altertable-breakdown-summary">
        <span>Share of total</span>
        {!placeholder && <strong>{format(total)} total</strong>}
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
                  data-rest={!part.color || undefined}
                  {...point(part.id)}
                  style={{
                    flexGrow: part.value,
                    backgroundColor: part.color,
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
                    {format(part.value)}
                  </span>
                  <span className="altertable-breakdown-share">
                    {formatPercent(share(part.value))}
                  </span>
                </>
              );
              const row = {
                className: 'altertable-breakdown-row',
                'data-empty': part.value === 0 || undefined,
                'data-rest': !part.color || undefined,
                style: {
                  '--altertable-breakdown-color': part.color,
                } as CSSProperties,
                ...point(part.id),
                onFocus: () => setActive(part.id),
                onBlur: () => setActive(null),
              };
              const { item } = part;
              if (!item)
                return (
                  <li key={part.id} {...row}>
                    {content}
                  </li>
                );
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
    </figure>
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
