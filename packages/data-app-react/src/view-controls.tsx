import { appDiagnostics } from '@altertable/data-app/client';
import {
  parseFacetOptions,
  type DateTimeRangeSelection,
  type NumberFilter,
  type NumberSelection,
  type BooleanSelection,
  type DimensionSelection,
} from '@altertable/data-app/contract';
import {
  referenceStep,
  resolveFilterInput,
  facetSource,
  dimensionSource,
  type FilterInput,
  type FacetFilter,
  type SourceDimensionFilter,
  type AppFilter,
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
import { FilterScopeContext } from './filter-scope.ts';
import {
  startMarkedLoad,
  usePageRefresh,
  type PageRefresh,
} from './page-refresh.tsx';
import {
  DisplayedSearchContext,
  SearchSuggestionsContext,
  suggestRefinements,
  type SearchRefinement,
} from './search-suggestions.ts';
import {
  useAppFiltersInTransition,
  type FilterValues,
  type FilterCollection,
} from './ui/app-filters.ts';
import { ChoicePicker } from './ui/ChoicePicker.tsx';
import { describeDateTimeRange } from './ui/date-time-range-label.ts';
import { DateTimeRangePicker } from './ui/DateTimeRangePicker.tsx';
import { DimensionPicker } from './ui/DimensionPicker.tsx';
import { NumberFilterPicker } from './ui/NumberFilterPicker.tsx';
import type { ControlLabelPlacement } from './ui/PickerField.tsx';
import { SearchField, type SearchFieldProps } from './ui/SearchField.tsx';
import {
  SearchTypeahead,
  type SearchSuggestion,
} from './ui/SearchTypeahead.tsx';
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
  const { reference: shared } = use(FilterScopeContext);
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
    const own = shared ?? reference;
    if (refresh && refresh.reference > own)
      return resolveFilterInput(definitions, filters.values, refresh.reference);
    // A shared reference is already rounded, or a refresh's exact time.
    return resolveFilterInput(
      definitions,
      filters.values,
      own,
      shared ? 0 : step
    );
  }

  return {
    ...filters,
    resolve,
    resolved: resolve(refresh),
    /** How far page loads round relative ranges down; 0 when they read up to now. */
    referenceStep: step,
    /** Start a new reference time for relative ranges; false when none needs one. */
    refreshTime() {
      if (!hasDateFilter || shared) return false;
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
        result => {
          try {
            return parseFacetOptions(result, filter);
          } catch (error) {
            // The operation itself succeeded, so nothing else reports this.
            appDiagnostics.record('operation', operation, error);
            throw error;
          }
        }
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
  function describeValue(name: string, value: unknown) {
    const filter = definitions[name] as FilterCollection[string];
    if (filter.kind === 'dateTimeRange') {
      const { range, comparison } = value as DateTimeRangeSelection;
      return `${describeDateTimeRange(range)}${comparison ? ' vs previous period' : ''}`;
    }
    return filter.kind === 'dimension'
      ? filter.describe(
          value as DimensionSelection,
          dimensionState(name, filter).options
        )
      : ((filter as AppFilter<unknown>).describe?.(value) ?? String(value));
  }
  const primaryFilters: ReactNode[] = [];
  const displayOptions: { primary: ReactNode[]; secondary: ReactNode[] } = {
    primary: [],
    secondary: [],
  };
  const allFilters: ReactNode[] = [];
  const scopeControls = new Map<string, ReactNode>();
  const activeFilters: ActiveFilterControl[] = [];
  let changedDisplayOptionCount = 0;
  const uncleared = new Set<string>();
  const clearedFilters: Partial<FilterValues<Collection>> = {};
  const searchControls: ReactNode[] = [];
  let searchName: string | undefined;
  let setSearch: ((query: string) => void) | undefined;
  const refinements: SearchRefinement[] = [];
  // Whether any filter can be suggested, whatever its current value, so the field
  // keeps its role while values are selected.
  let refinable = false;
  for (const [key, definition] of Object.entries(definitions)) {
    if ((definition.presentation?.group ?? 'scope') !== 'scope') continue;
    if (['dimension', 'choice', 'multiChoice'].includes(definition.kind))
      refinable = true;
    const value = filters.values[key as keyof Collection & string];
    if (definition.kind === 'dimension') {
      const dimension = definition as DimensionSelectionFilter;
      const selection = value as DimensionSelection;
      // A multiple selection gains the value; otherwise the value replaces it.
      const kept =
        dimension.selectionMode === 'multiple' && selection.kind === 'include'
          ? selection.members
          : [];
      if (kept.length >= dimension.maxSelected) continue;
      refinements.push({
        name: key,
        label: dimension.label,
        options: dimensionState(key, dimension).options.flatMap(option =>
          selection.kind === 'include' &&
          selection.members.some(
            member => member.kind === 'value' && member.value === option.value
          )
            ? []
            : [
                {
                  id: String(option.value),
                  label: option.label,
                  value: {
                    kind: 'include',
                    members: [...kept, { kind: 'value', value: option.value }],
                  } satisfies DimensionSelection,
                },
              ]
        ),
      });
    } else if (definition.kind === 'choice') {
      refinements.push({
        name: key,
        label: definition.label ?? key,
        options: definition.options.flatMap(option =>
          option.id === value || option.id === definition.clearValue
            ? []
            : [{ id: option.id, label: option.label, value: option.id }]
        ),
      });
    } else if (definition.kind === 'multiChoice') {
      const selected = value as readonly string[];
      if (selected.length >= definition.maxSelected) continue;
      refinements.push({
        name: key,
        label: definition.label ?? key,
        options: definition.options.flatMap(option =>
          selected.includes(option.id)
            ? []
            : [
                {
                  id: option.id,
                  label: option.label,
                  value: [...selected, option.id],
                },
              ]
        ),
      });
    }
  }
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
      if (primary) {
        searchName = name;
        setSearch = query =>
          filters.set(
            name,
            // Table text can be longer than the search accepts.
            query.slice(
              0,
              definition.maxLength
            ) as FilterValues<Collection>[typeof name]
          );
      }
      searchControls.push(
        <ViewSearchField
          key={name}
          label={definition.label ?? name}
          placeholder={
            /^search\b/i.test(definition.label ?? '')
              ? definition.label
              : undefined
          }
          primary={primary}
          suggest={
            refinable &&
            (query =>
              suggestRefinements(refinements, query, (filter, next) =>
                // Selecting a value replaces the text that found it.
                filters.update({
                  [filter]: next,
                  [name]: '',
                } as Partial<FilterValues<Collection>>)
              ))
          }
          committed={value as string}
          resetValue={definition.defaultValue}
          inputProps={{ maxLength: definition.maxLength }}
          onCommit={next =>
            filters.set(name, next as FilterValues<Collection>[typeof name])
          }
        />
      );
      continue;
    }
    if (group === 'scope' && filter.clearValue !== undefined) {
      clearedFilters[name] = filter.clearValue;
      if (!filter.same(value, filter.clearValue)) uncleared.add(name);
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
      scopeControls.set(name, renderControl('inline'));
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
          summary: describeValue(name, value),
        });
      }
      if (!widgetControl && prominence === 'primary')
        primaryFilters.push(renderControl('inline'));
    }
  }
  const orderedDisplayOptions = [
    ...displayOptions.primary,
    ...displayOptions.secondary,
  ];
  function clearFilters(names: readonly string[]) {
    const active = names.filter(name => uncleared.has(name));
    if (active.length === 0) return undefined;
    return () =>
      filters.update(
        Object.fromEntries(
          active.map(name => [name, clearedFilters[name]])
        ) as typeof clearedFilters
      );
  }
  return {
    searchName,
    setSearch,
    scopeControls,
    clearFilters,
    describeValue,
    searchControls: searchControls.length ? searchControls : null,
    filterControls:
      allFilters.length > 0 || orderedDisplayOptions.length > 0 ? (
        <ViewControlBar
          primaryFilters={primaryFilters}
          activeFilters={activeFilters}
          allFilters={allFilters}
          displayOptions={orderedDisplayOptions}
          changedDisplayOptionCount={changedDisplayOptionCount}
          onClear={clearFilters(Object.keys(definitions))}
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

/** Says the field also finds filter values: "Search customers" becomes
 * "Search or filter customers". */
function filterPlaceholder(label: string | undefined) {
  const rest = label?.match(/^search\b\s*(.*)$/i)?.[1];
  return ['Search or filter', rest].filter(Boolean).join(' ');
}

/** Typing edits a draft; Enter or a suggestion narrows the page, and emptying the field
 * removes the search, so the page changes only when people commit to a query. */
function ViewSearchField({
  primary,
  suggest,
  committed,
  onCommit,
  resetValue = '',
  ...props
}: Omit<SearchFieldProps, 'value' | 'onChange' | 'onSubmit'> & {
  primary: boolean;
  /** False when no declared filter has values to suggest. */
  suggest: false | ((query: string) => SearchSuggestion[]);
  committed: string;
  onCommit: (value: string) => void;
}) {
  const suggestions = use(SearchSuggestionsContext);
  const displayed = primary ? use(DisplayedSearchContext) : undefined;
  const scope = displayed?.scope;
  const [draft, setDraft] = useState(committed);
  // The text last sent to the page, ahead of the displayed filter while it loads.
  const [applied, setApplied] = useState(committed);
  const [seen, setSeen] = useState(committed);
  if (seen !== committed) {
    setSeen(committed);
    // Only an outside change, such as back navigation or Clear filters, replaces
    // the draft; this field's own commit may land while people keep typing.
    if (committed !== applied) {
      setApplied(committed);
      setDraft(committed);
    }
  }
  function commit(value: string) {
    setDraft(value);
    if (value.trim() === applied) return;
    setApplied(value.trim());
    onCommit(value.trim());
  }
  const field = {
    ...props,
    // The page is still answering the last search sent to it.
    busy: primary && applied !== (displayed?.query ?? ''),
    focusShortcut: primary,
    resetValue,
    value: draft,
    onChange(value: string) {
      // Emptying the field, Escape, or Clear removes the search at once.
      if (!value.trim() || value === resetValue) commit(value);
      else setDraft(value);
    },
    onSubmit: commit,
  };
  const query = draft.trim();
  return (
    <>
      {suggestions && suggest && primary ? (
        <SearchTypeahead
          {...field}
          placeholder={filterPlaceholder(props.placeholder)}
          items={[
            ...suggest(draft).map(item => ({
              ...item,
              icon: 'filters' as const,
              onSelect() {
                // A selected value replaces the text that found it.
                setDraft('');
                setApplied('');
                item.onSelect?.();
              },
            })),
            ...(query && query !== applied
              ? [
                  {
                    id: 'search-text',
                    title: `Search “${query}”`,
                    highlight: false,
                    icon: 'search' as const,
                    onSelect: () => commit(query),
                  },
                ]
              : []),
          ]}
        />
      ) : (
        <SearchField {...field} />
      )}
      {/* Beside the field, so starting or clearing a search does not move the page. */}
      {scope && <output className="altertable-search-scope">{scope}</output>}
    </>
  );
}
