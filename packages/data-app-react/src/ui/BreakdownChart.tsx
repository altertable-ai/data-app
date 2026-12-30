import { Chart, RankedList } from '@altertable/data-app-visualization';
import { use } from 'react';

import type { BreakdownPart } from '../bindings.ts';
import { memberLabel, rowDrills, text, type Drill } from '../exploration.ts';
import type { LoadedBreakdown } from '../explore-bindings.ts';
import { FilterScopeContext, type FilterScope } from '../filter-scope.ts';
import { DeclaredView } from '../view-runtime.tsx';
import { exploredSource } from '../widget-exploration.ts';
import type { MetricDefinition } from './metric.ts';

export type BreakdownRow = BreakdownPart & { label: string; drill?: Drill };

/** A breakdown's rows as readers know them, each with the drill that keeps only it. */
export function breakdownRows(
  { view, result, filter, parts }: LoadedBreakdown,
  scope: FilterScope
): readonly BreakdownRow[] {
  const source = exploredSource(view, result);
  const { filters } = DeclaredView.definition(view);
  const definition = filter === undefined ? undefined : filters[filter];
  return parts(source).map(part => ({
    ...part,
    label: definition
      ? memberLabel(definition, part.member)
      : text(part.member),
    drill:
      filter === undefined || source.loading
        ? undefined
        : rowDrills(
            part,
            [{ filter, value: ({ member }) => member }],
            filters,
            source.input,
            scope
          )[0],
  }));
}

type BreakdownChartProps = Pick<MetricDefinition, 'favorableDirection'> & {
  breakdown: LoadedBreakdown;
};

/** A breakdown on its own tab: days as a line, and other members ranked. */
export function BreakdownChart({
  breakdown,
  favorableDirection,
}: BreakdownChartProps) {
  const rows = breakdownRows(breakdown, use(FilterScopeContext));
  const { view, filter, label, format, result } = breakdown;
  const { filters } = DeclaredView.definition(view);
  const loading = !result.snapshot;
  function itemActions({ drill }: BreakdownRow) {
    return drill
      ? [
          {
            id: drill.id,
            label: `Drill into ${drill.member}`,
            primary: true,
            onSelect: drill.onSelect,
          },
        ]
      : [];
  }
  if (filter !== undefined && filters[filter]?.kind === 'dateTimeRange')
    return (
      <Chart
        ariaLabel={label}
        loading={loading}
        rows={rows}
        x={row => text(row.member)}
        series={[{ id: 'current', label: breakdown.measure, value: 'current' }]}
        valueFormat={format}
        itemActions={itemActions}
      />
    );
  return (
    <RankedList
      ariaLabel={label}
      loading={loading}
      rows={rows.toSorted((a, b) => b.current - a.current)}
      id="id"
      label="label"
      value="current"
      previous="previous"
      favorableDirection={favorableDirection}
      valueFormat={format}
      limit={10}
      itemActions={itemActions}
    />
  );
}
