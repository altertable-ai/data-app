import {
  KEY_SEPARATOR,
  invariant,
  type DataReading,
  type DisplayedSnapshot,
} from '@altertable/data-app/internal';
import { type ReactNode } from 'react';

import { useDataApp } from '../app-context.ts';
import {
  registeredEvidence,
  exportDatasets,
  RegisteredBinding,
  type ExportDataset,
} from '../bindings.ts';
import { DateFormattingContext } from '../date-formatting.ts';
import { DetailRoutes, type DetailContent } from '../details.tsx';
import { useForegroundLoads, usePageRefresh } from '../page-refresh.tsx';
import { SearchSuggestionsContext } from '../search-suggestions.ts';
import { ownedSource } from '../source-owner.ts';
import {
  AppViewResultsContext,
  assertAppFilters,
  getViewDefinition,
  type ClientFilters,
  type DeclaredView,
  type FilterControls,
  type ViewResult,
  useDeclaredResult,
} from '../view-runtime.tsx';
import {
  DataAppFrame,
  type DataAppBaseProps,
  type DataAppControlProps,
} from './DataAppFrame.tsx';
import { FocusedWidget, useFocusedTarget } from './FocusedWidget.tsx';
import type { StoryFinding } from './story.ts';

/** A declared data or time view that `<DataApp>` can run and describe. */
export type DataAppView<Data, Input> = DeclaredView<Data, Input> & {
  scope(snapshot: DisplayedSnapshot<Data, Input>): string;
};
type AnyView = DataAppView<any, any>;
/** Read a view's data and input through its `scope()` signature. */
type SnapshotOf<View> = View extends {
  scope(snapshot: infer Snapshot): string;
}
  ? Snapshot
  : never;
type ExportOf<View> = View extends {
  scope(snapshot: DisplayedSnapshot<infer Data, infer Input>): string;
}
  ? ExportDataset<Data, Input>
  : never;
type StoryFindings = readonly (Omit<StoryFinding, 'evidence'> & {
  evidence: RegisteredBinding;
})[];

/** Rejects a view on a static screen without making `view` a discriminant: contextual
 * typing would otherwise read a `view` supplied only through a spread as missing and
 * type a `story` callback against the static screen. */
type NoView = { readonly 'A static screen has no view.': never };
/** A setup or static screen: the page shell without a view, filters, story, or export. */
type DataAppScreenProps = DataAppBaseProps & {
  /** A static screen has no view. */
  view?: NoView;
  summaryViews?: never;
  story?: never;
  datasets?: never;
  details?: never;
};

type AnyExportDataset = ExportDataset<any, any>;
type ExportDatasets = readonly [AnyExportDataset, ...AnyExportDataset[]];
/** A dataset of `view` or of a summary view. */
type AppDataset<Data, Input, SummaryViews extends readonly AnyView[]> =
  | ExportDataset<Data, Input>
  | ExportOf<SummaryViews[number]>;
/** Shown in place of a listed dataset whose view `<DataApp>` does not run. */
type DatasetOutsideApp =
  'This dataset belongs to a view that is neither `view` nor listed in `summaryViews`. Add its view to `summaryViews`, or remove the dataset from `datasets`.';
/** Keep each listed dataset that the app runs; name the others where they are listed. */
type OwnedDatasets<Datasets extends ExportDatasets, Owned> = {
  [Index in keyof Datasets]: Datasets[Index] extends Owned
    ? Datasets[Index]
    : DatasetOutsideApp;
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
    /** Other views that the story and CSV export read, sharing `view`’s data context.
     * They load with `view` instead of waiting for their sections to near the viewport. */
    summaryViews?: SummaryViews;
    /** Show supplied datasets’ record suggestions on the first declared search. Defaults to true. */
    showSearchSuggestions?: boolean;
    /** Omit to leave presentation out of the toolbar. Receives `view`’s displayed
     * snapshot, then one per summary view in `summaryViews` order. */
    story?: (
      snapshot: DisplayedSnapshot<Data, Input>,
      ...summaries: {
        [Index in keyof SummaryViews]: SnapshotOf<SummaryViews[Index]>;
      }
    ) => StoryFindings;
    /** Omit to leave CSV export out of the toolbar. Datasets may belong to `view` or a summary view. */
    datasets?: Datasets &
      OwnedDatasets<Datasets, AppDataset<Data, Input, SummaryViews>>;
    /** Detail destinations available to dataset actions and metric record inspection. */
    details?: readonly DetailContent<any, any>[];
  };

/**
 * Without `view`, renders a setup or static screen from its `dataContext` and children.
 * With `view`, executes it and its summary views, and owns controls, inspection, exports, and stories.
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
  const clientFilters = hasView(props)
    ? (getViewDefinition(props.view) as { clientFilters: ClientFilters })
        .clientFilters
    : undefined;
  const target = useFocusedTarget(clientFilters?.widgets);
  if (target)
    return (
      <FocusedWidget
        key={target.kind === 'widget' ? target.widget.id : undefined}
        target={target}
      />
    );
  if (!hasView(props)) return <DataAppFrame {...props} />;
  return <ViewDataApp {...props} />;
}

type AnyDataAppProps = DataAppProps<unknown, unknown, readonly AnyView[]>;

/** A static screen never receives a view; its `view` type only rejects one at compile time. */
function hasView(
  props: DataAppScreenProps | AnyDataAppProps
): props is AnyDataAppProps {
  return props.view !== undefined;
}

function ViewDataApp<Data, Input, SummaryViews extends readonly AnyView[]>(
  props: DataAppProps<Data, Input, SummaryViews>
) {
  const { summaryViews = [], ...appProps } = props;
  const { clientFilters } = getViewDefinition(props.view) as {
    clientFilters: ClientFilters;
  };
  return (
    <AppFilterControls clientFilters={clientFilters}>
      {controls => (
        <SummaryResults views={summaryViews} results={[]}>
          {summaries => (
            <PrimaryDataApp
              {...appProps}
              clientFilters={clientFilters}
              controls={controls}
              summaries={summaries}
            />
          )}
        </SummaryResults>
      )}
    </AppFilterControls>
  );
}

/** Render the client's filter controls once for the whole app. */
function AppFilterControls({
  clientFilters,
  children,
}: {
  clientFilters: ClientFilters;
  children: (controls: FilterControls) => ReactNode;
}) {
  return children(clientFilters.useControls());
}

type SummaryResult = { view: AnyView; result: ViewResult<unknown, unknown> };
type SummaryResultsProps = {
  views: readonly AnyView[];
  results: readonly SummaryResult[];
  children: (results: readonly SummaryResult[]) => ReactNode;
};

/** Subscribe to each summary view in order, one hook call per component. */
function SummaryResults(props: SummaryResultsProps) {
  const view = props.views[props.results.length];
  if (!view) return props.children(props.results);
  return <SummaryViewResult {...props} view={view} />;
}

function SummaryViewResult({
  view,
  ...props
}: SummaryResultsProps & { view: AnyView }) {
  const result = useDeclaredResult(view);
  return (
    <SummaryResults {...props} results={[...props.results, { view, result }]} />
  );
}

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
    story,
    showSearchSuggestions = true,
    details = [],
    children,
    ...frame
  } = props;
  const app = useDataApp();
  const primary = useDeclaredResult(view);
  const { start: refresh } = usePageRefresh();
  const foreground = useForegroundLoads();
  // Views in one app have different data shapes; each binding checks its own owner.
  const results = new Map<object, ViewResult<any, any>>([
    [view, primary],
    ...summaries.map(({ view, result }) => [view, result] as const),
  ]);
  const owners = [...results.keys()];
  assertAppFilters(view, clientFilters);
  for (const summary of summaries) {
    invariant(
      summary.result.dataContext === primary.dataContext,
      'Summary views must share the app view’s data context.'
    );
    assertAppFilters(summary.view, clientFilters);
  }
  const datasetOwners = (datasets ?? []).map(dataset => {
    const owner = RegisteredBinding.owner(dataset);
    invariant(
      owner && results.has(owner),
      'A toolbar dataset must belong to the app view or one of its summary views.'
    );
    return owner;
  });
  /** Read the owners' displayed snapshots, marked for their bindings, once each has loaded. */
  function readDisplayed<Value>(
    sourceOwners: readonly object[],
    read: (sources: DisplayedSnapshot<any, any>[]) => Value
  ): DataReading<Value> {
    const snapshots = sourceOwners.map(owner => results.get(owner)?.snapshot);
    if (!snapshots.every(isDefined)) return { loading: true };
    return {
      loading: false,
      value: read(
        snapshots.map((snapshot, index) =>
          ownedSource(sourceOwners[index]!, snapshot)
        )
      ),
    };
  }
  /** The owner's displayed snapshot, or its loading state, marked for its bindings. */
  function sourceOf(owner: object) {
    return ownedSource(
      owner,
      results.get(owner)?.snapshot ?? { loading: true as const }
    );
  }
  // Inspection and retry cover every view that the story and export read. Refresh
  // reaches the whole page; its state and cancel add what else it loads right away.
  const allResults = [...results.values()];
  const result = {
    ...primary,
    ...controls,
    queries: allResults.flatMap(({ queries }) => queries ?? []),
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
  const storyReading =
    story &&
    readDisplayed(owners, ([snapshot, ...summarySnapshots]) =>
      story(snapshot!, ...(summarySnapshots as never)).map(finding => ({
        ...finding,
        evidence: registeredEvidence(finding.evidence, owners),
      }))
    );
  const csvExport =
    datasets &&
    readDisplayed([view, ...datasetOwners], ([snapshot, ...snapshots]) =>
      exportDatasets({
        tables: datasets.map((dataset, index) => ({
          dataset,
          snapshot: snapshots[index]!,
        })),
        scope: view.scope(snapshot!),
        appTitle: app.title,
      })
    );
  const suggestionGroups =
    showSearchSuggestions && frame.showSearch !== false && result.searchControls
      ? (datasets ?? []).flatMap((dataset, index) => {
          const reading = dataset.readSearchSuggestions(
            sourceOf(datasetOwners[index]!)
          );
          if (!reading) return [];
          return [
            reading.loading
              ? []
              : reading.value.map(item => ({
                  ...item,
                  id: [index, item.id].join(KEY_SEPARATOR),
                })),
          ];
        })
      : [];
  return (
    <DateFormattingContext value={{ timeZone: result.timeZone }}>
      <SearchSuggestionsContext
        value={
          suggestionGroups.length
            ? {
                groups: suggestionGroups,
                busy: result.refreshing,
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
          <DetailRoutes details={details}>
            <DataAppFrame
              {...frame}
              request={result}
              dataContext={result.dataContext}
              story={storyReading}
              csvExport={csvExport}
            >
              {children}
            </DataAppFrame>
          </DetailRoutes>
        </AppViewResultsContext>
      </SearchSuggestionsContext>
    </DateFormattingContext>
  );
}

function isDefined<Value>(value: Value | undefined): value is Value {
  return value !== undefined;
}
