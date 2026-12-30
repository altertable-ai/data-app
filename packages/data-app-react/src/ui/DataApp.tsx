import {
  assertAuthoring,
  type DisplayedSnapshot,
} from '@altertable/data-app/internal';
import { type ReactNode } from 'react';

import { useDataApp } from '../app-context.ts';
import {
  exportDatasets,
  RegisteredBinding,
  type ExportDataset,
} from '../bindings.ts';
import { DateFormattingContext } from '../date-formatting.ts';
import { DetailRoutes, type AnyDetailContent } from '../details.tsx';
import {
  assertExplorable,
  ExploreContext,
  type ExploreBinding,
} from '../explore-bindings.ts';
import { useForegroundLoads, usePageRefresh } from '../page-refresh.tsx';
import {
  DisplayedSearchContext,
  SearchSuggestionsContext,
} from '../search-suggestions.ts';
import { ownedSource } from '../source-owner.ts';
import {
  AppViewResultsContext,
  assertAppFilters,
  type ClientFilters,
  DeclaredView,
  type FilterControls,
  type ViewResult,
  useDeclaredResult,
  ViewResults,
} from '../view-runtime.tsx';
import {
  DataAppFrame,
  type DataAppBaseProps,
  type DataAppControlProps,
} from './DataAppFrame.tsx';
import { FocusedWidget, useFocusedTarget } from './FocusedWidget.tsx';

/** A declared data or time view that `<DataApp>` can run and describe. */
export type DataAppView<Data, Input> = DeclaredView<Data, Input> & {
  scope(snapshot: DisplayedSnapshot<Data, Input>): string;
};
type AnyView = DataAppView<unknown, unknown>;
/** Read a view's data and input through its `scope()` signature. */
type ExportOf<View> = View extends {
  scope(snapshot: DisplayedSnapshot<infer Data, infer Input>): string;
}
  ? ExportDataset<Data, Input>
  : never;

/** A setup or static screen: the page shell without a view, filters, or export. */
type DataAppScreenProps = DataAppBaseProps & {
  view?: never;
  summaryViews?: never;
  datasets?: never;
  explore?: never;
  details?: never;
};

/** Bindings take their view's data and input, so `never` admits every one. */
type AnyExportDataset = ExportDataset<never, never>;
type ExportDatasets = readonly [AnyExportDataset, ...AnyExportDataset[]];
/** A dataset of `view` or of a summary view. */
type AppDataset<Data, Input, SummaryViews extends readonly AnyView[]> =
  | ExportDataset<Data, Input>
  | ExportOf<SummaryViews[number]>;
/** A snapshot whose owner each binding checks at runtime (`assertSource`). Erased to
 * `never` so it reaches the binding's own data and input. */
type OwnedSnapshot = DisplayedSnapshot<never, never>;
type OwnedDatasets<Items extends readonly unknown[], Owned> = {
  [Index in keyof Items]: Items[Index] extends Owned
    ? Items[Index]
    : 'This dataset belongs to a view that is neither `view` nor listed in `summaryViews`. Add its view to `summaryViews`, or remove the dataset from `datasets`.';
};

export type DataAppProps<
  Data,
  Input = unknown,
  SummaryViews extends readonly AnyView[] = [],
  Datasets extends ExportDatasets = readonly [
    AppDataset<Data, Input, SummaryViews>,
    ...AppDataset<Data, Input, SummaryViews>[],
  ],
> = Omit<DataAppBaseProps, 'dataContext'> &
  DataAppControlProps & {
    /** The headline view. `<DataApp>` renders the controls for every filter its
     * client's operations read and owns their URL state. */
    view: DataAppView<Data, Input>;
    /** Views that load with `view` and share its data context. Include any other views that own exported datasets. */
    summaryViews?: SummaryViews;
    /** Suggest matching filter values, such as an owner or country, on the first
     * declared search. Defaults to true. */
    showSearchSuggestions?: boolean;
    /** Omit to leave CSV export out of the toolbar. Datasets may belong to `view` or a summary view. */
    datasets?: Datasets &
      OwnedDatasets<Datasets, AppDataset<Data, Input, SummaryViews>>;
    /** What people can explore from any widget: metrics, and datasets whose rows split
     * them. A dataset splits a metric when one of its columns has the metric's
     * `glossaryId`. Their views load only once a panel needs them. */
    explore?: readonly ExploreBinding[];
    /** Detail destinations available to dataset actions and metric record inspection. */
    details?: readonly AnyDetailContent[];
  };

/**
 * Without `view`, renders a setup or static screen from its `dataContext` and children.
 * With `view`, executes it and its summary views, and owns controls, inspection, and exports.
 */
// One signature keeps compiler errors on the prop that is wrong. With an overload
// per kind of screen, a mistake in a view-backed app can be reported as the
// static screen's errors, which hides the actual cause.
export function DataApp<
  Data = never,
  Input = never,
  const SummaryViews extends readonly AnyView[] = [],
  const Datasets extends ExportDatasets = [AnyExportDataset],
>(
  props:
    | DataAppScreenProps
    | (DataAppProps<Data, Input, SummaryViews, Datasets> & {
        /** The view owns its data context. */
        dataContext?: never;
      })
): ReactNode;
export function DataApp(props: DataAppScreenProps | AnyDataAppProps) {
  const clientFilters =
    props.view && DeclaredView.definition(props.view).clientFilters;
  const target = useFocusedTarget(clientFilters?.widgets);
  if (target)
    return (
      <FocusedWidget
        key={target.kind === 'widget' ? target.widget.id : undefined}
        target={target}
      />
    );
  if (!props.view) return <DataAppFrame {...props} />;
  return <ViewDataApp {...props} />;
}

const noDetails: readonly AnyDetailContent[] = [];
const noExplore: readonly ExploreBinding[] = [];

type AnyDataAppProps = DataAppProps<unknown, unknown, readonly AnyView[]>;

function ViewDataApp<Data, Input, SummaryViews extends readonly AnyView[]>(
  props: DataAppProps<Data, Input, SummaryViews>
) {
  const { summaryViews = [], ...appProps } = props;
  const { clientFilters } = DeclaredView.definition(props.view);
  return (
    <AppFilterControls clientFilters={clientFilters}>
      {controls => (
        <ViewResults views={new Map(summaryViews.map(view => [view, true]))}>
          {resultOf => (
            <PrimaryDataApp<Data, Input, SummaryViews>
              {...appProps}
              clientFilters={clientFilters}
              controls={controls}
              summaries={summaryViews.map(view => ({
                view,
                result: resultOf(view),
              }))}
            />
          )}
        </ViewResults>
      )}
    </AppFilterControls>
  );
}

type AppFilterControlsProps = {
  clientFilters: ClientFilters;
  children: (controls: FilterControls) => ReactNode;
};

/** Render the client's filter controls once for the whole app. */
function AppFilterControls({
  clientFilters,
  children,
}: AppFilterControlsProps) {
  return children(clientFilters.useControls());
}

type SummaryResult = { view: AnyView; result: ViewResult<unknown, unknown> };

function PrimaryDataApp<
  Data,
  Input,
  const SummaryViews extends readonly AnyView[],
>(
  props: Omit<DataAppProps<Data, Input, SummaryViews>, 'summaryViews'> & {
    clientFilters: ClientFilters;
    controls: FilterControls;
    summaries: readonly SummaryResult[];
  }
) {
  const {
    view,
    clientFilters,
    controls,
    summaries,
    datasets,
    showSearchSuggestions = true,
    details = noDetails,
    explore = noExplore,
    children,
    ...frame
  } = props;
  const app = useDataApp();
  const primary = useDeclaredResult(view);
  const { start: refresh } = usePageRefresh();
  const foreground = useForegroundLoads();
  // Views in one app have different data shapes; each binding checks its own owner.
  const results = new Map<object, ViewResult<unknown, unknown>>([
    [view, primary],
    ...summaries.map(({ view, result }) => [view, result] as const),
  ]);
  for (const summary of summaries) {
    assertAuthoring(
      summary.result.dataContext === primary.dataContext,
      'Summary views must share the app view’s data context.'
    );
    assertAppFilters(summary.view, clientFilters);
  }
  assertExplorable(explore, clientFilters);
  const viewSource = primary.snapshot;
  const tables = [];
  for (const dataset of datasets ?? []) {
    const owner = RegisteredBinding.owner(dataset);
    const result = owner && results.get(owner);
    assertAuthoring(
      owner && result,
      'A toolbar dataset must belong to the app view or one of its summary views.'
    );
    if (result.snapshot)
      tables.push({
        dataset,
        snapshot: ownedSource(owner, result.snapshot as OwnedSnapshot),
      });
  }
  const csvExport =
    datasets &&
    (viewSource && tables.length === datasets.length
      ? {
          loading: false as const,
          value: exportDatasets({
            tables,
            scope: view.scope(viewSource),
            appTitle: app.title,
          }),
        }
      : { loading: true as const });
  // Inspection and retry cover every view that the app runs. Refresh
  // reaches the whole page; its state and cancel add what else it loads right away.
  const allResults = [...results.values()];
  const result = {
    ...primary,
    ...controls,
    queries: allResults.flatMap(({ queries }) => queries ?? []),
    ...dataTime(allResults),
    refreshing:
      foreground.refreshing || allResults.some(({ refreshing }) => refreshing),
    viewRefreshing: primary.refreshing,
    refresh,
    refetch() {
      for (const { refetch } of allResults) refetch();
    },
    cancel() {
      for (const { cancel } of allResults) cancel();
      void foreground.cancel();
    },
  };
  // Mark and describe the search the displayed result answers, not the one being typed.
  const displayedInput = viewSource?.input as
    | Record<string, unknown>
    | undefined;
  const searchQuery =
    result.searchName && typeof displayedInput?.[result.searchName] === 'string'
      ? (displayedInput[result.searchName] as string).trim()
      : '';
  const searchScope =
    searchQuery && viewSource ? view.scope(viewSource) : undefined;
  return (
    <DateFormattingContext value={{ timeZone: result.timeZone }}>
      <SearchSuggestionsContext value={showSearchSuggestions}>
        <DisplayedSearchContext
          value={
            searchScope
              ? {
                  owner: view,
                  query: searchQuery,
                  scope: searchScope,
                  setSearch: result.setSearch,
                }
              : null
          }
        >
          <AppViewResultsContext
            value={{
              primaryView: view,
              clientFilters,
              results: new Map(results).set(view, {
                ...result,
                refreshing: primary.refreshing,
              }),
            }}
          >
            <ExploreContext value={explore}>
              <DetailRoutes details={details}>
                <DataAppFrame
                  {...frame}
                  request={result}
                  dataContext={result.dataContext}
                  csvExport={csvExport}
                >
                  {children}
                </DataAppFrame>
              </DetailRoutes>
            </ExploreContext>
          </AppViewResultsContext>
        </DisplayedSearchContext>
      </SearchSuggestionsContext>
    </DateFormattingContext>
  );
}

/** The oldest shown result's time, so the page never looks fresher than its data,
 * and whether a rounded date range set it rather than when the data was read. */
function dataTime(
  results: readonly Pick<
    ViewResult<unknown, unknown>,
    'queriedAt' | 'roundedReference'
  >[]
) {
  let oldest: { updatedAt: number; updatedAtIsReference: boolean } | undefined;
  for (const { queriedAt, roundedReference } of results) {
    const time = queriedAt === undefined ? NaN : Date.parse(queriedAt);
    if (!Number.isFinite(time) || (oldest && oldest.updatedAt <= time))
      continue;
    oldest = {
      updatedAt: time,
      updatedAtIsReference:
        roundedReference !== undefined && Date.parse(roundedReference) === time,
    };
  }
  return oldest ?? { updatedAt: undefined, updatedAtIsReference: false };
}
