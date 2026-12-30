import {
  Chart,
  RankedList,
  type ChartRange,
} from '@altertable/data-app-visualization';
import { ChartRangeContext } from '@altertable/data-app-visualization/internal';
import type { MetricFormat } from '@altertable/data-app/format';
import { isRecord, type FilterCollection } from '@altertable/data-app/internal';
import { use } from 'react';

import type { BreakdownRow } from '../drivers.ts';
import { applyPeriod, memberLabel, rowDrills, text } from '../exploration.ts';
import type { LoadedBreakdown } from '../explore-bindings.ts';
import { FilterScopeContext, type FilterScope } from '../filter-scope.ts';
import { DeclaredView } from '../view-runtime.tsx';
import { exploredSource } from '../widget-exploration.ts';
import type { MetricDefinition } from './metric.ts';

/** A breakdown's rows as readers know them, each with the drill that keeps only it. */
export function breakdownRows(
  { view, result, filter, parts }: LoadedBreakdown,
  scope: FilterScope
): readonly BreakdownRow[] {
  const source = exploredSource(view, result);
  const { filters } = DeclaredView.definition(view);
  const definition = filter === undefined ? undefined : filters[filter];
  const compared = !source.loading && isCompared(filters, source.input);
  return parts(source).map(part => ({
    ...part,
    // Without a comparison, a query may still return 0 for the earlier period.
    previous: compared ? part.previous : undefined,
    label:
      part.name ??
      (definition ? memberLabel(definition, part.member) : text(part.member)),
    drill:
      filter === undefined || source.loading
        ? undefined
        : rowDrills(
            part,
            [
              {
                filter,
                value: ({ member }) => member,
                name: ({ name }) => name,
              },
            ],
            filters,
            source.input,
            scope
          )[0],
  }));
}

function isCompared(filters: FilterCollection, input: unknown) {
  return Object.entries(filters).some(([name, { kind }]) => {
    const value = isRecord(input) ? input[name] : undefined;
    return kind === 'dateTimeRange' && isRecord(value) && !!value.comparison;
  });
}

/** Cents are noise next to amounts in the thousands. */
export function roundedFormat(
  format: MetricFormat,
  amounts: readonly number[]
): MetricFormat {
  return format.kind === 'currency' &&
    !format.compact &&
    format.maximumFractionDigits === undefined &&
    amounts.some(amount => Math.abs(amount) >= 1000)
    ? { ...format, maximumFractionDigits: 0 }
    : format;
}

type BreakdownChartProps = Pick<MetricDefinition, 'favorableDirection'> & {
  breakdown: LoadedBreakdown;
};

/** A breakdown's rows: days as a line, where a drag narrows the period, and other
 * members ranked. */
export function BreakdownChart({
  breakdown,
  favorableDirection,
}: BreakdownChartProps) {
  const scope = use(FilterScopeContext);
  const rows = breakdownRows(breakdown, scope);
  const { view, filter, label, result } = breakdown;
  const format = roundedFormat(
    breakdown.format,
    rows.map(row => row.current ?? 0)
  );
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
      <ChartRangeContext
        value={range => applyPeriod(scope, filters, filter, wholeDays(range))}
      >
        <Chart
          ariaLabel={label}
          loading={loading}
          rows={rows}
          x={row => text(row.member)}
          series={[
            { id: 'current', label: breakdown.measure, value: 'current' },
          ]}
          valueFormat={format}
          itemActions={itemActions}
        />
      </ChartRangeContext>
    );
  return (
    <RankedList
      ariaLabel={label}
      loading={loading}
      rows={rows
        .flatMap(row =>
          row.current === null ? [] : [{ ...row, current: row.current }]
        )
        .toSorted((a, b) => b.current - a.current)}
      id="id"
      label="label"
      value="current"
      // A percentage's relative change reads as points; What changed shows those.
      previous={format.kind === 'ratio' ? undefined : 'previous'}
      favorableDirection={favorableDirection}
      valueFormat={format}
      limit={5}
      itemActions={itemActions}
    />
  );
}

const day = 86_400_000;

/** The days whose points a drag covers, at least one as a chart ignores shorter drags.
 * A chart's range holds clock times encoded in UTC, where every day is as long. */
function wholeDays({ start, end }: ChartRange): ChartRange {
  return {
    start: new Date(Math.ceil(start.getTime() / day) * day),
    end: new Date((Math.floor(end.getTime() / day) + 1) * day),
  };
}
