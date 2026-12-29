import type {
  DataClient,
  InputOf,
  OutputOf,
} from '@altertable/data-app/client';
import type { DataOperations } from '@altertable/data-app/contract';
import {
  assertAuthoring,
  combineOperationFilters,
  displayedSnapshot,
  floorReference,
  randomUuid,
  resolveDataView,
  type ChoiceFilter,
  type DisplayedSnapshot,
  type FilterCollection,
  type FilterInput,
  type IsUnion,
  type MetricValues,
} from '@altertable/data-app/internal';
import { hashKey, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  type DatasetColumns,
  type DatasetDefinition,
  type DatasetRows,
  type DatasetSelect,
  Dataset,
  Metric,
} from './bindings.ts';
import {
  registerWidget,
  ViewContent,
  type DataContentState,
  type WidgetContentOptions,
  type WidgetTarget,
} from './content.ts';
import { DetailView, type DetailViewDefinition } from './details.tsx';
import {
  createFilterTarget,
  createBreakdownTarget,
  type FilterTarget,
  type BreakdownTarget,
  type FilterPatch,
} from './exploration.ts';
import {
  startMarkedLoad,
  usePageRefresh,
  type PageRefresh,
} from './page-refresh.tsx';
import type { DateTimeRangeFilter } from './ui/app-filters.ts';
import type { AuthoringDataContext } from './ui/data-context.ts';
import { useFilterControls, useFilterValues } from './view-controls.tsx';
import {
  DeclaredView,
  type ClientFilters,
  type ViewRequest,
} from './view-runtime.tsx';
import {
  describeFilterInput,
  readViewPeriod,
  resolveViewDefinition,
  resolveViewEmptiness,
  type ResolvedViewDefinition,
  type ViewDefinition,
} from './view.ts';

/** The reporting time zone of the operation's date filter. */
function reportingTimeZone(definition: {
  filters: FilterCollection;
  dateFilter?: string;
}) {
  const period = definition.dateFilter
    ? definition.filters[definition.dateFilter]
    : undefined;
  return period?.kind === 'dateTimeRange' ? period.policy.timeZone : undefined;
}

/** The shown input's date reference when page loads rounded it down; a refresh
 * resolves from the exact time instead. */
function roundedReference(
  definition: { filters: FilterCollection; dateFilter?: string },
  input: unknown,
  step: number
) {
  const timeZone = reportingTimeZone(definition);
  if (!step || !timeZone || !definition.dateFilter) return undefined;
  const reference = (
    input as Record<string, { reference?: string } | undefined> | undefined
  )?.[definition.dateFilter]?.reference;
  const time = reference === undefined ? NaN : Date.parse(reference);
  return Number.isFinite(time) &&
    floorReference(new Date(time), step, timeZone).getTime() === time
    ? reference
    : undefined;
}

const clientScopes = new WeakMap<object, string>();

function getClientScope(client: object): string {
  let scope = clientScopes.get(client);
  if (!scope) {
    scope = randomUuid();
    clientScopes.set(client, scope);
  }

  return scope;
}

type NonEmptyColumns<Columns extends object> = keyof Columns extends never
  ? { readonly 'Declare at least one column.': never }
  : Columns;

/** A view's dataset: rows default to the operation's result, and a column named
 * after a row field reads it. Evidence references are checked against the view's context. */
type BoundDatasetDefinition<
  Data,
  Input,
  Row,
  Columns extends Record<string, object>,
  Context extends AuthoringDataContext,
  FilterName extends string = never,
> = DatasetDefinition<Data, Input, Row, Parameters<Context['evidence']>[0]> &
  DatasetSelect<Data, Input, Row> & {
    columns: Columns &
      NonEmptyColumns<Columns> &
      DatasetColumns<NoInfer<Row>, NoInfer<Columns>> &
      Record<
        string,
        {
          glossaryId?: keyof Context['glossary'] & string;
          filter?: FilterName;
        }
      >;
  };

/** The filters one row's value can narrow, leaving out searches, number and boolean
 * filters, and display choices. */
type DrillFilterName<Filters extends FilterCollection> = {
  [Name in keyof Filters & string]: Filters[Name] extends {
    presentation: { group: 'display' };
  }
    ? never
    : Filters[Name]['kind'] extends DrillFilterKind
      ? Name
      : never;
}[keyof Filters & string];
type DrillFilterKind = 'dimension' | 'choice' | 'multiChoice' | 'dateTimeRange';
const drillFilterKinds: ReadonlySet<string> = new Set<DrillFilterKind>([
  'dimension',
  'choice',
  'multiChoice',
  'dateTimeRange',
]);

/** Types catch this first; plain JavaScript reaches it unchecked. */
function checkFilterColumns(
  name: string,
  columns: Readonly<Record<string, { filter?: string }>>,
  filters: FilterCollection
) {
  for (const [id, { filter: filterName }] of Object.entries(columns)) {
    if (filterName === undefined) continue;
    const filter = filters[filterName];
    assertAuthoring(
      filter &&
        drillFilterKinds.has(filter.kind) &&
        filter.presentation?.group !== 'display',
      `Column ${id} of dataset ${name} cannot narrow “${filterName}”. Name a dimension, choice, or date filter that its operation reads.`
    );
  }
}

/** The filters an operation declares; `{}` when it reads none. */
type FiltersOf<Operation> = Operation extends {
  filters: infer Filters extends FilterCollection;
}
  ? Filters
  : {};

/** The fields a destination's interactions supply; its filters carry over. */
type DetailOwnInput<Operation> = Omit<
  InputOf<Operation>,
  keyof FiltersOf<Operation>
>;

/** Operations a view can run: those whose input is their declared filters, or empty.
 * Operations that parse their own input are destinations for `defineDetailView`. */
type ViewOperationName<Operations extends DataOperations> = {
  [Name in keyof Operations & string]: Operations[Name] extends {
    filters: infer Filters extends FilterCollection;
  }
    ? [FilterInput<Filters>] extends [InputOf<Operations[Name]>]
      ? Name
      : never
    : [InputOf<Operations[Name]>] extends [Record<string, never>]
      ? Name
      : never;
}[keyof Operations & string];

/** Metric comparisons need a reporting period with a comparison. */
type HasPeriod<Filters extends FilterCollection> = {
  [Name in keyof Filters]: Filters[Name] extends DateTimeRangeFilter<true>
    ? true
    : never;
}[keyof Filters] extends never
  ? false
  : true;

/** Metric values where no comparison is available. */
type MetricValuesWithoutPrevious = {
  current: number;
  previous?: {
    readonly 'Omit `previous`, or use a view whose operation has a date filter with comparison.': never;
  };
};

type DisplayChoiceName<Filters extends FilterCollection> = {
  [Name in keyof Filters]: Filters[Name] extends ChoiceFilter<infer _Value>
    ? Extract<Filters[Name]['presentation'], { group: 'display' }> extends never
      ? never
      : Name
    : never;
}[keyof Filters] &
  string;

type BoundView<
  Filters extends FilterCollection,
  Data,
  Context extends AuthoringDataContext,
> = DeclaredView<Data, FilterInput<Filters>> & {
  filter(): FilterTarget<FilterPatch<Filters>>;
  breakdown<Key extends DisplayChoiceName<Filters>>(
    key: Key
  ): Filters[Key] extends ChoiceFilter<infer Value>
    ? BreakdownTarget<Value>
    : never;
  dataset<
    Row = DatasetRows<Data>,
    const Columns extends Record<string, object> = Record<string, object>,
  >(
    definition: BoundDatasetDefinition<
      Data,
      FilterInput<Filters>,
      Row,
      Columns,
      Context,
      DrillFilterName<Filters>
    >
  ): Dataset<Data, FilterInput<Filters>, Row>;
  metric(
    definition: Parameters<Context['metric']>[0],
    select: (
      data: Data,
      input: FilterInput<Filters>
    ) => HasPeriod<Filters> extends true
      ? MetricValues
      : MetricValuesWithoutPrevious
  ): Metric<Data, FilterInput<Filters>>;
  scope(snapshot: DisplayedSnapshot<Data, FilterInput<Filters>>): string;
  /** Options are optional. For a read-only `?_widget=<id>` link, declare content at module scope with a stable `id`. Use `waitForReady` for custom asynchronous drawing. */
  content(
    render: (state: DataContentState<Data, FilterInput<Filters>>) => ReactNode,
    options?: WidgetContentOptions
  ): ViewContent<Data, FilterInput<Filters>>;
};

type BoundDetailView<
  Data,
  Input,
  Context extends AuthoringDataContext,
  Own = Input,
> = DetailView<Data, Input, Own> & {
  dataset<
    Row = DatasetRows<Data>,
    const Columns extends Record<string, object> = Record<string, object>,
  >(
    definition: BoundDatasetDefinition<Data, Input, Row, Columns, Context>
  ): Dataset<Data, Input, Row>;
  metric(
    definition: Parameters<Context['metric']>[0],
    select: (data: Data, input: Input) => MetricValuesWithoutPrevious
  ): Metric<Data, Input>;
};

/** Bind declared operations to URL filters, displayed readings, and request feedback.
 * The client's operations declare their filters; `<DataApp>` renders their controls. */
export function createDataHooks<Operations extends DataOperations>(
  client: DataClient<Operations>
) {
  const clientScope = getClientScope(client);
  const operationFilters = client.filters;
  const appFilters = combineOperationFilters(operationFilters);
  const widgets = new Map<string, WidgetTarget>();
  const clientFilters: ClientFilters = {
    filters: appFilters,
    widgets,
    useControls() {
      return useFilterControls(
        appFilters,
        operationFilters,
        clientScope,
        loadFacet
      );
    },
  };

  function getQueryOptions<Name extends keyof Operations & string>(
    name: Name,
    input: InputOf<Operations[Name]>,
    refresh: PageRefresh | undefined
  ) {
    const queryKey = ['data-operation', clientScope, name, input] as const;
    return {
      queryKey,
      queryFn({ signal }: { signal: AbortSignal }) {
        function run(forceRefresh: boolean) {
          return client.query(name as never, input, { signal, forceRefresh });
        }
        return refresh ? refresh.load(hashKey(queryKey), run) : run(false);
      },
    };
  }

  type DataQueryRequest<Name extends keyof Operations & string> = {
    name: Name;
    input: InputOf<Operations[Name]>;
    /** Identifies a destination a reader opened, so each one applies the refresh. */
    openedInput?: string;
  } & ViewRequest;

  function useDataQuery<Name extends keyof Operations & string>({
    name,
    input,
    enabled,
    background = false,
    openedInput,
  }: DataQueryRequest<Name>) {
    const queryClient = useQueryClient();
    const { current: refresh } = usePageRefresh();
    const queryOptions = getQueryOptions(name, input, refresh);
    const { queryKey } = queryOptions;
    const queryHash = hashKey(queryKey);
    const [opened, setOpened] = useState({ input: openedInput, refresh });
    if (opened.input !== openedInput)
      setOpened({ input: openedInput, refresh });
    const lastMarked = useRef<{
      refresh: PageRefresh;
      openedInput?: string;
      queryHash: string;
    }>(null);
    const applyRefresh = useEffectEvent(() => {
      if (!refresh) return;
      const last = lastMarked.current;
      const refreshed =
        last?.refresh === refresh &&
        last.openedInput === openedInput &&
        !refresh.isUnfinished(last.queryHash);
      // Once its marked load succeeds, a result's filter changes are ordinary loads.
      if (refreshed) return;
      lastMarked.current = { refresh, openedInput, queryHash };
      const foreground = !background && opened.refresh !== refresh;
      if (refresh.mark(queryHash, { foreground }))
        startMarkedLoad(queryClient, queryOptions);
    });
    // Mark before the query's own effects can start an unforced load.
    useLayoutEffect(() => {
      if (enabled) applyRefresh();
    }, [enabled, refresh, queryHash]);
    const query = useQuery({ ...queryOptions, enabled });

    return {
      query,
      /** Abort the current request and restore its prior query state. */
      cancel(this: void) {
        return queryClient.cancelQueries({ queryKey, exact: true });
      },
      /** Whether a retry must repeat a refresh of this input. */
      isRefreshUnfinished(this: void) {
        return refresh?.isUnfinished(queryHash) ?? false;
      },
    };
  }

  /** Join a typed request with its displayed-data state.
   * `isEmpty` is app-owned so a measured zero remains valid. Previous-input data
   * stays labeled through refreshes and errors. Input equality uses React Query's
   * stable key hash. */
  function useDataView<Name extends keyof Operations & string>({
    name,
    input,
    isEmpty,
    describeInput,
    ...request
  }: DataQueryRequest<Name> & {
    isEmpty: (data: OutputOf<Operations[Name]>) => boolean;
    describeInput: (input: InputOf<Operations[Name]>) => string;
  }) {
    const { query, cancel, isRefreshUnfinished } = useDataQuery({
      name,
      input,
      ...request,
    });
    const [last, setLast] = useState<{
      clientScope: string;
      name: Name;
      response: NonNullable<typeof query.data>;
    }>();
    if (
      query.data !== undefined &&
      (last?.clientScope !== clientScope ||
        last.name !== name ||
        last.response !== query.data)
    ) {
      setLast({ clientScope, name, response: query.data });
    }
    function sameInput(
      left: InputOf<Operations[Name]>,
      right: InputOf<Operations[Name]>
    ) {
      return hashKey([left]) === hashKey([right]);
    }
    const response =
      query.data ??
      (last?.clientScope === clientScope && last.name === name
        ? last.response
        : undefined);
    const snapshot = response && { data: response.data, input: response.input };
    const view = resolveDataView({
      requestedInput: input,
      shown: snapshot,
      pending: query.isFetching,
      error: query.error instanceof Error ? query.error : undefined,
      sameInput,
      describe: describeInput,
      isEmpty,
    });

    return {
      view,
      snapshot: displayedSnapshot(view),
      response,
      queries: response?.queries,
      refreshing: query.isFetching,
      refetch: query.refetch,
      cancel,
      isRefreshUnfinished,
    };
  }

  /** One view per operation: its filters, scope, and reporting period come from the
   * operation. Supply `describeInput` only to replace the derived scope. */
  function defineView<
    Name extends ViewOperationName<Operations>,
    const Context extends AuthoringDataContext = AuthoringDataContext,
  >(
    definition: ViewDefinition<
      Name,
      FilterInput<FiltersOf<Operations[Name]>>,
      OutputOf<Operations[Name]>
    > & {
      operation: Name & (true extends IsUnion<NoInfer<Name>> ? never : unknown);
      dataContext: Context;
    }
  ): BoundView<
    FiltersOf<Operations[Name]>,
    OutputOf<Operations[Name]>,
    Context
  > {
    type Filters = FiltersOf<Operations[Name]>;
    type Data = OutputOf<Operations[Name]>;
    type Input = FilterInput<Filters>;
    const filters = (operationFilters[definition.operation] ?? {}) as Filters;
    const resolved = {
      ...resolveViewDefinition<Name, Filters, Data>(definition, filters),
      clientFilters,
    };
    const view = Object.assign(
      new DeclaredView<Data, Input>(
        resolved,
        // The operation's input is exactly its filters, so the result is typed by them.
        request => useView(resolved, request) as never
      ),
      {
        filter() {
          return createFilterTarget<Filters>({ owner: view, filters });
        },
        breakdown(key: string) {
          return createBreakdownTarget({ owner: view, filters, key });
        },
        dataset<
          Row = DatasetRows<Data>,
          const Columns extends Record<string, object> = Record<string, object>,
        >(
          dataset: BoundDatasetDefinition<
            Data,
            Input,
            Row,
            Columns,
            Context,
            DrillFilterName<Filters>
          >
        ) {
          checkFilterColumns(dataset.name, dataset.columns, filters);
          return new Dataset(
            {
              ...dataset,
              evidence: definition.dataContext.evidence(dataset.evidence),
            },
            view,
            reportingTimeZone(resolved),
            definition.dataContext.glossary
          );
        },
        metric(
          metric: Parameters<Context['metric']>[0],
          select: (data: Data, input: Input) => MetricValues
        ) {
          return new Metric(
            definition.dataContext.metric(metric),
            select,
            resolved.dateFilter
              ? (input: Input) => readViewPeriod(resolved, input)
              : undefined,
            view
          );
        },
        scope(snapshot: DisplayedSnapshot<Data, Input>) {
          return resolved.describeInput(snapshot.input);
        },
        content(
          render: (state: DataContentState<Data, Input>) => ReactNode,
          options?: WidgetContentOptions
        ): ViewContent<Data, Input> {
          const content = new ViewContent(view, render, resolved.describeInput);
          if (options) registerWidget(widgets, { ...options, content });
          return content;
        },
      }
    );
    return view as unknown as BoundView<Filters, Data, Context>;
  }

  /** Define a typed destination whose untrusted navigation input is validated before querying. */
  function defineDetailView<
    Name extends keyof Operations & string,
    const Context extends AuthoringDataContext = AuthoringDataContext,
  >(
    definition: DetailViewDefinition<
      OutputOf<Operations[Name]>,
      InputOf<Operations[Name]>
    > & {
      operation: Name;
      dataContext: Context;
    }
  ): BoundDetailView<
    OutputOf<Operations[Name]>,
    InputOf<Operations[Name]>,
    Context,
    DetailOwnInput<Operations[Name]>
  > {
    type Data = OutputOf<Operations[Name]>;
    type Input = InputOf<Operations[Name]>;
    const resolved = {
      ...definition,
      ...resolveViewEmptiness(definition),
      describeInput:
        definition.describeInput ??
        (describeFilterInput(operationFilters[definition.operation] ?? {}) as (
          input: Input
        ) => string),
    };
    const target = new DetailView<
      Data,
      Input,
      DetailOwnInput<Operations[Name]>
    >(
      resolved,
      input => {
        const request = useDataView({
          name: definition.operation,
          input,
          isEmpty: resolved.isEmpty,
          describeInput: resolved.describeInput,
          enabled: true,
          openedInput: hashKey([input]),
        });
        return {
          view: request.view,
          dataContext: definition.dataContext,
          snapshot: request.snapshot,
          refetch: request.refetch,
          cancel: request.cancel,
          refreshing: request.refreshing,
          queries: request.queries,
          emptyFallback: resolved.emptyFallback,
        };
      },
      operationFilters[definition.operation]
    );
    return Object.assign(target, {
      dataset<
        Row = DatasetRows<Data>,
        const Columns extends Record<string, object> = Record<string, object>,
      >(dataset: BoundDatasetDefinition<Data, Input, Row, Columns, Context>) {
        return new Dataset(
          {
            ...dataset,
            evidence: definition.dataContext.evidence(dataset.evidence),
          },
          target,
          undefined,
          definition.dataContext.glossary
        );
      },
      metric(
        metric: Parameters<Context['metric']>[0],
        select: (data: Data, input: Input) => MetricValuesWithoutPrevious
      ) {
        return new Metric(
          definition.dataContext.metric(metric),
          // The message type only rejects `previous`; values are checked when read.
          select as (data: Data, input: Input) => MetricValues,
          undefined,
          target
        );
      },
    });
  }

  function useView<
    Name extends keyof Operations & string,
    Filters extends FilterCollection,
    Data,
  >(
    definition: ResolvedViewDefinition<Name, Filters, Data>,
    request: ViewRequest
  ) {
    const { current } = usePageRefresh();
    const [applied, setApplied] = useState(current);
    if (request.enabled && applied !== current) setApplied(current);
    const filters = useFilterValues(
      definition.filters,
      request.enabled ? current : applied
    );
    const dataView = useDataView({
      name: definition.operation,
      input: filters.resolved as InputOf<Operations[Name]>,
      isEmpty: definition.isEmpty as (
        data: OutputOf<Operations[Name]>
      ) => boolean,
      describeInput: definition.describeInput as (
        input: InputOf<Operations[Name]>
      ) => string,
      ...request,
    });

    return {
      view: dataView.view,
      dataContext: definition.dataContext,
      snapshot: dataView.snapshot,
      refetch() {
        // A new time would change the input that the refresh still has to load.
        if (dataView.isRefreshUnfinished() || !filters.refreshTime())
          void dataView.refetch();
      },
      cancel: dataView.cancel,
      refreshing: dataView.refreshing,
      queries: dataView.queries,
      queriedAt: dataView.snapshot && dataView.response?.queriedAt,
      roundedReference:
        dataView.snapshot &&
        roundedReference(
          definition,
          dataView.response?.input,
          filters.referenceStep
        ),
      emptyFallback: definition.emptyFallback,
      timeZone: reportingTimeZone(definition),
    };
  }

  function loadFacet(
    operation: string,
    input: unknown,
    options: { signal: AbortSignal; forceRefresh: boolean }
  ) {
    return client
      .query(operation as never, input as never, options)
      .then(response => response.data);
  }

  return { defineView, defineDetailView };
}
