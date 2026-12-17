import { formatNumber } from '@altertable/data-app/format';
import { numberFormat } from '@altertable/data-app/internal';
import { useRef, useState, type ComponentRef, type RefObject } from 'react';

import type { ChartItem, ValueChartProps } from './chart-data.ts';
import { useValueChartItems } from './chart-data.ts';
import { chartItemColor } from './chartColor.ts';
import { ChartLegend } from './ChartLegend.tsx';
import {
  ExplorationActionControl,
  useChartActions,
  explorationMenuEvents,
  pressMenuTrigger,
  ExplorationActionMenu,
  getPrimaryExplorationAction,
} from './ExplorationActionControl.tsx';
import { AppIcon } from './icons.ts';
import { MenuButton, MenuTrigger } from './Menu.tsx';
import { Placeholder } from './Placeholder.tsx';
import { Tooltip } from './Tooltip.tsx';

export type PieChartItem = ChartItem;
export type PieChartProps<Row extends PieChartItem = PieChartItem> =
  ValueChartProps<Row> & {
    /** Omit the built-in key when composing a separate ChartLegend. */
    showLegend?: boolean;
  };

/** Nonnegative, mutually exclusive parts; shares use the sum of supplied items.
 * Include Other to represent the whole. Zero values remain in the legend; all-zero
 * data shows an empty circle. Colors follow item order. Compose inside VisualizationWidget;
 * hover/touch tooltips coordinate slice and legend emphasis without caller state. */
export function PieChart<Row extends PieChartItem>({
  items: suppliedItems,
  unit,
  ariaLabel,
  showLegend = true,
  formatValue = formatNumber,
  itemActions,
  loading = false,
  empty,
}: PieChartProps<Row>) {
  const items = useValueChartItems('pie', ariaLabel, suppliedItems);
  const chartActions = useChartActions();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [plotOpen, setPlotOpen] = useState(false);
  const [legendId, setLegendId] = useState<string | null>(null);
  const menuTriggers = useRef(new Map<string, ComponentRef<'button'>>());
  const plotMenuTriggers = useRef(new Map<string, ComponentRef<'button'>>());
  const maximum = items.reduce((max, item) => Math.max(max, item.value), 0);
  const total = maximum
    ? items.reduce((sum, item) => sum + item.value / maximum, 0)
    : 0;
  let cursor = -Math.PI / 2;
  const slices: {
    row: Row;
    share: number;
    color: string;
    path: string;
  }[] = [];
  for (const [index, item] of items.entries()) {
    const share = total ? item.value / maximum / total : 0;
    const start = cursor;
    cursor += share * Math.PI * 2;
    slices.push({
      row: item,
      share,
      color: chartItemColor(item.id, index),
      path: ringSlice(start, cursor),
    });
  }
  const sum = items.reduce((value, item) => value + item.value, 0);
  const activeId = plotOpen && previewId ? previewId : legendId;
  const active = items.find(item => item.id === activeId);
  function percent(share: number) {
    return numberFormat('en-US', {
      style: 'percent',
      maximumFractionDigits: 1,
    }).format(share);
  }
  function detail(slice: (typeof slices)[number]) {
    const item = slice.row;
    return (
      <>
        <strong>{item.label}</strong>
        <span>
          {formatValue(item.value)} {unit} · {percent(slice.share)}
        </span>
      </>
    );
  }
  function actionsFor(slice: (typeof slices)[number]) {
    const item = slice.row;
    return chartActions.actions(
      itemActions?.(item) ?? [],
      item.label,
      `${formatValue(item.value)} ${unit} · ${percent(slice.share)}`
    );
  }
  const preview = slices.find(slice => slice.row.id === previewId);
  return (
    <figure
      className="altertable-pie-chart"
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
    >
      {(loading || items.length === 0) && (
        <Placeholder
          loading={loading}
          empty={empty}
          shape={
            <div className="altertable-pie-placeholder">
              <span className="altertable-placeholder-shape" />
            </div>
          }
        />
      )}
      {!loading && items.length > 0 && (
        <>
          <div className="altertable-pie-plot">
            <Tooltip
              variant="chart"
              className="altertable-pie-tooltip"
              onOpenChange={setPlotOpen}
              content={preview ? detail(preview) : null}
            >
              <svg
                viewBox="0 0 220 220"
                aria-hidden={itemActions ? undefined : true}
                aria-label={itemActions ? ariaLabel : undefined}
                focusable={itemActions ? undefined : false}
                role={itemActions ? 'group' : undefined}
              >
                {total === 0 ? (
                  <circle
                    cx="110"
                    cy="110"
                    r="100"
                    className="altertable-pie-empty"
                  />
                ) : (
                  slices
                    .filter(slice => slice.share > 0)
                    .map(slice => {
                      const item = slice.row;
                      const menuTrigger = {
                        get current() {
                          return (
                            menuTriggers.current.get(item.id) ??
                            plotMenuTriggers.current.get(item.id) ??
                            null
                          );
                        },
                      };
                      const action = getPrimaryExplorationAction(
                        actionsFor(slice)
                      );
                      const opensMenu =
                        !action && (itemActions?.(item).length ?? 0) > 1;
                      return (
                        <path
                          key={item.id}
                          d={slice.path}
                          fill={slice.color}
                          className="altertable-pie-slice"
                          data-active={
                            item.id ===
                              (plotOpen && previewId
                                ? previewId
                                : showLegend
                                  ? legendId
                                  : null) || undefined
                          }
                          onPointerDown={event => {
                            if (plotOpen && previewId !== item.id)
                              event.preventDefault();
                            setPreviewId(item.id);
                          }}
                          onClick={event => {
                            if (action) action.onSelect(event.currentTarget);
                            else if (opensMenu)
                              pressMenuTrigger(
                                menuTrigger.current,
                                event.detail > 0
                              );
                          }}
                          onContextMenu={
                            explorationMenuEvents(menuTrigger).onContextMenu
                          }
                          onKeyDown={event => {
                            explorationMenuEvents(menuTrigger).onKeyDown(event);
                            if (
                              (action || opensMenu) &&
                              (event.key === 'Enter' || event.key === ' ')
                            ) {
                              event.preventDefault();
                              if (action) action.onSelect(event.currentTarget);
                              else pressMenuTrigger(menuTrigger.current, false);
                            }
                          }}
                          aria-label={
                            action
                              ? `${item.label}: ${formatValue(item.value)} ${unit}. ${action.label}`
                              : opensMenu
                                ? `${item.label}: ${formatValue(item.value)} ${unit}. Actions`
                                : undefined
                          }
                          role={action || opensMenu ? 'button' : undefined}
                          data-atbl-control={
                            action || opensMenu ? 'action' : undefined
                          }
                          tabIndex={action || opensMenu ? 0 : undefined}
                          onPointerEnter={event => {
                            if (event.pointerType === 'mouse')
                              setPreviewId(item.id);
                          }}
                          onPointerLeave={event => {
                            if (event.pointerType === 'mouse')
                              setPreviewId(null);
                          }}
                        />
                      );
                    })
                )}
              </svg>
            </Tooltip>
            {slices.map(slice => {
              const item = slice.row;
              const actions = actionsFor(slice);
              if (actions.length === 0) return null;
              return (
                <span key={item.id} className="altertable-sr-only">
                  <ExplorationActionControl
                    ref={element => {
                      if (element)
                        plotMenuTriggers.current.set(item.id, element);
                      else plotMenuTriggers.current.delete(item.id);
                    }}
                    actions={actions}
                    ariaLabel={`${item.label} actions`}
                    contextOnly
                    hidePrimary
                  />
                </span>
              );
            })}
            {/* The whole, or the part the reader points at. */}
            {total > 0 && (
              <p className="altertable-pie-center" aria-hidden="true">
                <strong>{formatValue(active ? active.value : sum)}</strong>
                <span>{active ? active.label : unit}</span>
              </p>
            )}
            {total === 0 && (
              <span className="altertable-pie-empty-label">
                No nonzero values
              </span>
            )}
          </div>
          {showLegend && (
            <ChartLegend
              layout="vertical"
              aria-label={`${ariaLabel} legend`}
              className="altertable-pie-legend"
            >
              {slices.map(slice => {
                const item = slice.row;
                const actions = actionsFor(slice);
                const menuTrigger: RefObject<ComponentRef<'button'> | null> = {
                  get current() {
                    return menuTriggers.current.get(item.id) ?? null;
                  },
                };
                const contents = (
                  <>
                    <ChartLegend.Marker kind="square" color={slice.color} />
                    <ChartLegend.Label className="altertable-pie-label">
                      {item.label}
                    </ChartLegend.Label>
                    {actions.length > 0 && (
                      <AppIcon
                        name="moreActions"
                        size={14}
                        className="altertable-pie-menu-indicator"
                      />
                    )}
                    <strong className="altertable-pie-value">
                      {formatValue(item.value)}
                      <span className="altertable-sr-only"> {unit},</span>
                    </strong>
                    <span className="altertable-pie-share">
                      {percent(slice.share)}
                    </span>
                  </>
                );
                return (
                  <ChartLegend.Item key={item.id}>
                    <Tooltip
                      variant="chart"
                      content={detail(slice)}
                      onOpenChange={open =>
                        setLegendId(current =>
                          open ? item.id : current === item.id ? null : current
                        )
                      }
                    >
                      {actions.length ? (
                        <MenuTrigger>
                          <MenuButton
                            {...explorationMenuEvents(menuTrigger)}
                            ref={element => {
                              if (element)
                                menuTriggers.current.set(item.id, element);
                              else menuTriggers.current.delete(item.id);
                            }}
                          >
                            {contents}
                          </MenuButton>
                          <ExplorationActionMenu
                            actions={actions}
                            ariaLabel={item.label}
                            triggerRef={menuTrigger}
                            placement="bottom start"
                          />
                        </MenuTrigger>
                      ) : (
                        <button
                          type="button"
                          data-atbl-focus="ring"
                          data-atbl-control="default"
                          tabIndex={-1}
                        >
                          {contents}
                        </button>
                      )}
                    </Tooltip>
                  </ChartLegend.Item>
                );
              })}
            </ChartLegend>
          )}
        </>
      )}
      {chartActions.feedback}
    </figure>
  );
}

const outer = 100;
const inner = 64;

/** A ring segment from `start` to `end`, in radians, drawn through its middle so
 * a whole ring still closes. */
function ringSlice(start: number, end: number) {
  const middle = (start + end) / 2;
  function point(angle: number, radius: number) {
    return `${110 + Math.cos(angle) * radius},${110 + Math.sin(angle) * radius}`;
  }
  return [
    `M${point(start, outer)}`,
    `A${outer},${outer} 0 0 1 ${point(middle, outer)}`,
    `A${outer},${outer} 0 0 1 ${point(end, outer)}`,
    `L${point(end, inner)}`,
    `A${inner},${inner} 0 0 0 ${point(middle, inner)}`,
    `A${inner},${inner} 0 0 0 ${point(start, inner)}`,
    'Z',
  ].join('');
}
