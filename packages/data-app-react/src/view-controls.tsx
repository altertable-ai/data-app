import type { DateTimeRangeSelection } from '@altertable/data-app/contract';
import type {
  NumberFilter,
  NumberSelection,
  BooleanSelection,
} from '@altertable/data-app/contract';
import {
  parseFacetOptions,
  type DimensionSelection,
} from '@altertable/data-app/contract';
import {
  referenceStep,
  resolveFilterInput,
  type FilterInput,
} from '@altertable/data-app/internal';
import { facetSource, type FacetFilter } from '@altertable/data-app/internal';
import {
  dimensionSource,
  type SourceDimensionFilter,
} from '@altertable/data-app/internal';
import type { AppFilter } from '@altertable/data-app/internal';
import {
  type DimensionSelectionFilter,
  type DimensionValue,
} from '@altertable/data-app/internal';
import { hashKey, useQueries, useQueryClient } from '@tanstack/react-query';
import {
  startTransition,
  use,
  useEffectEvent,
  useLayoutEffect,
  useOptimistic,
  useReducer,
  useState,
  type ReactNode,
} from 'react';

import { DataAppContext } from './app-context.ts';
import {
  startMarkedLoad,
  usePageRefresh,
  type PageRefresh,
} from './page-refresh.tsx';
import {
  SearchSuggestionsContext,
  balanceSearchSuggestions,
} from './search-suggestions.ts';
import {
  useAppFiltersInTransition,
  type FilterValues,
  type FilterCollection,
} from './ui/app-filters.ts';
import { ChoicePicker } from './ui/ChoicePicker.tsx';
import { DateTimeRangePicker } from './ui/DateTimeRangePicker.tsx';
import { DimensionPicker } from './ui/DimensionPicker.tsx';
import { NumberFilterPicker } from './ui/NumberFilterPicker.tsx';
import type { ControlLabelPlacement } from './ui/PickerField.tsx';
import { SearchField, type SearchFieldProps } from './ui/SearchField.tsx';
import { SearchTypeahead } from './ui/SearchTypeahead.tsx';
import { Select } from './ui/Select.tsx';
import {
  ViewControlBar,
  type ActiveFilterControl,
} from './view-control-bar.tsx';
import type { FilterControls } from './view-runtime.tsx';

/** A view's URL-backed filter values, resolved for its operation input. Relative
 * ranges resolve from `refresh` unless something newer changed their reference.
 * Otherwise they resolve from the page's time rounded down to the app's shortest
 * query maxAge, so page loads within that step share the host's cached results.
 * A filter change renders as a transition, so a heavy app cannot block input;
 * controls show their own committed value at once through `OptimisticValue`. */
export function useFilterValues<Collection extends FilterCollection>(
  definitions: Collection,
  refresh?: PageRefresh
) {
  const filters = useAppFiltersInTransition(definitions);
  const queries = use(DataAppContext)?.queries;
  const step = queries ? referenceStep(queries) : 0;
  const [referenceRevision, refreshReference] = useReducer(
    value => value + 1,
    0
  );
  const selectionKey = JSON.stringify(filters.values);
  const referenceKey = JSON.stringify([
    selectionKey,
    referenceRevision,
    filters.calendarRevision,
  ]);
  const [snapshot, setSnapshot] = useState(() => ({
    key: referenceKey,
    reference: new Date(),
  }));
  let reference = snapshot.reference;
  if (snapshot.key !== referenceKey) {
    // A new selection, retry, or reporting day starts a new execution snapshot.
    // eslint-disable-next-line react/purity
    reference = new Date();
    setSnapshot({ key: referenceKey, reference });
  }
  const hasDateFilter = Object.values(definitions).some(
    filter => filter.kind === 'dateTimeRange'
  );
  function resolve(refresh?: PageRefresh): FilterInput<Collection> {
    return refresh && refresh.reference > reference
      ? resolveFilterInput(definitions, filters.values, refresh.reference)
      : resolveFilterInput(definitions, filters.values, reference, step);
  }

  return {
    ...filters,
    resolve,
    resolved: resolve(refresh),
    /** How far page loads round relative ranges down; 0 when they read up to now. */
    referenceStep: step,
    /** Start a new reference time for relative ranges; false when none needs one. */
    refreshTime() {
      if (!hasDateFilter) return false;
      refreshReference();
      return true;
    },
  };
}

/** Controls for every declared filter. URL values resolve before facets; a facet's
 * options follow its operation's filters, which key its cached, bounded loading. */
export function useFilterControls<Collection extends FilterCollection>(
  definitions: Collection,
  operationFilters: Readonly<Record<string, FilterCollection>>,
  clientScope: string,
  loadFacet: (
    operation: string,
    input: unknown,
    options: { signal: AbortSignal; forceRefresh: boolean }
  ) => Promise<unknown>
): FilterControls {
  const filters = useFilterValues(definitions);
  const resolved = filters.resolved;
  const queryClient = useQueryClient();
  const { current: refresh } = usePageRefresh();
  /** The refresh each filter applied when it was last opened. */
  const [opened, setOpened] = useState<Record<string, PageRefresh>>({});
  /** Describe one filter's options request. Its `loadId` is forced once per refresh. */
  function defineLoad({
    name,
    filter,
    operation,
    input,
    queryKey,
    loadId,
  }: {
    name: string;
    filter:
      | FacetFilter<DimensionValue, string>
      | SourceDimensionFilter<DimensionValue>;
    operation: string;
    input: unknown;
    queryKey: readonly unknown[];
    loadId: string;
  }) {
    function run(signal: AbortSignal, forceRefresh: boolean) {
      return loadFacet(operation, input, { signal, forceRefresh }).then(
        result => parseFacetOptions(result, filter)
      );
    }
    return {
      name,
      loadId,
      query: {
        queryKey,
        queryFn({ signal }: { signal: AbortSignal }) {
          return refresh
            ? refresh.load(loadId, force => run(signal, force))
            : run(signal, false);
        },
        staleTime: 60_000,
        gcTime: 300_000,
      },
    };
  }
  const facets = Object.entries(definitions).filter(
    (entry): entry is [string, FacetFilter<DimensionValue, string>] =>
      entry[1].kind === 'dimension' &&
      entry[1].optionsSource === 'query' &&
      facetSource in entry[1]
  );
  const sourceDimensions = Object.entries(definitions).filter(
    (entry): entry is [string, SourceDimensionFilter<DimensionValue>] =>
      entry[1].kind === 'dimension' && dimensionSource in entry[1]
  );
  const optionLoads = [
    ...facets.map(([name, filter]) => {
      const operation = filter[facetSource].operation;
      // The options operation may read this facet too; it lists every member.
      const values: Record<string, unknown> = {
        ...filters.resolve(opened[name]),
        [name]: { kind: 'all' },
      };
      return {
        name,
        filter,
        operation,
        input: Object.fromEntries(
          Object.keys(operationFilters[operation] ?? {}).map(key => [
            key,
            values[key],
          ])
        ),
      };
    }),
    ...sourceDimensions.map(([name, filter]) => ({
      name,
      filter,
      operation: filter[dimensionSource].operation,
      input: { member: null },
    })),
  ].map(source => {
    const key = ['dimension-facet', clientScope, source.name];
    return defineLoad({
      ...source,
      queryKey: [...key, source.operation, source.input],
      // Other filters change the options' input, but not which options to refresh.
      loadId: hashKey(key),
    });
  });
  const lookupLoads = sourceDimensions.flatMap(([name, filter]) => {
    const selection = resolved[name] as DimensionSelection;
    if (selection.kind === 'all') return [];
    const operation = filter[dimensionSource].operation;
    return selection.members.flatMap(member => {
      if (member.kind !== 'value') return [];
      const queryKey = [
        'dimension-member',
        clientScope,
        name,
        operation,
        member.value,
      ];
      return defineLoad({
        name,
        filter,
        operation,
        input: { member: member.value },
        queryKey,
        loadId: hashKey(queryKey),
      });
    });
  });
  const loads = [...optionLoads, ...lookupLoads];
  const markLoads = useEffectEvent(() => {
    for (const { loadId } of loads) refresh?.mark(loadId);
  });
  const startOpenedLoads = useEffectEvent(() => {
    for (const { name, loadId, query } of loads)
      if (refresh && opened[name] === refresh && refresh.isMarked(loadId))
        startMarkedLoad(queryClient, query);
  });
  // Options refresh when their filter opens, or with the next load before that.
  useLayoutEffect(() => markLoads(), [refresh]);
  useLayoutEffect(() => startOpenedLoads(), [opened]);
  const optionQueries = useQueries({
    queries: optionLoads.map(({ query }) => query),
  });
  const facetState = new Map<string, (typeof optionQueries)[number]>();
  for (const [index, { name }] of optionLoads.entries()) {
    const query = optionQueries[index];
    if (query) facetState.set(name, query);
  }
  const lookupQueries = useQueries({
    queries: lookupLoads.map(({ query }) => query),
  });
  function dimensionState(
    name: string,
    filter: DimensionSelectionFilter<DimensionValue>
  ) {
    const facet = facetState.get(name);
    const selected = lookupLoads.flatMap((item, index) => {
      const lookup = lookupQueries[index];
      return item.name === name && lookup ? [lookup] : [];
    });
    const options = [...(facet?.data ?? filter.options)];
    for (const lookup of selected)
      for (const option of lookup.data ?? []) {
        const index = options.findIndex(item => item.value === option.value);
        if (index < 0) options.push(option);
        else options[index] = option;
      }
    return {
      options,
      loading: [facet, ...selected].some(
        item => item?.isPending || item?.isFetching
      ),
      error: !!facet?.isError || selected.some(item => item.isError),
      open: () => {
        if (refresh && opened[name] !== refresh)
          setOpened(previous => ({ ...previous, [name]: refresh }));
      },
      retry: () => {
        void facet?.refetch();
        for (const lookup of selected) void lookup.refetch();
      },
    };
  }
  const primaryFilters: ReactNode[] = [];
  const displayOptions: { primary: ReactNode[]; secondary: ReactNode[] } = {
    primary: [],
    secondary: [],
  };
  const allFilters: ReactNode[] = [];
  const activeFilters: ActiveFilterControl[] = [];
  let activeFilterCount = 0;
  let changedDisplayOptionCount = 0;
  let hasActiveFilters = false;
  const clearedFilters: Partial<FilterValues<Collection>> = {};
  const searchControls: ReactNode[] = [];
  for (const [key, definition] of Object.entries(definitions)) {
    const name = key as keyof Collection & string;
    const value = filters.values[name];
    const filter = definition as AppFilter<
      FilterValues<Collection>[typeof name]
    >;
    const widgetControl = definition.presentation?.control === 'widget';
    const group = definition.presentation?.group ?? 'scope';
    const prominence = definition.presentation?.prominence ?? 'primary';
    const labelPlacement =
      group === 'display'
        ? 'beside'
        : prominence === 'secondary'
          ? 'above'
          : 'inline';
    if (definition.kind === 'search') {
      if (widgetControl) continue;
      const primary = searchControls.length === 0;
      searchControls.push(
        <OptimisticValue
          key={name}
          value={value as string}
          onChange={next =>
            filters.set(name, next as FilterValues<Collection>[typeof name])
          }
        >
          {(value, onChange) => (
            <ViewSearchField
              label={definition.label ?? name}
              primary={primary}
              value={value}
              resetValue={definition.defaultValue}
              onChange={onChange}
            />
          )}
        </OptimisticValue>
      );
      continue;
    }
    if (group === 'scope' && filter.clearValue !== undefined) {
      clearedFilters[name] = filter.clearValue;
      if (!filter.same(value, filter.clearValue)) hasActiveFilters = true;
    }
    const baseline =
      group === 'display'
        ? filter.defaultValue
        : (filter.clearValue ?? filter.defaultValue);
    const active = !filter.same(value, baseline);
    function renderControl(
      labelPlacement: ControlLabelPlacement,
      onClear?: () => void
    ) {
      return (
        <OptimisticValue
          key={name}
          value={value}
          onChange={next => {
            filters.set(name, next);
            if (onClear && filter.same(next, baseline)) onClear();
          }}
        >
          {(value, setControlValue) =>
            renderValueControl(labelPlacement, value, setControlValue)
          }
        </OptimisticValue>
      );
    }
    function renderValueControl(
      labelPlacement: ControlLabelPlacement,
      value: FilterValues<Collection>[typeof name],
      setControlValue: (next: FilterValues<Collection>[typeof name]) => void
    ) {
      let control: ReactNode = null;
      if (definition.kind === 'dateTimeRange') {
        const selection = value as DateTimeRangeSelection;
        function select(next: DateTimeRangeSelection) {
          setControlValue(next as FilterValues<Collection>[typeof name]);
        }
        control = (
          <DateTimeRangePicker
            key={name}
            label={definition.label}
            labelPlacement={labelPlacement}
            value={selection.range}
            maxRangeDays={definition.maxRangeDays}
            presets={definition.presets}
            policy={definition.policy}
            isDefault={!active}
            onReset={() => setControlValue(baseline)}
            {...(definition.comparable && {
              comparison: {
                enabled: selection.comparison === 'previous',
                range: definition.previous(selection),
                onChange: (enabled: boolean) =>
                  select({
                    range: selection.range,
                    ...(enabled ? { comparison: 'previous' } : {}),
                  }),
              },
            })}
            onChange={range =>
              select({
                range,
                ...(selection.comparison && definition.previous({ range })
                  ? { comparison: 'previous' }
                  : {}),
              })
            }
          />
        );
      } else if (definition.kind === 'dimension') {
        const dimension = definition as DimensionSelectionFilter;
        const facet = dimensionState(name, dimension);
        control = (
          <DimensionPicker
            key={name}
            labelPlacement={labelPlacement}
            filter={dimension}
            value={value as DimensionSelection}
            options={facet.options}
            loading={facet.loading}
            error={facet.error}
            onOpen={facet.open}
            onRetry={facet.retry}
            onChange={next =>
              setControlValue(next as FilterValues<Collection>[typeof name])
            }
          />
        );
      } else if (definition.kind === 'numberFilter') {
        control = (
          <NumberFilterPicker
            key={name}
            labelPlacement={labelPlacement}
            filter={definition as NumberFilter}
            value={value as NumberSelection}
            onChange={next =>
              setControlValue(next as FilterValues<Collection>[typeof name])
            }
          />
        );
      } else if (definition.kind === 'booleanFilter') {
        const selected = value as BooleanSelection;
        control = (
          <Select
            key={name}
            labelPlacement={labelPlacement}
            align={group === 'display' ? 'end' : 'start'}
            label={definition.label}
            value={selected.kind === 'all' ? 'all' : String(selected.value)}
            options={[
              { id: 'all', label: 'Any' },
              { id: 'true', label: 'Yes' },
              { id: 'false', label: 'No' },
            ]}
            onChange={next =>
              setControlValue(
                (next === 'all'
                  ? { kind: 'all' }
                  : {
                      kind: 'is',
                      value: next === 'true',
                    }) as FilterValues<Collection>[typeof name]
              )
            }
          />
        );
      } else if (definition.kind === 'multiChoice') {
        control = (
          <ChoicePicker
            key={name}
            labelPlacement={labelPlacement}
            selectionMode="multiple"
            label={definition.label ?? name}
            options={definition.options}
            values={value as readonly string[]}
            maxSelected={definition.maxSelected}
            emptySelectionLabel="None"
            onChange={next =>
              setControlValue(next as FilterValues<Collection>[typeof name])
            }
          />
        );
      } else if (definition.kind === 'choice') {
        control = (
          <Select
            key={name}
            labelPlacement={labelPlacement}
            align={group === 'display' ? 'end' : 'start'}
            label={definition.label ?? name}
            value={value as string}
            options={definition.options}
            onChange={next =>
              setControlValue(next as FilterValues<Collection>[typeof name])
            }
          />
        );
      }
      return control;
    }
    if (group === 'display') {
      if (widgetControl) continue;
      displayOptions[prominence].push(renderControl(labelPlacement));
      if (active) changedDisplayOptionCount++;
    } else {
      allFilters.push(renderControl('above'));
      if (active) {
        activeFilters.push({
          id: name,
          renderToolbarControl:
            !widgetControl && prominence === 'primary'
              ? undefined
              : onClear => renderControl('inline', onClear),
          onRemove: () =>
            filters.set(
              name,
              baseline as FilterValues<Collection>[typeof name]
            ),
          label: definition.label ?? name,
          summary:
            definition.kind === 'dimension'
              ? definition.describe(
                  value as DimensionSelection,
                  dimensionState(name, definition).options
                )
              : (filter.describe?.(value) ?? String(value)),
        });
      }
      if (!widgetControl && prominence === 'primary')
        primaryFilters.push(renderControl('inline'));
      if (active) activeFilterCount++;
    }
  }
  const orderedDisplayOptions = [
    ...displayOptions.primary,
    ...displayOptions.secondary,
  ];
  const hasControls = allFilters.length > 0 || orderedDisplayOptions.length > 0;

  return {
    searchControls: searchControls.length ? searchControls : null,
    filterControls:
      hasControls || hasActiveFilters ? (
        <ViewControlBar
          primaryFilters={primaryFilters}
          activeFilters={activeFilters}
          allFilters={allFilters}
          activeFilterCount={activeFilterCount}
          displayOptions={orderedDisplayOptions}
          changedDisplayOptionCount={changedDisplayOptionCount}
          onClear={
            hasActiveFilters ? () => filters.update(clearedFilters) : undefined
          }
        />
      ) : null,
  };
}

/** Filter values render as a transition; the control shows its committed value
 * at once, and only this boundary renders urgently. */
function OptimisticValue<Value>({
  value,
  onChange,
  children,
}: {
  value: Value;
  onChange: (value: Value) => void;
  children: (value: Value, onChange: (value: Value) => void) => ReactNode;
}) {
  const [shown, show] = useOptimistic(value);
  return children(shown, next =>
    startTransition(() => {
      show(next);
      onChange(next);
    })
  );
}

function ViewSearchField({
  primary,
  ...props
}: SearchFieldProps & { primary: boolean }) {
  const suggestions = use(SearchSuggestionsContext);
  return suggestions && primary ? (
    <SearchTypeahead
      {...props}
      focusShortcut={primary}
      items={balanceSearchSuggestions(suggestions.groups, props.value)}
      busy={suggestions.busy}
    />
  ) : (
    <SearchField {...props} focusShortcut={primary} />
  );
}
