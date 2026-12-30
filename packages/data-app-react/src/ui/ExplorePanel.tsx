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
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';

import { DateFormattingContext } from '../date-formatting.ts';
import { keepsOneMember } from '../exploration.ts';
import {
  explorable,
  type ExploredBreakdown,
  type ExploredMetric,
  type LoadedBreakdown,
} from '../explore-bindings.ts';
import {
  createExploreScope,
  type ExploreScope,
  type ExploreStep,
} from '../explore-scope.ts';
import { FilterScopeContext } from '../filter-scope.ts';
import {
  DeclaredView,
  ViewResults,
  type FilterControls,
  type ViewResult,
} from '../view-runtime.tsx';
import {
  ExploredSourceContext,
  exploredSource,
  type WidgetExploration,
} from '../widget-exploration.ts';
import {
  glossaryIds,
  useAboutContent,
  type InspectionSheetProps,
} from './AboutData.tsx';
import { BreakdownChart } from './BreakdownChart.tsx';
import { ControlBar } from './ControlBar.tsx';
import { DataSectionBoundary } from './DataSectionBoundary.tsx';
import { MetricWidget } from './MetricWidget.tsx';
import { WidgetStatusControl } from './RequestHint.tsx';
import { revealItem } from './reveal.ts';
import { slug } from './search.ts';
import { Sheet } from './Sheet.tsx';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from './Tabs.tsx';
import { useDelayedLoading } from './useDelayedLoading.ts';
import { WhatChanged } from './WhatChanged.tsx';
import { WidgetFrameContext } from './widget-frame.ts';

/** A panel compares at most this many breakdowns; the others load when their tab opens. */
const maxCompared = 6;

type ExplorePanelProps = Omit<InspectionSheetProps, 'tab' | 'onTabChange'> & {
  exploration: WidgetExploration;
  /** As the URL names it, so the panel may have no such tab. */
  tab: string | undefined;
  onTabChange: (tab: string) => void;
};

/** A widget's panel with its own filters. It starts from the page's, runs what the reader
 * looks at for their changes, and leaves the page as it is. */
export function ExplorePanel({
  exploration,
  tab: requestedTab,
  ...props
}: ExplorePanelProps) {
  const { view, input, explore, shows } = exploration;
  const { filters } = DeclaredView.definition(view);
  const explored = useMemo(() => createExploreScope(filters), [filters]);
  const { steps, params } = useShownSteps(explored);
  const [moves, setMoves] = useState(0);
  /** With the steps, so focus finds what the move opened. */
  function countMove() {
    startTransition(() => setMoves(count => count + 1));
  }
  const pageTime = referenceOf(input);
  const scope: ExploreScope = {
    ...explored,
    // Counting from the page's time, the panel starts from the page's own result.
    reference: pageTime === undefined ? undefined : new Date(pageTime),
    narrow(changes) {
      countMove();
      // A comparison adds a first tab, which must not take a reader off this one.
      props.onTabChange(tab);
      explored.narrow(changes);
    },
    truncate(count) {
      countMove();
      explored.truncate(count);
    },
  };
  const { number, breakdowns } = explorable(
    explore,
    view,
    glossaryIds(props),
    shows.kind === 'figure' ? shows.metric : undefined
  );
  const compared = isComparing(filters, params)
    ? breakdowns.filter(
        ({ compares, filter }) =>
          compares &&
          !isDate(filters, filter) &&
          !isPinned(filters, filter, params, scope.reference)
      )
    : [];
  const tabs = tabsOf({
    exploration,
    breakdowns,
    comparing: !!number && compared.length > 0,
    filters,
    params,
    reference: scope.reference,
  });
  const tab = resolveTab(requestedTab, tabs);
  const ranked = compared.slice(0, maxCompared);
  // One view may serve several of these, so any of them can run it.
  const views = new Map([[view, shows.kind === 'figure' || ownTabs.has(tab)]]);
  function run(view: DeclaredView<unknown, unknown>, enabled: boolean) {
    views.set(view, props.open && (enabled || !!views.get(view)));
  }
  run(view, false);
  if (number) run(number.view, tab !== 'about');
  for (const breakdown of breakdowns)
    run(
      breakdown.view,
      tab === 'changes' ? ranked.includes(breakdown) : tab === tabId(breakdown)
    );
  return (
    <FilterScopeContext value={scope}>
      <ViewResults views={views}>
        {resultOf => (
          <ExploredSheet
            {...props}
            exploration={exploration}
            own={resultOf(view)}
            number={number && loadNumber(number, resultOf(number.view))}
            breakdowns={breakdowns.map(breakdown => ({
              ...breakdown,
              result: resultOf(breakdown.view),
              compared: ranked.includes(breakdown),
            }))}
            tabs={tabs}
            tab={tab}
            scope={scope}
            steps={steps}
            moves={moves}
          />
        )}
      </ViewResults>
    </FilterScopeContext>
  );
}

function loadNumber({ metric, view }: ExploredMetric, result: Result) {
  return {
    definition: metric.definition,
    result,
    reading: metric.read(exploredSource(view, result)),
  };
}

/** Tabs that read the subject's own result. */
const ownTabs: ReadonlySet<string> = new Set(['overview', 'records', 'about']);

type PanelTab = { id: string; label: string };

function tabId({ name }: ExploredBreakdown) {
  return `by-${slug(name)}`;
}

type TabsOptions = {
  exploration: WidgetExploration;
  breakdowns: readonly ExploredBreakdown[];
  comparing: boolean;
  filters: FilterCollection;
  params: URLSearchParams;
  reference: Date | undefined;
};

/** What changed first, then the subject, its breakdowns, and its definition. Data that
 * has come down to one member is left out while anything else splits the result. */
function tabsOf({
  exploration: { shows, records, binding },
  breakdowns,
  comparing,
  filters,
  params,
  reference,
}: TabsOptions): readonly PanelTab[] {
  const own =
    shows.kind === 'content'
      ? [
          {
            id: 'overview',
            label:
              breakdowns.find(({ name }) => name === binding)?.label ??
              'Overview',
            filters: shows.filters,
          },
        ]
      : [];
  const others = breakdowns
    .filter(breakdown => breakdown.name !== binding)
    .map(breakdown => ({
      id: tabId(breakdown),
      label: breakdown.label,
      filters: breakdown.filter === undefined ? [] : [breakdown.filter],
    }));
  const data = [...own, ...others];
  const split = data.filter(
    tab =>
      tab.filters.length !== 1 ||
      !isPinned(filters, tab.filters[0], params, reference)
  );
  return [
    ...(comparing ? [{ id: 'changes', label: 'What changed' }] : []),
    ...(comparing || split.length > 0 ? split : data),
    ...(records ? [{ id: 'records', label: 'Records' }] : []),
    { id: 'about', label: 'About' },
  ];
}

/** The tab to show: the one asked for, or the first. Links may still name the tabs of a
 * panel that cannot explore. */
function resolveTab(requested: string | undefined, tabs: readonly PanelTab[]) {
  if (requested === 'glossary' || requested === 'queries') return 'about';
  return tabs.find(({ id }) => id === requested)?.id ?? tabs[0]?.id ?? 'about';
}

function isDate(filters: FilterCollection, name: string | undefined) {
  return name !== undefined && filters[name]?.kind === 'dateTimeRange';
}

function isPinned(
  filters: FilterCollection,
  name: string | undefined,
  params: URLSearchParams,
  reference: Date | undefined
) {
  const filter = name === undefined ? undefined : filters[name];
  return !!filter && keepsOneMember(filter, params, reference);
}

/** Whether the date filter compares with an earlier period. */
function isComparing(filters: FilterCollection, params: URLSearchParams) {
  return Object.values(filters).some(
    filter =>
      filter.kind === 'dateTimeRange' &&
      filter.read(params).comparison !== undefined
  );
}

/** When the page's input resolved its relative ranges. */
function referenceOf(input: unknown): string | undefined {
  if (!isRecord(input)) return undefined;
  for (const value of Object.values(input))
    if (isRecord(value) && typeof value.reference === 'string')
      return value.reference;
  return undefined;
}

type Result = ViewResult<unknown, unknown>;
type ExploredSheetProps = Omit<ExplorePanelProps, 'tab'> & {
  own: Result;
  number: ReturnType<typeof loadNumber> | undefined;
  breakdowns: readonly LoadedBreakdown[];
  tabs: readonly PanelTab[];
  tab: string;
  scope: ExploreScope;
  steps: readonly ExploreStep[];
  /** How often a reader moved along the path, by drilling or going back a step. */
  moves: number;
};

function ExploredSheet({
  exploration,
  own,
  number,
  breakdowns,
  tabs,
  tab,
  onTabChange,
  scope,
  steps,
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
  const { view, shows, widget, records: readRecords } = exploration;
  const { useControls } = DeclaredView.definition(view).clientFilters;
  const { scopeControls, describeValue } = useControls();
  // Until the first step, the panel shows the page's data, whose status the page tracks.
  const differs = steps.length > 0;
  const showUpdating = useDelayedLoading(
    [own, number?.result, ...breakdowns.map(({ result }) => result)].some(
      result => result?.refreshing
    )
  );
  const source = exploredSource(view, own);
  const about = useAboutContent({ ...subject, queries: own.queries });

  const content = useRef<ComponentRef<'div'>>(null);
  const current = useRef<ComponentRef<'span'>>(null);
  // The row or step a reader picked may be gone, so focus moves to what it opened.
  useEffect(() => {
    if (moves === 0) return;
    // Tabs that a step brings back appear only after this commit.
    const frame = requestAnimationFrame(() => {
      const target =
        current.current ??
        content.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [moves]);

  const figure =
    shows.kind === 'figure' ? (
      <WidgetFrameContext value="body">{widget()}</WidgetFrameContext>
    ) : (
      number && (
        <div className="altertable-explore-figure">
          <h3>{number.definition.label}</h3>
          <WidgetFrameContext value="body">
            <MetricWidget metric={number.definition} reading={number.reading} />
          </WidgetFrameContext>
        </div>
      )
    );
  function data(result: Result, drawn: ReactNode) {
    return (
      <DataSectionBoundary
        result={result}
        loadingFallback={drawn}
        notice={differs ? 'inline' : 'none'}
      >
        {() => drawn}
      </DataSectionBoundary>
    );
  }
  function panel(id: string): ReactNode {
    switch (id) {
      case 'changes':
        return (
          number && (
            <WhatChanged
              metric={number.definition}
              reading={number.reading}
              settled={!number.result.refreshing}
              breakdowns={breakdowns.filter(({ compared }) => compared)}
            />
          )
        );
      case 'overview':
        return data(
          own,
          <WidgetFrameContext value="body">{widget()}</WidgetFrameContext>
        );
      case 'records': {
        const records = readRecords?.(source);
        return data(
          own,
          <>
            <p className="altertable-explore-note">{records?.scope}</p>
            {records?.content}
          </>
        );
      }
      case 'about':
        return (
          <div className="altertable-explore-about">
            {description && (
              <p className="altertable-explore-note">{description}</p>
            )}
            {about.glossary}
            {about.queries}
          </div>
        );
      default: {
        const breakdown = breakdowns.find(item => tabId(item) === id);
        return (
          breakdown &&
          data(
            breakdown.result,
            <BreakdownChart
              breakdown={breakdown}
              favorableDirection={number?.definition.favorableDirection}
            />
          )
        );
      }
    }
  }
  // A number with nothing to split it stands above its definition.
  const alone = shows.kind === 'figure' && tabs.length === 1;
  return (
    <ExploredSourceContext value={{ view, source }}>
      <DateFormattingContext value={{ timeZone: own.timeZone }}>
        <Sheet
          {...sheetProps}
          open={open}
          onOpenChange={onOpenChange}
          returnFocus={returnFocus}
          wide
          title={title}
          headerActions={
            differs ? (
              <WidgetStatusControl
                status={{ kind: showUpdating ? 'updating' : 'idle' }}
              />
            ) : (
              headerActions
            )
          }
          footer={
            differs || footer ? (
              <>
                {differs && (
                  <ExploreSteps
                    view={view}
                    scope={scope}
                    steps={steps}
                    describeValue={describeValue}
                    current={current}
                  />
                )}
                {footer}
              </>
            ) : undefined
          }
        >
          <div className="altertable-explore" ref={content}>
            <PanelFilters view={view} scopeControls={scopeControls} />
            <Tabs
              selectedKey={tab}
              onSelectionChange={key => onTabChange(String(key))}
            >
              <TabList aria-label="Explore by">
                {tabs.map(({ id, label }) => (
                  <Tab key={id} id={id}>
                    {label}
                  </Tab>
                ))}
              </TabList>
              <TabPanels>
                {tabs.map(({ id }) => (
                  <TabPanel key={id} id={id}>
                    <div className="altertable-explore-data">
                      {figure &&
                        (id !== 'about' || alone) &&
                        data(number?.result ?? own, figure)}
                      {panel(id)}
                    </div>
                  </TabPanel>
                ))}
              </TabPanels>
            </Tabs>
          </div>
        </Sheet>
      </DateFormattingContext>
    </ExploredSourceContext>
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

/** The steps the panel shows. The URL holds them, and its queries follow the URL in a
 * transition, so tabs change with them and never run a query for the previous step. */
function useShownSteps(scope: ExploreScope) {
  const [shown, setShown] = useState(() => shownSteps(scope));
  useEffect(() => {
    function sync() {
      startTransition(() => setShown(shownSteps(scope)));
    }
    // The URL may have changed between this render and the subscription.
    sync();
    return scope.subscribe(sync);
  }, [scope]);
  return shown;
}

function shownSteps(scope: ExploreScope) {
  return { steps: scope.steps(), params: scope.params() };
}

type ExploreStepsProps = Pick<FilterControls, 'describeValue'> & {
  view: DeclaredView<unknown, unknown>;
  scope: ExploreScope;
  steps: readonly ExploreStep[];
  current: RefObject<ComponentRef<'span'> | null>;
};

/** How the panel differs from the page: the steps taken, each of which goes back to it,
 * and a way to give them to the page. */
function ExploreSteps({
  view,
  scope,
  steps,
  describeValue,
  current,
}: ExploreStepsProps) {
  const { filters } = DeclaredView.definition(view);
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
