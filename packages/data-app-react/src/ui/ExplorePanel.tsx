import {
  AppIcon,
  Button,
  useScrollFade,
} from '@altertable/data-app-visualization/internal';
import {
  isRecord,
  type AppFilter,
  type FilterCollection,
} from '@altertable/data-app/internal';
import { useMergeRefs } from '@floating-ui/react';
import {
  useEffect,
  use,
  useMemo,
  useReducer,
  useRef,
  useSyncExternalStore,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';

import { DateFormattingContext } from '../date-formatting.ts';
import {
  createExploreScope,
  type ExploreScope,
  type ExploreStep,
} from '../explore-scope.ts';
import { FilterScopeContext } from '../filter-scope.ts';
import { ownedSource } from '../source-owner.ts';
import {
  DeclaredView,
  useDeclaredResult,
  type FilterControls,
} from '../view-runtime.tsx';
import {
  ExploredSourceContext,
  type ExploredSource,
  type WidgetExploration,
  type WidgetSplit,
} from '../widget-exploration.ts';
import {
  glossaryIds,
  sharesTerm,
  useAboutContent,
  type AboutSubject,
  type InspectionSheetProps,
} from './AboutData.tsx';
import { ControlBar } from './ControlBar.tsx';
import { DataSectionBoundary } from './DataSectionBoundary.tsx';
import { WidgetStatusControl } from './RequestHint.tsx';
import { revealItem } from './reveal.ts';
import { searchParams, slug, subscribeSearch } from './search.ts';
import { Sheet } from './Sheet.tsx';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from './Tabs.tsx';
import { useDelayedLoading } from './useDelayedLoading.ts';
import { WhatChanged } from './WhatChanged.tsx';
import { WidgetFrameContext } from './widget-frame.ts';

/** Another of the page's widgets on the same view. */
export type ExploredSubject = {
  props: AboutSubject;
  exploration: WidgetExploration;
};

type ExplorePanelProps = Omit<InspectionSheetProps, 'tab' | 'onTabChange'> & {
  exploration: WidgetExploration;
  siblings: readonly ExploredSubject[];
  /** As the URL names it, so the panel may have no such tab. */
  tab: string | undefined;
  onTabChange: (tab: string) => void;
};

/** A row a reader picked: the step it added, the tab it left, and the filter that now
 * keeps only that member. */
type Drill = { step: number; from: string; pinned: string | undefined };

/** A widget's panel with its own filters. It starts from the page's, runs the widget's
 * operation for the reader's changes, and leaves the page as it is. The page's other
 * widgets about the same thing break the result down further. */
export function ExplorePanel({
  exploration,
  siblings,
  tab: requestedTab,
  onTabChange,
  ...props
}: ExplorePanelProps) {
  const { view, input } = exploration;
  const { filters } = DeclaredView.definition(view);
  const explore = useMemo(() => createExploreScope(filters), [filters]);
  const [moves, countMove] = useReducer((count: number) => count + 1, 0);
  const drills = useRef<readonly Drill[]>([]);
  const related = siblings.filter(({ props: other }) =>
    sharesTerm(props, other)
  );
  const breakdowns = breakdownsOf(exploration, related);
  const change = compares(filters, explore.params())
    ? changeOf(props, exploration, related, siblings)
    : undefined;
  const tab =
    change && (!requestedTab || requestedTab === 'changes')
      ? 'changes'
      : resolveTab(requestedTab, breakdowns, !!exploration.records);
  const pageTime = referenceOf(input);
  const scope = {
    ...explore,
    // Counting from the page's time, the panel starts from the page's own result.
    reference: pageTime === undefined ? undefined : new Date(pageTime),
    narrow(changes: ExploreStep, pinned?: string) {
      const steps = explore.steps();
      const kept = drills.current.filter(
        drill => drill.step < steps.length && holds(steps, filters, drill)
      );
      drills.current = [...kept, { step: steps.length, from: tab, pinned }];
      countMove();
      explore.narrow(changes);
      const next =
        pinned &&
        // A picked day asks what made it different.
        (filters[pinned]?.kind === 'dateTimeRange' &&
        changeOf(props, exploration, related, siblings)
          ? 'changes'
          : nextBreakdown(breakdowns, tab, drills.current));
      if (next) onTabChange(next);
    },
    truncate(count: number) {
      const undone = drills.current.find(drill => drill.step === count);
      countMove();
      explore.truncate(count);
      if (undone) onTabChange(undone.from);
    },
  };
  return (
    <FilterScopeContext value={scope}>
      <ExploredSheet
        {...props}
        exploration={exploration}
        figures={figuresOf(exploration, related)}
        breakdowns={breakdowns}
        change={change}
        tab={tab}
        onTabChange={onTabChange}
        scope={scope}
        moves={moves}
      />
    </FilterScopeContext>
  );
}

type Figure = { label?: ReactNode; widget: () => ReactNode };
type Breakdown = Figure & {
  id: string;
  label: ReactNode;
  /** The filters its rows narrow. */
  filters: readonly string[];
};

/** The numbers above a breakdown: the widget's own, or those it breaks down. */
function figuresOf(
  { shows, widget }: WidgetExploration,
  related: readonly ExploredSubject[]
): readonly Figure[] {
  if (shows.kind === 'figure') return [{ widget }];
  return related.flatMap(({ props, exploration }) =>
    exploration.shows.kind === 'figure'
      ? [{ label: props.title, widget: exploration.widget }]
      : []
  );
}

/** The widget itself, unless it is a figure, then the others with rows. */
function breakdownsOf(
  { shows, widget, records }: WidgetExploration,
  related: readonly ExploredSubject[]
): readonly Breakdown[] {
  const used = new Map<string, number>();
  const others = related.flatMap(({ props, exploration }): Breakdown[] => {
    if (exploration.shows.kind !== 'rows') return [];
    const name =
      typeof props.title === 'string' ? slug(props.title) : (props.id ?? '');
    const count = (used.get(name) ?? 0) + 1;
    used.set(name, count);
    return [
      {
        id: `by-${name}${count > 1 ? `-${count}` : ''}`,
        label: props.title,
        filters: exploration.shows.filters,
        widget: exploration.widget,
      },
    ];
  });
  if (shows.kind === 'figure') {
    if (others.length > 0 || records) return others;
    // The figure stands above every tab with data, so it alone leaves this one empty.
    return [
      { id: 'overview', label: 'Overview', filters: [], widget: () => null },
    ];
  }
  const filters = shows.kind === 'rows' ? shows.filters : [];
  return [{ id: 'overview', label: 'Overview', filters, widget }, ...others];
}

/** A number whose change the panel can explain, and what splits it. */
type Change = {
  figure: Extract<WidgetExploration['shows'], { kind: 'figure' }>;
  splits: readonly WidgetSplit[];
};

/** Whether the date filter compares with the period before. */
function compares(filters: FilterCollection, params: URLSearchParams) {
  return Object.values(filters).some(
    filter =>
      filter.kind === 'dateTimeRange' &&
      filter.read(params).comparison === 'previous'
  );
}

/** The widget's own number, or the first of its terms that a related metric shows. */
function changeOf(
  props: AboutSubject,
  exploration: WidgetExploration,
  related: readonly ExploredSubject[],
  siblings: readonly ExploredSubject[]
): Change | undefined {
  const own = { props, exploration };
  for (const term of glossaryIds(props)) {
    const figure = [own, ...related]
      .filter(({ props: other }) => glossaryIds(other)[0] === term)
      .map(({ exploration: { shows } }) => shows)
      .find(shows => shows.kind === 'figure');
    const splits = [own, ...siblings].flatMap(
      ({ exploration: { shows } }): WidgetSplit[] => {
        const split = shows.kind === 'rows' ? shows.split(term) : undefined;
        return split ? [split] : [];
      }
    );
    if (figure && splits.length > 0) return { figure, splits };
  }
  return undefined;
}

/** The tab to show: the one asked for, or the first with data. Links may still name the
 * tabs of a panel that cannot explore. */
function resolveTab(
  requested: string | undefined,
  breakdowns: readonly Breakdown[],
  hasRecords: boolean
) {
  if (requested === 'records' && hasRecords) return requested;
  if (requested && ['about', 'glossary', 'queries'].includes(requested))
    return 'about';
  const shown =
    breakdowns.find(({ id }) => id === requested) ?? breakdowns.at(0);
  return shown?.id ?? 'records';
}

/** Whether a drill's step still sets the filter it pinned; a control may have changed it. */
function holds(
  steps: readonly ExploreStep[],
  filters: FilterCollection,
  { step, pinned }: Drill
) {
  const keys = pinned === undefined ? [] : (filters[pinned]?.urlKeys ?? []);
  return pinned === undefined || keys.some(key => steps[step]?.[key]);
}

/** Where a drill leads. A breakdown whose filters each keep one member has one row left,
 * so the reader moves on to one that still splits the result. */
function nextBreakdown(
  breakdowns: readonly Breakdown[],
  from: string,
  drills: readonly Drill[]
): string | undefined {
  const pinned = new Set(drills.map(drill => drill.pinned));
  function splits({ filters }: Breakdown) {
    return filters.some(filter => !pinned.has(filter));
  }
  const current = breakdowns.find(({ id }) => id === from);
  if (!current || splits(current)) return undefined;
  return (
    breakdowns.find(splits) ??
    breakdowns.find(({ filters }) => filters.length === 0)
  )?.id;
}

/** When the page's input resolved its relative ranges. */
function referenceOf(input: unknown): string | undefined {
  if (!isRecord(input)) return undefined;
  for (const value of Object.values(input))
    if (isRecord(value) && typeof value.reference === 'string')
      return value.reference;
  return undefined;
}

type ExploredSheetProps = Omit<ExplorePanelProps, 'siblings' | 'tab'> & {
  change: Change | undefined;
  figures: readonly Figure[];
  breakdowns: readonly Breakdown[];
  tab: string;
  scope: ExploreScope;
  /** How often a reader moved along the path, by drilling or going back a step. */
  moves: number;
};

function ExploredSheet({
  exploration,
  figures,
  breakdowns,
  change,
  tab,
  onTabChange,
  scope,
  moves,
  title,
  description,
  open,
  onOpenChange,
  returnFocus,
  sheetProps,
  headerActions,
  footer,
  ...subject
}: ExploredSheetProps) {
  const { view, records: readRecords } = exploration;
  const result = useDeclaredResult(view, { enabled: open });
  const { snapshot } = result;
  const { useControls } = DeclaredView.definition(view).clientFilters;
  const { scopeControls, describeValue } = useControls();
  // Until the first step, the panel shows the page's result, whose status the page tracks.
  const own = useSteps(scope).length > 0;
  const showUpdating = useDelayedLoading(result.refreshing);
  const source = useMemo(() => {
    const { describeInput } = DeclaredView.definition(view);
    return ownedSource(
      view,
      snapshot
        ? {
            loading: false,
            ...snapshot,
            scope: {
              loading: false,
              value: describeInput(snapshot.input as never),
            },
          }
        : { loading: true, scope: { loading: true } }
    ) as ExploredSource;
  }, [view, snapshot]);
  const explored = useMemo(() => ({ view, source }), [view, source]);
  const records = readRecords?.(source);
  const about = useAboutContent({ ...subject, queries: result.queries });

  const tabs = useRef<ComponentRef<'div'>>(null);
  const current = useRef<ComponentRef<'span'>>(null);
  // The row or step a reader picked may be gone, so focus moves to what it opened.
  useEffect(() => {
    if (moves === 0) return;
    const target =
      current.current ??
      tabs.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    target?.focus({ preventScroll: true });
  }, [moves]);

  function data(content: ReactNode) {
    const drawn = (
      <div className="altertable-explore-data">
        <Figures figures={figures} />
        {content}
      </div>
    );
    return (
      <DataSectionBoundary
        result={result}
        loadingFallback={drawn}
        notice={own ? 'inline' : 'none'}
      >
        {() => drawn}
      </DataSectionBoundary>
    );
  }
  return (
    <ExploredSourceContext value={explored}>
      <DateFormattingContext value={{ timeZone: result.timeZone }}>
        <Sheet
          {...sheetProps}
          open={open}
          onOpenChange={onOpenChange}
          returnFocus={returnFocus}
          wide
          title={title}
          headerActions={
            own ? (
              <WidgetStatusControl
                status={{ kind: showUpdating ? 'updating' : 'idle' }}
              />
            ) : (
              headerActions
            )
          }
          footer={
            own || footer ? (
              <>
                {own && (
                  <ExploreSteps
                    view={view}
                    scope={scope}
                    describeValue={describeValue}
                    current={current}
                  />
                )}
                {footer}
              </>
            ) : undefined
          }
        >
          <div className="altertable-explore" ref={tabs}>
            <PanelFilters view={view} scopeControls={scopeControls} />
            <Tabs
              selectedKey={tab}
              onSelectionChange={key => onTabChange(String(key))}
            >
              <TabList aria-label="Explore by">
                {change && <Tab id="changes">What changed</Tab>}
                {breakdowns.map(({ id, label }) => (
                  <Tab key={id} id={id}>
                    {label}
                  </Tab>
                ))}
                {records && <Tab id="records">Records</Tab>}
                <Tab id="about">About</Tab>
              </TabList>
              <TabPanels>
                {change && (
                  <TabPanel id="changes">
                    {data(<ExplainedChange change={change} source={source} />)}
                  </TabPanel>
                )}
                {breakdowns.map(({ id, widget }) => (
                  <TabPanel key={id} id={id}>
                    {data(
                      <WidgetFrameContext value="body">
                        {widget()}
                      </WidgetFrameContext>
                    )}
                  </TabPanel>
                ))}
                {records && (
                  <TabPanel id="records">
                    {data(
                      <>
                        <p className="altertable-explore-note">
                          {records.scope}
                        </p>
                        {records.content}
                      </>
                    )}
                  </TabPanel>
                )}
                <TabPanel id="about">
                  <div className="altertable-explore-about">
                    {description && (
                      <p className="altertable-explore-note">{description}</p>
                    )}
                    {about.glossary}
                    {about.queries}
                  </div>
                </TabPanel>
              </TabPanels>
            </Tabs>
          </div>
        </Sheet>
      </DateFormattingContext>
    </ExploredSourceContext>
  );
}

type ExplainedChangeProps = { change: Change; source: ExploredSource };

function ExplainedChange({
  change: { figure, splits },
  source,
}: ExplainedChangeProps) {
  const scope = use(FilterScopeContext);
  const values = figure.values(source);
  return (
    <WhatChanged
      format={figure.metric.format}
      favorableDirection={figure.metric.favorableDirection}
      total={
        values.loading
          ? undefined
          : {
              current: values.value.current,
              previous: values.value.previous ?? null,
            }
      }
      dimensions={splits.map(({ label, parts }) => ({
        label,
        parts: parts(source, scope),
      }))}
    />
  );
}

type PanelFiltersProps = Pick<FilterControls, 'scopeControls'> & {
  view: DeclaredView<unknown, unknown>;
};

function PanelFilters({ view, scopeControls }: PanelFiltersProps) {
  const own = Object.keys(DeclaredView.definition(view).filters).flatMap(
    name => {
      const control = scopeControls.get(name);
      return control ? [control] : [];
    }
  );
  if (own.length === 0) return null;
  return (
    <ControlBar
      aria-label="Panel filters"
      className="altertable-explore-filters"
    >
      {own}
    </ControlBar>
  );
}

type FiguresProps = { figures: readonly Figure[] };

function Figures({ figures }: FiguresProps) {
  if (figures.length === 0) return null;
  return (
    <div className="altertable-explore-figures">
      {figures.map(({ label, widget }, index) => (
        // Figures keep the page's order, and none is added while a panel shows them.
        // oxlint-disable-next-line react/no-array-index-key -- see above.
        <div key={index}>
          {label && <h3>{label}</h3>}
          <WidgetFrameContext value="body">{widget()}</WidgetFrameContext>
        </div>
      ))}
    </div>
  );
}

function currentPageSearch() {
  return searchParams().toString();
}

function useSteps(scope: ExploreScope) {
  const search = useSyncExternalStore(
    subscribeSearch,
    currentPageSearch,
    () => ''
  );
  // The URL holds the steps; `search` changes whenever they do.
  // oxlint-disable-next-line react/exhaustive-deps -- `search` stands for what `steps()` reads.
  return useMemo(() => scope.steps(), [scope, search]);
}

type ExploreStepsProps = Pick<FilterControls, 'describeValue'> & {
  view: DeclaredView<unknown, unknown>;
  scope: ExploreScope;
  current: RefObject<ComponentRef<'span'> | null>;
};

/** How the panel differs from the page: the steps taken, each of which goes back to it,
 * and a way to give them to the page. */
function ExploreSteps({
  view,
  scope,
  describeValue,
  current,
}: ExploreStepsProps) {
  const { filters } = DeclaredView.definition(view);
  const steps = useSteps(scope);
  const scroll = useScrollFade('horizontal');
  const path = useRef<ComponentRef<'div'>>(null);
  const pathRef = useMergeRefs([scroll.ref, path]);
  // A long path scrolls, and keeps where the reader is in view.
  useEffect(() => {
    if (path.current && current.current)
      revealItem(path.current, current.current);
  }, [steps, current]);
  const labels = [
    'Page filters',
    ...steps.map((step, index) => {
      const params = scope.paramsAt(index + 1);
      return Object.entries(filters)
        .flatMap(([name, definition]) => {
          const filter = definition as AppFilter<unknown>;
          if (!filter.urlKeys.some(key => Object.hasOwn(step, key))) return [];
          const value = describeValue(name, filter.read(params));
          return filter.presentation?.group === 'display'
            ? `${filter.label ?? name}: ${value}`
            : value;
        })
        .join(', ');
    }),
  ];
  return (
    <div className="altertable-explore-steps">
      <nav aria-label="Exploration path">
        <div
          ref={pathRef}
          className="altertable-explore-path altertable-gradient-scroll"
          data-axis="horizontal"
          data-fade-start={scroll.edges.start ? '' : undefined}
          data-fade-end={scroll.edges.end ? '' : undefined}
        >
          <ol>
            {labels.map((label, index) => (
              // Steps have no identity beyond their place in the path.
              // oxlint-disable-next-line react/no-array-index-key -- see above.
              <li key={index}>
                {index > 0 && (
                  <AppIcon
                    name="disclosure"
                    size={14}
                    className="altertable-explore-separator"
                  />
                )}
                {index === labels.length - 1 ? (
                  <span
                    ref={current}
                    tabIndex={-1}
                    aria-current="step"
                    className="altertable-explore-current"
                  >
                    {label}
                  </span>
                ) : (
                  <Button
                    variant="ghost"
                    size="compact"
                    onClick={() => scope.truncate(index)}
                  >
                    {label}
                  </Button>
                )}
              </li>
            ))}
          </ol>
        </div>
      </nav>
      <Button size="compact" onClick={scope.applyToPage}>
        Apply to page
      </Button>
    </div>
  );
}
