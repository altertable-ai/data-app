import {
  Skeleton,
  type ChartRange,
  type MenuAction,
} from '@altertable/data-app-visualization';
import {
  ExplorationActionControl,
  ChartRangeContext,
  type ItemActions,
} from '@altertable/data-app-visualization/internal';
import { formatMetric } from '@altertable/data-app/format';
import type { DataReading, MetricValues } from '@altertable/data-app/internal';
import {
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';

import { resolveActions, type ExplorationActions } from './actions.ts';
import {
  Dataset,
  MetricRecords,
  RegisteredBinding,
  type Metric,
  type ViewSource,
} from './bindings.ts';
import {
  DetailNavigationContext,
  useDetailNavigation,
  type AnyDetailType,
  type DetailNavigation,
} from './details.tsx';
import type { DriverPart } from './drivers.ts';
import {
  applyPeriod,
  breakdownState,
  memberLabel,
  rowDrills,
  type BreakdownTarget,
} from './exploration.ts';
import { FilterScopeContext, type FilterScope } from './filter-scope.ts';
import { DisplayedSearchContext } from './search-suggestions.ts';
import {
  DataValue as DisplayValue,
  type DataValueProps as DisplayValueProps,
} from './ui/DataValue.tsx';
import { withWidgetBoundary } from './ui/DataWidget.tsx';
import { InspectionOwner } from './ui/InspectionProvider.tsx';
import type { MetricDefinition } from './ui/metric.ts';
import {
  MetricWidget as DisplayMetric,
  type MetricWidgetProps as DisplayMetricProps,
} from './ui/MetricWidget.tsx';
import { Select } from './ui/Select.tsx';
import { useTableUrlState } from './ui/table-url-state.ts';
import {
  TableWidget as DisplayTable,
  type TableWidgetProps as DisplayTableProps,
  type TableDisplayMode,
} from './ui/TableWidget.tsx';
import {
  TextWidget as DisplayText,
  type TextWidgetProps as DisplayTextProps,
} from './ui/TextWidget.tsx';
import {
  VisualizationWidget as DisplayVisual,
  type VisualizationWidgetProps as DisplayVisualProps,
  type VisualizationWidgetView as DisplayVisualizationView,
} from './ui/VisualizationWidget.tsx';
import { WidgetFrameContext } from './ui/widget-frame.ts';
import { DeclaredView } from './view-runtime.tsx';
import {
  useDisplayed,
  WidgetExplorationContext,
  type WidgetExploration,
  type WidgetSplit,
} from './widget-exploration.ts';

export type MetricWidgetProps<Data = unknown, Input = unknown> = Omit<
  Extract<DisplayMetricProps, { metric: MetricDefinition }>,
  'metric' | 'reading' | 'records'
> & {
  metric: Metric<Data, Input>;
  source: ViewSource<NoInfer<Data>, NoInfer<Input>>;
  records?: MetricRecords<Data, Input, AnyDetailType, AnyDetailType>;
  actions?: ExplorationActions<void, NoInfer<Input>>;
};
function MetricWidgetContent<Data, Input>(
  props: MetricWidgetProps<Data, Input>
) {
  const {
    metric,
    source: supplied,
    records,
    actions,
    action,
    ...presentation
  } = props;
  const source = useDisplayed().source(supplied);
  const scope = use(FilterScopeContext);
  const navigation = useDetailNavigation();
  const itemActions = resolveActions(
    actions,
    metric,
    RegisteredBinding.owner(metric),
    source,
    navigation,
    scope
  );
  const [widgetElement, setWidgetElement] =
    useState<ComponentRef<'div'> | null>(null);
  const availableActions = itemActions(undefined);
  function readRecords(displayed: ViewSource<Data, Input>) {
    return (
      records &&
      MetricRecords.render(records, metric, displayed, {
        open(target, input) {
          navigation.open(
            target,
            input,
            widgetElement?.querySelector('header button')
          );
        },
      })
    );
  }
  const exploration = useExploration(RegisteredBinding.owner(metric), source, {
    shows: {
      kind: 'figure',
      metric: metric.definition,
      values: metric.read as never,
    },
    widget: () => <MetricWidget {...props} />,
    records: records && readRecords,
  });
  return (
    <WidgetExplorationContext value={exploration}>
      <DisplayMetric
        {...presentation}
        ref={setWidgetElement}
        metric={metric.definition}
        reading={metric.read(source)}
        action={
          action || availableActions.length ? (
            <>
              {action}
              <ExplorationActionControl
                actions={availableActions}
                ariaLabel={metric.definition.label}
              />
            </>
          ) : undefined
        }
        records={readRecords(source)}
      />
    </WidgetExplorationContext>
  );
}

type BoundTableProps<Row> = Extract<
  DisplayTableProps<Row>,
  { reading: DataReading<readonly Row[]> }
>;
type TablePresentation<Row> = Pick<
  BoundTableProps<Row>,
  'title' | 'columns' | 'rowKey' | 'reading' | 'evidence' | 'emptyFallback'
>;
export type TableWidgetProps<Row, Data = unknown, Input = unknown> = Omit<
  BoundTableProps<Row>,
  | keyof TablePresentation<Row>
  | 'limit'
  | 'pagination'
  | 'itemActions'
  | 'pageSearch'
> &
  TableDisplayMode & {
    dataset: Dataset<Data, Input, Row>;
    source: ViewSource<NoInfer<Data>, NoInfer<Input>>;
    title?: ReactNode;
    actions?: ExplorationActions<NoInfer<Row>, NoInfer<Input>>;
  };
function TableWidgetContent<Row, Data, Input>(
  props: TableWidgetProps<Row, Data, Input>
) {
  const { dataset, source: supplied, title, actions, ...presentation } = props;
  const source = useDisplayed().source(supplied);
  const { searchColumns, ...data } = Dataset.table(dataset, source);
  const navigation = useDetailNavigation();
  // Stable actions keep the table's rows from redrawing on every render.
  const widgetId = useId();
  const rowActions = useRowActions(widgetId);
  const itemActions = useMemo(
    () => rowActions(actions, dataset, source, navigation),
    [rowActions, actions, dataset, source, navigation]
  );
  // The searched view's tables mark, announce, and recover from its query.
  const search = use(DisplayedSearchContext);
  const pageSearch = useMemo(
    () =>
      search && search.owner === RegisteredBinding.owner(dataset)
        ? {
            query: search.query,
            columns: searchColumns,
            onChange: search.setSearch,
          }
        : undefined,
    [search, dataset, searchColumns]
  );
  // Sort, filters, and shown columns stay in the URL unless the author owns them.
  const url = useTableUrlState(dataset.name, data.columns, presentation);
  const { defaultColumnVisibility } = presentation;
  const columnVisibility = useMemo(
    () => ({ ...defaultColumnVisibility, ...url.columnVisibility }),
    [defaultColumnVisibility, url.columnVisibility]
  );
  const exploration = useExploration(
    RegisteredBinding.owner(dataset),
    source,
    {
      shows: rowsShown(dataset),
      widget: () => <TableWidget {...props} />,
    },
    widgetId
  );
  return (
    <WidgetExplorationContext value={exploration}>
      <DisplayTable
        {...presentation}
        {...data}
        title={title ?? data.title}
        pageSearch={pageSearch}
        itemActions={itemActions}
        sort={presentation.sort === undefined ? url.sort : presentation.sort}
        onSortChange={sort => {
          if (presentation.sort === undefined) url.setSort(sort);
          presentation.onSortChange?.(sort);
        }}
        filters={presentation.filters ?? url.filters}
        onFiltersChange={filters => {
          if (presentation.filters === undefined) url.setFilters(filters);
          presentation.onFiltersChange?.(filters);
        }}
        columnVisibility={presentation.columnVisibility ?? columnVisibility}
        onColumnVisibilityChange={visibility => {
          if (presentation.columnVisibility === undefined)
            url.setColumnVisibility(visibility);
          presentation.onColumnVisibilityChange?.(visibility);
        }}
      />
    </WidgetExplorationContext>
  );
}

/** What a widget gives its Explore panel. The panel is drawn outside the page's content,
 * so the widget brings the page's detail navigation along. */
function useExploration(
  owner: object | undefined,
  source: ViewSource<unknown, unknown>,
  { shows, widget, records }: Omit<WidgetExploration, 'id' | 'view' | 'input'>,
  widgetId?: string
): WidgetExploration | null {
  const ownId = useId();
  const navigation = use(DetailNavigationContext);
  // Only a view's page filters can change in a panel; a detail destination has none.
  if (!(owner instanceof DeclaredView)) return null;
  return {
    id: widgetId ?? ownId,
    view: owner,
    shows,
    input: source.loading ? undefined : source.input,
    widget: initialView => (
      <DetailNavigationContext value={navigation}>
        {widget(initialView)}
      </DetailNavigationContext>
    ),
    records,
  };
}

function filterNames<Data, Input, Row>(dataset: Dataset<Data, Input, Row>) {
  return Dataset.filterColumns(dataset).map(({ filter }) => filter);
}

/** What a dataset's rows are in a panel: a breakdown, and the parts of a number. */
function rowsShown<Data, Input, Row>(
  dataset: Dataset<Data, Input, Row>
): WidgetExploration['shows'] {
  function split(term: string): WidgetSplit | undefined {
    const owner = RegisteredBinding.owner(dataset);
    const found = Dataset.split(dataset, term);
    if (!found || !(owner instanceof DeclaredView)) return undefined;
    const { column, name, rowKey } = found;
    const { filters } = DeclaredView.definition(owner);
    const filter = name.filter === undefined ? undefined : filters[name.filter];
    // Days hold different dates in each period, so they do not split a change.
    if (filter?.kind === 'dateTimeRange') return undefined;
    return {
      label: name.label,
      parts(displayed, scope) {
        const source = displayed as ViewSource<Data, Input>;
        const reading = dataset.read(source);
        if (source.loading || reading.loading) return [];
        return reading.value.map((row): DriverPart => {
          const member = name.value(row);
          return {
            id: String(rowKey(row)),
            label: filter ? memberLabel(filter, member) : String(member),
            current: Number(column.value(row) ?? 0),
            previous: column.previous(row) ?? 0,
            drill: rowDrills(
              row,
              Dataset.filterColumns(dataset),
              filters,
              source.input,
              scope
            ).at(0),
          };
        });
      },
    };
  }
  return { kind: 'rows', filters: filterNames(dataset), split };
}

/** A dataset row's actions: those its author declared, and in an Explore panel, the
 * drills its columns allow. Undefined when no row can have any. */
function useRowActions(widgetId: string) {
  const scope = use(FilterScopeContext);
  const panels = use(InspectionOwner);
  const exploring = use(WidgetFrameContext) === 'body';
  return useCallback(
    <Row, Data, Input>(
      actions: ExplorationActions<Row, Input> | undefined,
      dataset: Dataset<Data, Input, Row>,
      source: ViewSource<Data, Input>,
      navigation: DetailNavigation
    ): ((row: Row) => readonly MenuAction[]) | undefined => {
      const owner = RegisteredBinding.owner(dataset);
      const columns = Dataset.filterColumns(dataset);
      const drills =
        (exploring || panels) &&
        columns.length > 0 &&
        owner instanceof DeclaredView
          ? DeclaredView.definition(owner).filters
          : undefined;
      if (!actions && !drills) return undefined;
      const declared = resolveActions(
        actions,
        dataset,
        owner,
        source,
        navigation,
        scope
      );
      return row => {
        if (!drills || source.loading) return declared(row);
        // On the page, a row opens the widget's panel already narrowed to it.
        const own = exploring
          ? rowDrills(row, columns, drills, source.input, scope)
          : rowDrills(row, columns, drills, source.input, {
              ...scope,
              narrow: changes => panels?.explore(widgetId, changes),
            }).map(drill => ({
              ...drill,
              label: drill.label.replace('Drill into', 'Explore'),
            }));
        // A row's own actions keep its press on the page.
        if (!exploring && declared(row).length > 0)
          return [
            ...declared(row).map((action, _, all) =>
              all.length === 1 ? { ...action, primary: true } : action
            ),
            ...own,
          ];
        // Pressing a row drills when that can mean only one thing.
        if (own.length !== 1) return [...own, ...declared(row)];
        return [
          ...own.map(drill => ({ ...drill, primary: true })),
          ...declared(row).map(action => ({ ...action, primary: false })),
        ];
      };
    },
    [scope, exploring, panels, widgetId]
  );
}

type BoundVisual<Row> = Extract<
  DisplayVisualProps<readonly Row[]>,
  { reading: DataReading<readonly Row[]> }
>;
export type VisualizationWidgetView<Row> = Omit<
  DisplayVisualizationView<readonly Row[]>,
  'render'
> & {
  render: (rows: readonly Row[], actions: ItemActions<Row>) => ReactNode;
};
type VisualContent<Row> =
  | {
      children: (rows: readonly Row[], actions: ItemActions<Row>) => ReactNode;
      views?: never;
      viewLabel?: never;
      initialView?: never;
    }
  | {
      children?: never;
      views: readonly VisualizationWidgetView<Row>[];
      viewLabel: string;
      initialView?: string;
    };
export type VisualizationWidgetProps<
  Row,
  Data = unknown,
  Input = unknown,
> = Omit<
  BoundVisual<Row>,
  | 'reading'
  | 'isEmpty'
  | 'emptyFallback'
  | 'evidence'
  | 'title'
  | 'children'
  | 'views'
  | 'viewLabel'
  | 'initialView'
> &
  VisualContent<Row> & {
    dataset: Dataset<Data, Input, Row>;
    source: ViewSource<NoInfer<Data>, NoInfer<Input>>;
    title?: ReactNode;
    actions?: ExplorationActions<NoInfer<Row>, NoInfer<Input>>;
    breakdown?: BreakdownTarget<string>;
  };
function VisualizationWidgetContent<Row, Data, Input>(
  props: VisualizationWidgetProps<Row, Data, Input>
) {
  const {
    dataset,
    source: supplied,
    title,
    actions,
    breakdown,
    // The content props are read from `props`, whose union narrows them together.
    children: _children,
    views: _views,
    viewLabel: _viewLabel,
    initialView: _initialView,
    ...presentation
  } = props;
  const source = useDisplayed().source(supplied);
  const scope = use(FilterScopeContext);
  const exploring = use(WidgetFrameContext) === 'body';
  const data = Dataset.table(dataset, source);
  const navigation = useDetailNavigation();
  const widgetId = useId();
  const itemActions = useRowActions(widgetId)(
    actions,
    dataset,
    source,
    navigation
  );
  const owner = RegisteredBinding.owner(dataset);
  const state = breakdown && breakdownState(breakdown, owner, scope);
  const controlRef = useRef<ComponentRef<'div'>>(null);
  const recoverFocus = useRef(false);
  useEffect(() => {
    if (recoverFocus.current) {
      recoverFocus.current = false;
      controlRef.current?.querySelector('button')?.focus();
    }
  }, [state?.value]);
  function resolvedActions(row: Row) {
    return (itemActions?.(row) ?? []).map((action): MenuAction => ({
      ...action,
      onSelect(origin) {
        action.onSelect?.(origin);
        // Only a new breakdown replaces the item that opened the menu.
        recoverFocus.current =
          !!breakdown &&
          breakdownState(breakdown, owner, scope).value !== state?.value;
      },
    }));
  }
  const breakdownControl = state && (
    <div ref={controlRef}>
      <Select
        label={state.label}
        labelPlacement="inline"
        icon="breakdown"
        size="compact"
        align="end"
        options={state.options}
        value={state.value}
        onChange={id => state.set(id)}
      />
    </div>
  );
  const action = breakdownControl ? (
    <div className="altertable-data-widget-actions">
      {presentation.action}
      {breakdownControl}
    </div>
  ) : (
    presentation.action
  );
  const common = {
    ...presentation,
    action,
    title: title ?? data.title,
    reading: data.reading,
    evidence: data.evidence,
    emptyFallback: data.emptyFallback,
    isEmpty: (rows: readonly Row[]) => rows.length === 0,
  };
  const exploration = useExploration(
    owner,
    source,
    {
      shows: rowsShown(dataset),
      widget: initialView => (
        <VisualizationWidget
          {...(props.views ? { ...props, initialView } : props)}
        />
      ),
    },
    widgetId
  );
  return (
    <WidgetExplorationContext value={exploration}>
      <ChartRangeContext value={periodApplier(owner, scope)}>
        {exploring && breakdownControl && (
          <div className="altertable-explore-breakdown">{breakdownControl}</div>
        )}
        {props.children ? (
          <DisplayVisual<readonly Row[]> {...common}>
            {rows => props.children(rows, resolvedActions)}
          </DisplayVisual>
        ) : (
          <DisplayVisual<readonly Row[]>
            {...common}
            views={props.views.map(view => ({
              ...view,
              render: rows => view.render(rows, resolvedActions),
            }))}
            viewLabel={props.viewLabel}
            initialView={props.initialView}
          />
        )}
      </ChartRangeContext>
    </WidgetExplorationContext>
  );
}

/** Dragging across a time chart narrows the date filter of the view that owns
 * the dataset, so the widget and every other reading of the view follow. */
function periodApplier(owner: object | undefined, scope: FilterScope) {
  if (!(owner instanceof DeclaredView)) return null;
  const { filters, dateFilter } = DeclaredView.definition(owner);
  if (!dateFilter) return null;
  return (range: ChartRange) => applyPeriod(scope, filters, dateFilter, range);
}

type NarrativeBinding<Data, Input, Row> =
  | {
      metric: Metric<Data, Input>;
      dataset?: never;
      source: ViewSource<NoInfer<Data>, NoInfer<Input>>;
      children?: (values: MetricValues) => ReactNode;
    }
  | {
      metric?: never;
      dataset: Dataset<Data, Input, Row>;
      source: ViewSource<NoInfer<Data>, NoInfer<Input>>;
      children: (rows: readonly Row[]) => ReactNode;
    };
export type TextWidgetProps<
  Data = unknown,
  Input = unknown,
  Row = never,
> = Omit<
  Extract<DisplayTextProps<unknown>, { reading: DataReading<unknown> }>,
  'reading' | 'evidence' | 'children' | 'title' | 'emptyFallback'
> &
  NarrativeBinding<Data, Input, Row> & { title?: ReactNode };
function TextWidgetContent<Data, Input, Row>(
  props: TextWidgetProps<Data, Input, Row>
) {
  const displayed = useDisplayed();
  const exploration = useExploration(
    RegisteredBinding.owner(props.metric ?? props.dataset),
    props.source,
    { shows: { kind: 'text' }, widget: () => <TextWidget {...props} /> }
  );
  if (props.metric) {
    const { metric, source, title, children, ...presentation } = props;
    return (
      <WidgetExplorationContext value={exploration}>
        <DisplayText
          {...presentation}
          title={title ?? metric.definition.label}
          evidence={metric.definition.evidence}
          reading={metric.read(displayed.source(source))}
        >
          {children ??
            (values => formatMetric(values.current, metric.definition.format))}
        </DisplayText>
      </WidgetExplorationContext>
    );
  }
  const { dataset, source, title, children, ...presentation } = props;
  return (
    <WidgetExplorationContext value={exploration}>
      <DisplayText
        {...presentation}
        title={title ?? dataset.name}
        evidence={dataset.evidence}
        reading={dataset.read(displayed.source(source))}
      >
        {children}
      </DisplayText>
    </WidgetExplorationContext>
  );
}

type InlinePresentation = Omit<
  DisplayValueProps<unknown>,
  'reading' | 'children' | 'loadingFallback'
> & { loadingFallback?: ReactNode };
export type DataValueProps<
  Data = unknown,
  Input = unknown,
  Row = never,
> = InlinePresentation &
  (
    | (NarrativeBinding<Data, Input, Row> & { scope?: never })
    | {
        metric?: never;
        dataset?: never;
        source?: never;
        scope: DataReading<string>;
        children?: (scope: string) => ReactNode;
      }
  );
export function DataValue<Data, Input, Row>(
  props: DataValueProps<Data, Input, Row>
) {
  const displayed = useDisplayed();
  if (props.metric) {
    const {
      metric,
      source,
      children,
      loadingFallback = <Skeleton inline />,
      ...presentation
    } = props;
    return (
      <DisplayValue
        {...presentation}
        reading={metric.read(displayed.source(source))}
        loadingFallback={loadingFallback}
      >
        {children ??
          (values => formatMetric(values.current, metric.definition.format))}
      </DisplayValue>
    );
  }
  if (props.dataset) {
    const {
      dataset,
      source,
      children,
      loadingFallback = <Skeleton inline />,
      ...presentation
    } = props;
    return (
      <DisplayValue
        {...presentation}
        reading={dataset.read(displayed.source(source))}
        loadingFallback={loadingFallback}
      >
        {children}
      </DisplayValue>
    );
  }
  const {
    scope,
    children,
    loadingFallback = <Skeleton inline />,
    ...presentation
  } = props;
  return (
    <DisplayValue
      {...presentation}
      reading={displayed.scope(scope)}
      loadingFallback={loadingFallback}
    >
      {children ?? (value => value)}
    </DisplayValue>
  );
}

export const MetricWidget = withWidgetBoundary(MetricWidgetContent);

export const TableWidget = withWidgetBoundary(TableWidgetContent);

export const VisualizationWidget = withWidgetBoundary(
  VisualizationWidgetContent
);

export const TextWidget = withWidgetBoundary(TextWidgetContent);
