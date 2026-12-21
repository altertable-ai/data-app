import {
  type ComponentRef,
  Children,
  useId,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
} from 'react';

import { useCaptureCheck } from './capture.ts';
import { chartBarFill } from './chartColor.ts';
import { classNames } from './classNames.ts';
import { useStaticMode } from './VisualizationProvider.tsx';

export type ChartLegendProps = {
  children: ReactNode;
  /** Single-row fits up to four cells before expansion, adapting to available width. */
  layout?: 'horizontal' | 'vertical' | 'single-row';
  align?: 'start' | 'center' | 'end';
  /** Optional cell cap, including expansion. Horizontal legends default to two rows. */
  maxVisibleItems?: number;
} & Omit<ComponentProps<'ul'>, 'children'>;

/** Optional chart key, placed beside any chart with the app's layout components.
 * Items describe displayed series or categories; the caller owns series visibility and interactions. */
function ChartLegendRoot({
  children,
  layout = 'horizontal',
  align = 'start',
  maxVisibleItems,
  className,
  'aria-label': ariaLabel = 'Chart legend',
  ...props
}: ChartLegendProps) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const containerRef = useRef<ComponentRef<'div'>>(null);
  const [columns, setColumns] = useState(2);
  useCaptureCheck(
    columns,
    value => value === measureColumns(containerRef.current)
  );
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    function measure() {
      setColumns(measureColumns(containerRef.current));
    }
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    measure();
    return () => observer.disconnect();
  }, [layout]);
  const items = Children.toArray(children);
  const rowCapacity =
    layout === 'vertical' ? 6 : columns * (layout === 'single-row' ? 1 : 2);
  const configuredLimit =
    typeof maxVisibleItems === 'number' && Number.isFinite(maxVisibleItems)
      ? Math.max(1, Math.floor(maxVisibleItems))
      : rowCapacity;
  const cappedLimit = Math.min(configuredLimit, rowCapacity);
  const limit =
    layout === 'vertical'
      ? configuredLimit
      : cappedLimit >= columns
        ? Math.floor(cappedLimit / columns) * columns
        : cappedLimit;
  const staticMode = useStaticMode();
  const visibleCount = staticMode
    ? items.length
    : items.length > limit
      ? limit - 1
      : limit;
  const hiddenCount = Math.max(0, items.length - visibleCount);
  return (
    <div ref={containerRef} className="altertable-chart-legend-container">
      <ul
        id={listId}
        {...props}
        aria-label={ariaLabel}
        data-layout={layout}
        data-align={align}
        data-expanded={(!staticMode && expanded) || undefined}
        className={classNames('altertable-chart-legend', className)}
      >
        {expanded ? items : items.slice(0, visibleCount)}
        {hiddenCount > 0 && (
          <li className="altertable-chart-legend-overflow">
            <button
              type="button"
              data-atbl-control="action"
              data-atbl-focus="ring"
              className="altertable-chart-legend-action"
              aria-expanded={expanded}
              aria-controls={props.id ?? listId}
              onClick={() => setExpanded(value => !value)}
            >
              {expanded ? 'Show fewer' : `+${hiddenCount} more`}
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}

export type ChartLegendItemProps = ComponentProps<'li'> & {
  inactive?: boolean;
  /** In a `<ChartFrame legend>`, the key its `group` gives this entry's
   * marks: pointing at the entry picks them out. */
  group?: string;
};

/** Descriptive by default; compose a button inside the item for an authored series toggle. */
function ChartLegendItem({
  inactive,
  group,
  className,
  ...props
}: ChartLegendItemProps) {
  return (
    <li
      {...props}
      data-inactive={inactive || undefined}
      data-group={group}
      className={classNames('altertable-chart-legend-item', className)}
    />
  );
}

export type ChartLegendMarkerKind =
  | 'square'
  | 'bar'
  | 'line'
  | 'area'
  | 'point'
  | 'slice';
export type ChartLegendMarkerProps = Omit<ComponentProps<'svg'>, 'children'> & {
  kind: ChartLegendMarkerKind;
  /** The mark's color, such as the fill its marks draw with. */
  color?: string;
  /** Draws the mark open, as the plot draws a forecast or a starting value:
   * a `point`, `square`, `slice`, or `bar` as an outline, and a `line` or
   * `area` dashed. */
  hollow?: boolean;
};

/** Decorative mark; color accepts public palette tokens or any CSS color.
 * Defaults match the shared bar or accent-colored series primitives. */
function ChartLegendMarker({
  kind,
  color = kind === 'bar' ? chartBarFill : 'var(--atbl-chart-1)',
  hollow = false,
  className,
  style,
  ...props
}: ChartLegendMarkerProps) {
  return (
    <svg
      {...props}
      aria-hidden="true"
      focusable="false"
      viewBox={kind === 'square' ? '0 0 8 8' : '0 0 20 12'}
      data-kind={kind}
      data-hollow={hollow || undefined}
      className={classNames('altertable-chart-legend-marker', className)}
      style={{ color, ...style }}
    >
      {kind === 'square' && <rect width="8" height="8" fill="currentColor" />}
      {kind === 'bar' && (
        <path d="M6 11V3Q6 1 8 1H12Q14 1 14 3V11Z" fill="currentColor" />
      )}
      {kind === 'slice' && (
        <rect x="5" y="1" width="10" height="10" rx="2" fill="currentColor" />
      )}
      {kind === 'point' && <circle cx="10" cy="6" r="3" fill="currentColor" />}
      {kind === 'line' && (
        <>
          <path
            d="M1 6H19"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle
            cx="10"
            cy="6"
            r="2.5"
            fill="var(--atbl-surface)"
            stroke="currentColor"
            strokeWidth="2"
          />
        </>
      )}
      {kind === 'area' && (
        <>
          <path
            d="M1 10L7 5L13 7L19 2V11H1Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path
            d="M1 10L7 5L13 7L19 2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

export type ChartLegendLabelProps = ComponentProps<'span'>;
function ChartLegendLabel({
  className,
  children,
  title,
  ...props
}: ChartLegendLabelProps) {
  return (
    <span
      {...props}
      title={title ?? (typeof children === 'string' ? children : undefined)}
      className={classNames('altertable-chart-legend-label', className)}
    >
      {children}
    </span>
  );
}

export const ChartLegend = Object.assign(ChartLegendRoot, {
  Item: ChartLegendItem,
  Marker: ChartLegendMarker,
  Label: ChartLegendLabel,
});

function measureColumns(container: HTMLElement | null) {
  const list = container?.querySelector('.altertable-chart-legend');
  return list
    ? getComputedStyle(list).gridTemplateColumns.split(' ').length
    : 0;
}
