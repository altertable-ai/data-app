import {
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';

import {
  primaryAction,
  useMenu,
  withOrigin,
  type MenuAnchor,
  type MenuSections,
  runAction,
} from './action-menu.tsx';
import { Button } from './Button.tsx';
import { formatterFor, type ChartValueFormat } from './chart-model.ts';
import { classNames } from './classNames.ts';
import {
  isContextMenuKey,
  rowMenu,
  type ItemActions,
} from './ExplorationActionControl.tsx';
import { AppIcon } from './icons.ts';
import { Placeholder, type DataStateProps } from './Placeholder.tsx';
import { fieldReader, type RowField } from './row-field.ts';

/** What it means for a value to go up: green when good, red when bad. */
export type RankedListRise = 'good' | 'bad' | 'neutral';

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
  valueFormat?: ChartValueFormat;
  rise?: RankedListRise;
  /** Column headings; without them, numbers take only the room they need. */
  headings?: RankedListHeadings;
  /** Rows that read as chosen, such as the active filter. */
  selected?: (row: Row) => boolean;
  /** Opens the row's own page instead of running its actions. */
  href?: (row: Row) => string | undefined;
  /** Actions for a row. A sole action, or the one marked `primary`, runs on press. */
  itemActions?: ItemActions<Row>;
  /** More entries for a row's menu, after its actions. */
  menu?: (row: Row) => MenuSections;
  /** Rows to show at first, and how many each "Show more" adds. */
  limit?: number;
  /** The fill color, as a CSS color. */
  tone?: string;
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
  valueFormat,
  rise = 'good',
  headings,
  selected,
  href,
  itemActions,
  menu: menuEntries,
  limit,
  tone,
  loading = false,
  empty,
  className,
}: RankedListProps<Row>) {
  const [shown, setShown] = useState(limit ?? Infinity);
  const format = useMemo(() => formatterFor(valueFormat), [valueFormat]);
  const sections = useMemo(
    () => rowMenu(itemActions, menuEntries),
    [itemActions, menuEntries]
  );
  const menu = useMenu();
  const id = fieldReader(idField);
  const label = fieldReader(labelField);
  const value = fieldReader(valueField);
  const previous = previousField && fieldReader(previousField);
  const detail = detailField && fieldReader(detailField);
  const values = rows.map(value);
  const max = Math.max(0, ...values);
  const hasChange = previous !== undefined;
  const visible = rows.slice(0, shown);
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
      style={tone ? ({ '--atbl-ranked-tone': tone } as CSSProperties) : {}}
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
            <li key={id(row)}>
              <RankedRow
                headings={headings}
                fill={fillPercent(values[index] ?? 0, max)}
                value={format(values[index] ?? 0)}
                change={
                  hasChange
                    ? changeOf(values[index] ?? 0, previous(row), rise)
                    : undefined
                }
                detail={detail?.(row)}
                selected={selected?.(row)}
                href={href?.(row)}
                sections={sections?.(row)}
                openMenu={(origin, anchor, entries) =>
                  menu.open({
                    origin,
                    anchor,
                    // The row's name, whether the row or its actions button opened it.
                    label:
                      origin
                        .closest('li')
                        ?.querySelector('.altertable-ranked-label')
                        ?.textContent ?? ariaLabel,
                    sections: withOrigin(entries, origin),
                  })
                }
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

type Change = { text: string; tone: 'positive' | 'negative' | 'neutral' };

function changeOf(
  value: number,
  before: number | null | undefined,
  rise: RankedListRise
): Change | undefined {
  if (before === undefined) return undefined;
  if (before === null || before === 0) return { text: 'New', tone: 'neutral' };
  const percent = Math.round(((value - before) / Math.abs(before)) * 100);
  const text = `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent)}%`;
  // Changes that round to 0% are not worth a color.
  if (percent === 0 || rise === 'neutral') return { text, tone: 'neutral' };
  return {
    text,
    tone: percent > 0 === (rise === 'good') ? 'positive' : 'negative',
  };
}

type RankedRowProps = {
  headings: RankedListHeadings | undefined;
  fill: number;
  value: string;
  change: Change | undefined;
  detail: ReactNode;
  selected: boolean | undefined;
  href: string | undefined;
  sections: MenuSections | undefined;
  openMenu: (
    origin: HTMLElement,
    anchor: MenuAnchor,
    sections: MenuSections
  ) => void;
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
  sections,
  openMenu,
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
  const entries = sections && sections.length > 0 ? sections : undefined;
  const primary = entries && primaryAction(entries);
  const contextMenu = entries && {
    onContextMenu(event: MouseEvent<HTMLElement>) {
      event.preventDefault();
      openMenu(
        event.currentTarget,
        { x: event.clientX, y: event.clientY },
        entries
      );
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (!isContextMenuKey(event)) return;
      event.preventDefault();
      openMenu(event.currentTarget, event.currentTarget, entries);
    },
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
  if (!entries) return <div className="altertable-ranked-row">{content}</div>;
  const row = (
    <button
      type="button"
      className="altertable-ranked-row"
      data-atbl-focus="inset"
      aria-pressed={selected ?? undefined}
      aria-haspopup={primary ? undefined : 'menu'}
      onClick={event => {
        const origin = event.currentTarget;
        if (primary) runAction(primary, origin);
        else
          openMenu(
            origin,
            // A keyboard press has no pointer position to open at.
            event.detail === 0
              ? origin
              : { x: event.clientX, y: event.clientY },
            entries
          );
      }}
      {...contextMenu}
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
        onClick={event =>
          openMenu(event.currentTarget, event.currentTarget, entries)
        }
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
