import {
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
} from 'react';

import {
  itemTriggerProps,
  type MenuAction,
  type MenuSections,
} from './action-menu.tsx';
import { Button } from './Button.tsx';
import { changeOf, type Change } from './change.ts';
import {
  chartLinkStore,
  useLinkState,
  usePointLink,
  type ChartLink,
} from './chart-link.ts';
import { formatterFor, type ChartValueFormat } from './chart-model.ts';
import { withUnit, type ChartUnit } from './chart-unit.ts';
import { classNames } from './classNames.ts';
import { type ItemActions } from './ExplorationActionControl.tsx';
import { AppIcon } from './icons.ts';
import { useItemMenu } from './item-menu.tsx';
import { nodeText } from './node-text.ts';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
import { fieldReader, type RowField } from './row-field.ts';
import { useStaticMode } from './VisualizationProvider.tsx';

export type RankedListHeadings = {
  /** What each row is, such as "Page". */
  label: string;
  /** Names the `detail` column. */
  detail?: string;
  value: string;
};

export type RankedListProps<Row> = {
  ariaLabel: string;
  /** In rank order; the largest value fills its row. */
  rows: readonly Row[];
  /** A stable key per row. */
  id: RowField<Row, string>;
  /** What the row is, with an icon or other content before the text. */
  label: RowField<Row, ReactNode>;
  value: RowField<Row, number>;
  /** The value in the comparison period, to show what changed. */
  previous?: RowField<Row, number | null | undefined>;
  /** Another number worth knowing, under `headings.detail`. */
  detail?: RowField<Row, ReactNode>;
  /** Names what the values count, such as `visitors` or
   * `{ one: 'page', other: 'pages' }`, in readings and menus. */
  unit?: ChartUnit;
  valueFormat?: ChartValueFormat;
  /** Which way the change is good news: `up` colors rises green and falls red,
   * `down` the reverse. Without it, changes stay neutral. */
  favorableDirection?: 'up' | 'down';
  /** Column headings; without them, numbers take only the room they need. */
  headings?: RankedListHeadings;
  /** Rows that read as chosen, such as the active filter. */
  selected?: RowField<Row, boolean>;
  /** Opens the row's own page instead of running its actions. */
  href?: RowField<Row, string | undefined>;
  /** Actions for a row. A sole action, or the one marked `primary`, runs on press. */
  itemActions?: ItemActions<Row>;
  /** More entries for a row's menu, after its actions. */
  menu?: (row: Row) => MenuSections;
  /** Pointing at a row lights its `id` in linked charts, such as its country on
   * a `WorldMap`, and pointing there marks its row. */
  link?: ChartLink;
  /** Rows to show at first, and how many each "Show more" adds. */
  limit?: number;
  /** The fill color, as a CSS color. */
  color?: string;
  className?: string;
} & DataStateProps;

/** Ranks things by their share of the largest one, such as top pages or sources.
 * Bars scale by square root, so the long tail stays visible beside a leader. */
export function RankedList<Row>({
  ariaLabel,
  rows,
  id: idField,
  label: labelField,
  value: valueField,
  previous: previousField,
  detail: detailField,
  unit,
  valueFormat,
  favorableDirection,
  headings,
  selected: selectedField,
  href: hrefField,
  itemActions,
  menu: menuEntries,
  link,
  limit,
  color,
  loading = false,
  empty,
  className,
}: RankedListProps<Row>) {
  const [shown, setShown] = useState(limit ?? Infinity);
  const store = link && chartLinkStore(link);
  const format = useMemo(() => formatterFor(valueFormat), [valueFormat]);
  const id = fieldReader(idField);
  const visible = useStaticMode() ? rows : rows.slice(0, shown);
  const { source, point } = usePointLink(store, key =>
    visible.some(row => id(row) === key)
  );
  const { position } = useLinkState(store);
  const linkedId = position?.source === source ? undefined : position?.key;
  const label = fieldReader(labelField);
  const value = fieldReader(valueField);
  const previous = previousField && fieldReader(previousField);
  const detail = detailField && fieldReader(detailField);
  const selected = selectedField && fieldReader(selectedField);
  const href = hrefField && fieldReader(hrefField);
  function nameOf(row: Row) {
    return nodeText(label(row)) || id(row);
  }
  const menu = useItemMenu<Row>({
    ariaLabel,
    itemActions,
    menu: menuEntries,
    describe: row => ({
      label: nameOf(row),
      // With a unit the value reads alone, as "12 pages"; else after its heading.
      reading: unit
        ? withUnit(format(value(row)), value(row), unit)
        : `${headings?.value ?? 'Value'}: ${format(value(row))}`,
    }),
    table: () => [
      [headings?.label ?? 'Label', headings?.value ?? 'Value'],
      ...rows.map(row => [nameOf(row), format(value(row))]),
    ],
  });
  function pointing(row: Row) {
    return {
      // Rows that move under a pointer at rest are not pointed at.
      onPointerMove: () => point(id(row)),
      onPointerLeave: () => point(null),
      onFocus: (event: FocusEvent) => {
        if (event.target.matches(':focus-visible')) point(id(row));
      },
      onBlur: () => point(null),
    };
  }
  const values = rows.map(value);
  const max = Math.max(0, ...values);
  const hasChange = previous !== undefined;
  const hidden = rows.length - visible.length;
  const step = limit ?? hidden;
  const placeholder = loading || rows.length === 0;
  return (
    <div
      className={classNames('altertable-ranked-list', className)}
      // Without its list, the placeholder carries the name.
      role={placeholder ? 'group' : undefined}
      aria-label={placeholder ? ariaLabel : undefined}
      aria-busy={loading || undefined}
      data-headings={headings ? true : undefined}
      style={color ? ({ '--atbl-ranked-tone': color } as CSSProperties) : {}}
    >
      {headings && (
        <div className="altertable-ranked-headings" aria-hidden>
          <span className="altertable-ranked-label">{headings.label}</span>
          {headings.detail && (
            <span className="altertable-ranked-detail">{headings.detail}</span>
          )}
          {hasChange && (
            <span className="altertable-ranked-change">Change</span>
          )}
          <span className="altertable-ranked-value">{headings.value}</span>
        </div>
      )}
      {placeholder ? (
        <Placeholder
          loading={loading}
          empty={empty}
          shape={<RankedShape rows={limit ?? 5} />}
        />
      ) : (
        <ul aria-label={ariaLabel}>
          {visible.map((row, index) => (
            <li
              key={id(row)}
              data-linked={id(row) === linkedId || undefined}
              {...(link && pointing(row))}
            >
              <RankedRow
                headings={headings}
                fill={fillPercent(values[index] ?? 0, max)}
                value={format(values[index] ?? 0)}
                change={
                  hasChange
                    ? changeOf(
                        values[index] ?? 0,
                        previous(row),
                        favorableDirection
                      )
                    : undefined
                }
                detail={detail?.(row)}
                selected={selected?.(row)}
                href={href?.(row)}
                primary={menu.primary(row)}
                hasActions={menu.hasActions(row)}
                trigger={menu.triggerProps(row)}
                openActions={origin => menu.open(row, origin, origin)}
              >
                {label(row)}
              </RankedRow>
            </li>
          ))}
        </ul>
      )}
      {!placeholder && hidden > 0 && (
        <button
          type="button"
          className="altertable-ranked-more"
          data-atbl-focus="ring"
          onClick={() => setShown(count => count + step)}
        >
          Show {Math.min(step, hidden)} more
          {hidden > step ? ` of ${hidden}` : ''}
        </button>
      )}
      {menu.node}
    </div>
  );
}

type RankedShapeProps = { rows: number };

/** Rows that shorten down the ranking, as a long tail does, without values. */
function RankedShape({ rows }: RankedShapeProps) {
  return (
    <div className="altertable-ranked-placeholder">
      {Array.from({ length: rows }, (_, index) => (
        <div className="altertable-ranked-row" key={index}>
          <span
            className="altertable-placeholder-shape"
            style={{ width: `${92 / Math.sqrt(index + 1)}%` }}
          />
          <span className="altertable-placeholder-shape" />
        </div>
      ))}
    </div>
  );
}

/** Square-root lengths, so small shares stay visible next to a large leader. */
function fillPercent(value: number, max: number) {
  if (max <= 0 || value <= 0) return 0;
  return Math.min(100, (Math.sqrt(value) / Math.sqrt(max)) * 100);
}

type RankedRowProps = {
  headings: RankedListHeadings | undefined;
  fill: number;
  value: string;
  change: Change | undefined;
  detail: ReactNode;
  selected: boolean | undefined;
  href: string | undefined;
  primary: MenuAction | undefined;
  hasActions: boolean;
  trigger: ReturnType<typeof itemTriggerProps>;
  /** Opens the row's menu from its touch actions button. */
  openActions: (origin: HTMLElement) => void;
  children: ReactNode;
};

/** A row presses like a button when it has actions, follows `href` as a link, and
 * otherwise reads as text. Every row with entries also has a context menu. */
function RankedRow({
  headings,
  fill,
  value,
  change,
  detail,
  selected,
  href,
  primary,
  hasActions,
  trigger,
  openActions,
  children,
}: RankedRowProps) {
  const labelId = useId();
  const content = (
    <>
      <span
        aria-hidden
        className="altertable-ranked-fill"
        style={{ width: `${fill}%` }}
      />
      <span id={labelId} className="altertable-ranked-label">
        {children}
      </span>
      {/* Hidden names keep the columns apart when the row is read as one. */}
      {detail !== undefined && (
        <span className="altertable-ranked-detail">
          <Spoken>{headings?.detail}</Spoken>
          {detail}
        </span>
      )}
      {change && (
        <span className="altertable-ranked-change" data-tone={change.tone}>
          <Spoken>change</Spoken>
          {change.text}
        </span>
      )}
      <span className="altertable-ranked-value">
        <Spoken>{headings?.value}</Spoken>
        {value}
      </span>
    </>
  );
  // Every row has a context menu, for copying when it has no actions.
  const contextMenu = {
    onContextMenu: trigger.onContextMenu,
    onKeyDown: trigger.onKeyDown,
  };
  if (href)
    return (
      <a
        className="altertable-ranked-row"
        data-atbl-focus="inset"
        href={href}
        {...contextMenu}
      >
        {content}
      </a>
    );
  if (!hasActions)
    return (
      <div className="altertable-ranked-row" {...contextMenu}>
        {content}
      </div>
    );
  const row = (
    <button
      type="button"
      className="altertable-ranked-row"
      data-atbl-focus="inset"
      aria-pressed={selected ?? undefined}
      {...trigger}
    >
      {content}
      {primary && <Spoken>{primary.label}</Spoken>}
    </button>
  );
  if (!primary) return row;
  // A press runs the primary action; touch screens reach the rest of the menu
  // from a button beside the row, as a right-click or the menu key does elsewhere.
  return (
    <>
      {row}
      <Button
        variant="ghost"
        size="icon-compact"
        className="altertable-ranked-actions"
        aria-labelledby={`${labelId} ${labelId}-actions`}
        aria-haspopup="menu"
        onClick={event => openActions(event.currentTarget)}
      >
        <AppIcon name="moreActions" />
        <span id={`${labelId}-actions`} hidden>
          Actions
        </span>
      </Button>
    </>
  );
}

type SpokenProps = { children?: ReactNode };

/** A comma, and a column's name when it has one, for screen readers only. */
function Spoken({ children }: SpokenProps) {
  return (
    <span className="altertable-sr-only">, {children && <>{children} </>}</span>
  );
}
