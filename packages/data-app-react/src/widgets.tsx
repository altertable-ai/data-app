import {
  Skeleton,
  type ChartRange,
  type MenuAction,
} from '@altertable/data-app-visualization';
import {
  ExplorationActionControl,
  type ItemActions,
} from '@altertable/data-app-visualization/internal';
import { ChartRangeContext } from '@altertable/data-app-visualization/internal';
import { formatMetric } from '@altertable/data-app/format';
import type {
  FilterCollection,
  MetricValues,
} from '@altertable/data-app/internal';
import type { DataReading } from '@altertable/data-app/internal';
import {
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import type { ReactNode } from 'react';

import { resolveActions, type ExplorationActions } from './actions.ts';
import { RegisteredBinding } from './bindings.ts';
import {
  datasetTable,
  type Dataset,
  type Metric,
  type ViewSource,
} from './bindings.ts';
import { MetricRecords } from './bindings.ts';
import { useDetailNavigation, type AnyDetailType } from './details.tsx';
import {
  applyPeriod,
  breakdownState,
  type BreakdownTarget,
} from './exploration.ts';
import { DisplayedSearchContext } from './search-suggestions.ts';
import {
  DataValue as DisplayValue,
  type DataValueProps as DisplayValueProps,
} from './ui/DataValue.tsx';
import { withWidgetBoundary } from './ui/DataWidget.tsx';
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
import { DeclaredView } from './view-runtime.tsx';

export type MetricWidgetProps<Data = unknown, Input = unknown> = Omit<
  Extract<DisplayMetricProps, { metric: MetricDefinition }>,
  'metric' | 'reading' | 'records'
> & {
  metric: Metric<Data, Input>;
  source: ViewSource<NoInfer<Data>, NoInfer<Input>>;
  records?: MetricRecords<Data, Input, AnyDetailType, AnyDetailType>;
  actions?: ExplorationActions<void, NoInfer<Input>>;
};
function MetricWidgetContent<Data, Input>({
  metric,
  source,
  records,
  actions,
  action,
  ...presentation
}: MetricWidgetProps<Data, Input>) {
  const navigation = useDetailNavigation();
  const itemActions = resolveActions(
    actions,
    metric,
    RegisteredBinding.owner(metric),
    source,
    (target, input, trigger) => navigation.open(target, input, trigger)
  );
  const [widgetElement, setWidgetElement] =
    useState<ComponentRef<'div'> | null>(null);
  const availableActions = itemActions(undefined);
  return (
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
      records={
        records
          ? MetricRecords.render(records, metric, source, {
              open(target, input) {
                navigation.open(
                  target,
                  input,
                  widgetElement?.querySelector('header button')
                );
              },
            })
          : undefined
      }
    />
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
function TableWidgetContent<Row, Data, Input>({
  dataset,
  source,
  title,
  actions,
  ...presentation
}: TableWidgetProps<Row, Data, Input>) {
  const { searchColumns, ...data } = datasetTable(dataset, source);
  const navigation = useDetailNavigation();
  // Stable actions keep the table's rows from redrawing on every render.
  const itemActions = useMemo(
    () =>
      resolveActions(
        actions,
        dataset,
        RegisteredBinding.owner(dataset),
        source,
        (target, input, trigger) => navigation.open(target, input, trigger)
      ),
    [actions, dataset, source, navigation]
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
  return (
    <DisplayTable
      {...presentation}
      {...data}
      title={title ?? data.title}
      pageSearch={pageSearch}
      itemActions={actions ? itemActions : undefined}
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
    source,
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
  const data = datasetTable(dataset, source);
  const navigation = useDetailNavigation();
  const itemActions = resolveActions(
    actions,
    dataset,
    RegisteredBinding.owner(dataset),
    source,
    (target, input, trigger) => navigation.open(target, input, trigger)
  );
  const state =
    breakdown && breakdownState(breakdown, RegisteredBinding.owner(dataset));
  const controlRef = useRef<ComponentRef<'div'>>(null);
  const recoverFocus = useRef(false);
  useEffect(() => {
    if (recoverFocus.current) {
      recoverFocus.current = false;
      controlRef.current?.querySelector('button')?.focus();
    }
  }, [state?.value]);
  function resolvedActions(row: Row) {
    return itemActions(row).map((action): MenuAction => ({
      ...action,
      onSelect(origin) {
        recoverFocus.current = true;
        action.onSelect?.(origin);
      },
    }));
  }
  const action = state ? (
    <div ref={controlRef}>
      <Select
        label={state.filter.label ?? 'Break down by'}
        labelPlacement="inline"
        icon="breakdown"
        size="compact"
        align="end"
        options={state.options.map(level => ({
          id: level.id,
          label: level.label,
        }))}
        value={state.value}
        onChange={id => state.set(id)}
      />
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
  return (
    <ChartRangeContext value={periodApplier(RegisteredBinding.owner(dataset))}>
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
  );
}

/** Dragging across a time chart narrows the date filter of the view that owns
 * the dataset, so the widget and every other reading of the view follow. */
function periodApplier(owner: object | undefined) {
  if (!(owner instanceof DeclaredView)) return null;
  const { filters, dateFilter } = DeclaredView.definition(owner) as {
    filters: FilterCollection;
    dateFilter?: string;
  };
  if (!dateFilter) return null;
  return (range: ChartRange) => applyPeriod(owner, filters, dateFilter, range);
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
  if (props.metric) {
    const { metric, source, title, children, ...presentation } = props;
    return (
      <DisplayText
        {...presentation}
        title={title ?? metric.definition.label}
        evidence={metric.definition.evidence}
        reading={metric.read(source)}
      >
        {children ??
          (values => formatMetric(values.current, metric.definition.format))}
      </DisplayText>
    );
  }
  const { dataset, source, title, children, ...presentation } = props;
  return (
    <DisplayText
      {...presentation}
      title={title ?? dataset.name}
      evidence={dataset.evidence}
      reading={dataset.read(source)}
    >
      {children}
    </DisplayText>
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
        reading={metric.read(source)}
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
        reading={dataset.read(source)}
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
      reading={scope}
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
