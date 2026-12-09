import { KEY_SEPARATOR } from '@altertable/data-app/internal';
import { createContext, use, useState } from 'react';

/** The legend key of a series with an explicit ID. */
export function chartLegendIdKey(id: string | number): string {
  return ['series', typeof id, id].join(KEY_SEPARATOR);
}

export function chartLegendSeriesKey(id: unknown, dataKey: unknown) {
  if (typeof id === 'string' || typeof id === 'number')
    return chartLegendIdKey(id);
  if (typeof dataKey === 'string' || typeof dataKey === 'number')
    return ['data', typeof dataKey, dataKey].join(KEY_SEPARATOR);
  return null;
}

export type ChartLegendInteraction = {
  hoveredKey: string | null;
  focusedKeys: ReadonlySet<string> | null;
  suppressPlotInspection: boolean;
  hover: (key: string | null) => void;
  toggle: (key: string, keys: readonly string[]) => void;
  reconcile: (keys: readonly string[]) => void;
  registerBarAxis: (key: string, axisId: string | number) => () => void;
  /** Extra height an expanded legend needs, so the plot keeps its own height. */
  setLegendExpansion: (height: number) => void;
};

export function reconcileLegendFocus(
  focused: ReadonlySet<string> | null,
  keys: readonly string[]
) {
  if (!focused) return null;
  const available = new Set(keys);
  const next = new Set([...focused].filter(key => available.has(key)));
  if (next.size === 0 || next.size === available.size) return null;
  return next.size === focused.size ? focused : next;
}

export function toggleLegendFocus(
  focused: ReadonlySet<string> | null,
  key: string,
  keys: readonly string[]
) {
  const current = reconcileLegendFocus(focused, keys);
  if (!current) return new Set([key]);
  const next = new Set(current);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next.size === 0 || next.size === new Set(keys).size ? null : next;
}

export const ChartLegendInteractionContext =
  createContext<ChartLegendInteraction | null>(null);

export function useChartLegendSeries(id: unknown, dataKey: unknown) {
  const interaction = use(ChartLegendInteractionContext);
  const key = chartLegendSeriesKey(id, dataKey);
  return {
    inspectingLegend: !!interaction?.suppressPlotInspection,
    hidden: !!(
      key &&
      interaction?.focusedKeys &&
      !interaction.focusedKeys.has(key)
    ),
    dimmed: !!(
      key &&
      interaction?.hoveredKey &&
      (!interaction.focusedKeys ||
        interaction.focusedKeys.has(interaction.hoveredKey)) &&
      interaction.hoveredKey !== key
    ),
  };
}

export function useChartLegendFocus(ids: readonly string[]) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [storedFocusedIds, setStoredFocusedIds] =
    useState<ReadonlySet<string> | null>(null);
  const focusedIds = reconcileLegendFocus(storedFocusedIds, ids);
  function toggle(id: string) {
    setStoredFocusedIds(current => toggleLegendFocus(current, id, ids));
  }
  return {
    hoveredId,
    setHoveredId,
    focusedIds,
    toggle,
    visible: (id: string) => !focusedIds || focusedIds.has(id),
    opacity: (id: string) =>
      focusedIds && !focusedIds.has(id)
        ? 0
        : hoveredId &&
            (!focusedIds || focusedIds.has(hoveredId)) &&
            hoveredId !== id
          ? 0.2
          : 1,
  };
}
