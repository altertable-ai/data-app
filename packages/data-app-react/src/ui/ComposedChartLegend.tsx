import { KEY_SEPARATOR } from '@altertable/data-app/internal';
import { use, useLayoutEffect, useState, type ComponentProps } from 'react';
import { Legend, type LegendPayload } from 'recharts';

import {
  ChartLegendInteractionContext,
  chartLegendSeriesKey,
} from './chart-legend-interaction.tsx';
import { ChartLegend, type ChartLegendMarkerKind } from './ChartLegend.tsx';

export type ComposedChartLegendProps = ComponentProps<typeof Legend> & {
  maxVisibleItems?: number;
  /** Enable hover emphasis and click to focus one or more series. */
  interactive?: boolean;
};
type LegendContentProps = ComposedChartLegendProps & {
  payload?: readonly LegendPayload[];
};

const legendMarkerKinds: Partial<
  Record<NonNullable<LegendPayload['type']>, ChartLegendMarkerKind>
> = {
  square: 'area',
  rect: 'bar',
  line: 'line',
  plainline: 'line',
};

// Series IDs survive sorting, renaming, and removal. Native series without IDs
// can use a unique data key. Ambiguous entries may remount when Recharts replaces
// their payload; object identity prevents them inheriting another series’ state.
function createLegendItemKeys() {
  const identities = new WeakMap<object, number>();
  let nextIdentity = 0;
  function identity(value: object) {
    let id = identities.get(value);
    if (id === undefined) {
      id = nextIdentity++;
      identities.set(value, id);
    }
    return id;
  }
  return (payload: readonly LegendPayload[]) => {
    const keyed = payload.map(entry => {
      const source: unknown = entry.payload;
      const id =
        source && typeof source === 'object' && 'id' in source
          ? source.id
          : undefined;
      const dataKey = entry.dataKey;
      const key =
        chartLegendSeriesKey(id, dataKey) ??
        [
          'object',
          identity(typeof dataKey === 'function' ? dataKey : entry),
        ].join(KEY_SEPARATOR);
      return { entry, key };
    });
    const counts = new Map<string, number>();
    for (const { key } of keyed) counts.set(key, (counts.get(key) ?? 0) + 1);
    return keyed.map(({ entry, key }) => {
      if (counts.get(key) === 1) return { entry, key };
      const source: unknown = entry.payload;
      return {
        entry,
        key: [
          key,
          'object',
          identity(source && typeof source === 'object' ? source : entry),
        ].join(KEY_SEPARATOR),
      };
    });
  };
}

function LegendContent({
  payload = [],
  maxVisibleItems,
  formatter,
  layout,
  align,
  labelStyle,
  iconType,
  iconSize = 8,
  inactiveColor = 'var(--atbl-muted)',
  position,
  verticalAlign,
  onClick,
  onMouseEnter,
  onMouseLeave,
  interactive = true,
  'aria-label': ariaLabel,
}: LegendContentProps) {
  const [getItemKeys] = useState(createLegendItemKeys);
  const interaction = use(ChartLegendInteractionContext);
  const items = getItemKeys(payload);
  const selectableKeys = items.flatMap(({ entry, key }) =>
    entry.type === 'none' ? [] : [key]
  );
  useLayoutEffect(() => {
    interaction?.reconcile(selectableKeys);
  });
  const canInteract =
    interactive &&
    !onClick &&
    interaction &&
    (payload.filter(entry => entry.type !== 'none').length > 1 ||
      interaction.focusedKeys !== null);
  if (!payload.some(entry => entry.type !== 'none')) return null;
  const vertical =
    layout === 'vertical' ||
    (layout === 'auto' && (position === 'left' || position === 'right'));
  return (
    <ChartLegend
      aria-label={ariaLabel}
      className={
        position === 'top' || (position == null && verticalAlign === 'top')
          ? 'altertable-composed-chart-legend-above'
          : position === 'bottom' ||
              (position == null && verticalAlign !== 'middle' && !vertical)
            ? 'altertable-composed-chart-legend-below'
            : undefined
      }
      maxVisibleItems={maxVisibleItems}
      layout={vertical ? 'vertical' : 'horizontal'}
      align={align === 'right' ? 'end' : align === 'left' ? 'start' : 'center'}
    >
      {items.map(({ entry, key }, index) => {
        if (entry.type === 'none') return null;
        const type = iconType ?? entry.type;
        const kind = iconType
          ? (legendMarkerKinds[type ?? 'none'] ?? 'point')
          : 'square';
        const formatLabel = entry.formatter ?? formatter;
        const label = formatLabel
          ? formatLabel(entry.value, entry, index)
          : entry.value;
        const content = (
          <>
            {type !== 'none' &&
              (entry.legendIcon ?? (
                <ChartLegend.Marker
                  kind={kind}
                  color={entry.inactive ? inactiveColor : entry.color}
                  style={{
                    width: iconSize,
                    height: kind === 'square' ? iconSize : iconSize * 0.6,
                  }}
                />
              ))}
            <ChartLegend.Label style={labelStyle}>{label}</ChartLegend.Label>
          </>
        );
        return (
          <ChartLegend.Item
            key={key}
            inactive={entry.inactive}
            data-legend-muted={
              canInteract &&
              interaction.hoveredKey &&
              (!interaction.focusedKeys ||
                interaction.focusedKeys.has(interaction.hoveredKey)) &&
              interaction.hoveredKey !== key
                ? true
                : undefined
            }
            data-legend-excluded={
              canInteract &&
              interaction.focusedKeys &&
              !interaction.focusedKeys.has(key)
                ? true
                : undefined
            }
            onMouseEnter={event => {
              if (canInteract) interaction.hover(key);
              onMouseEnter?.(entry, index, event);
            }}
            onMouseLeave={event => {
              if (canInteract) interaction.hover(null);
              onMouseLeave?.(entry, index, event);
            }}
          >
            {canInteract || onClick ? (
              <button
                type="button"
                data-atbl-control="action"
                data-atbl-focus="ring"
                className="altertable-chart-legend-action"
                aria-pressed={
                  canInteract ? !!interaction.focusedKeys?.has(key) : undefined
                }
                onFocus={() => {
                  if (canInteract) interaction.hover(key);
                }}
                onBlur={() => {
                  if (canInteract) interaction.hover(null);
                }}
                onClick={event => {
                  if (canInteract) interaction.toggle(key, selectableKeys);
                  onClick?.(entry, index, event);
                }}
              >
                {content}
              </button>
            ) : (
              content
            )}
          </ChartLegend.Item>
        );
      })}
    </ChartLegend>
  );
}

/** Opt in inside ComposedChart to derive the shared legend from its displayed series.
 * Native positioning, sorting, formatters, callbacks, and custom content remain available. */
export function ComposedChartLegend({
  maxVisibleItems,
  interactive = true,
  ...props
}: ComposedChartLegendProps) {
  return (
    <Legend
      iconSize={8}
      inactiveColor="var(--atbl-muted)"
      content={
        <LegendContent
          maxVisibleItems={maxVisibleItems}
          interactive={interactive}
        />
      }
      {...props}
    />
  );
}
