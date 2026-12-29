import { Button, AppIcon } from '@altertable/data-app-visualization/internal';
import { isRecord, type AppFilter } from '@altertable/data-app/internal';
import {
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useSyncExternalStore,
  type ComponentRef,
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
} from '../widget-exploration.ts';
import { InspectionSheet, type InspectionSheetProps } from './AboutData.tsx';
import { ControlBar } from './ControlBar.tsx';
import { DataSectionBoundary } from './DataSectionBoundary.tsx';
import { WidgetStatusControl } from './RequestHint.tsx';
import { searchParams, subscribeSearch } from './search.ts';
import { useDelayedLoading } from './useDelayedLoading.ts';
import { WidgetFrameContext } from './widget-frame.ts';

type ExplorePanelProps = InspectionSheetProps & {
  exploration: WidgetExploration;
};

/** A widget's panel with its own filters. It starts from the page's, runs the widget's
 * operation for the reader's changes, and leaves the page as it is. */
export function ExplorePanel({ exploration, ...props }: ExplorePanelProps) {
  const { view, input } = exploration;
  const [moves, countMove] = useReducer((count: number) => count + 1, 0);
  const pageTime = referenceOf(input);
  const scope = useMemo(() => {
    const explore = createExploreScope(DeclaredView.definition(view).filters);
    return {
      ...explore,
      // Counting from the page's time, the panel starts from the page's own result.
      reference: pageTime === undefined ? undefined : new Date(pageTime),
      narrow(changes: ExploreStep) {
        countMove();
        explore.narrow(changes);
      },
      truncate(count: number) {
        countMove();
        explore.truncate(count);
      },
    };
  }, [view, pageTime]);
  return (
    <FilterScopeContext value={scope}>
      <ExploredSheet
        {...props}
        exploration={exploration}
        scope={scope}
        moves={moves}
      />
    </FilterScopeContext>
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

type ExploredSheetProps = ExplorePanelProps & {
  scope: ExploreScope;
  /** How often a reader moved along the path, by drilling or going back a step. */
  moves: number;
};

function ExploredSheet({
  exploration,
  scope,
  moves,
  headerActions,
  ...props
}: ExploredSheetProps) {
  const { view, widget, records } = exploration;
  const result = useDeclaredResult(view, { enabled: props.open });
  const { snapshot } = result;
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
  const drawn = (
    <WidgetFrameContext value="body">{widget()}</WidgetFrameContext>
  );
  return (
    <ExploredSourceContext value={explored}>
      <DateFormattingContext value={{ timeZone: result.timeZone }}>
        <InspectionSheet
          {...props}
          records={records?.(source)}
          queries={result.queries}
          headerActions={
            own ? (
              <WidgetStatusControl
                status={{ kind: showUpdating ? 'updating' : 'idle' }}
              />
            ) : (
              headerActions
            )
          }
          scopeBar={<ExploreScopeBar view={view} scope={scope} moves={moves} />}
          visual={
            <DataSectionBoundary
              result={result}
              loadingFallback={drawn}
              notice={own ? 'inline' : 'none'}
            >
              {() => drawn}
            </DataSectionBoundary>
          }
        />
      </DateFormattingContext>
    </ExploredSourceContext>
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

type ExploreScopeBarProps = Pick<ExploredSheetProps, 'scope' | 'moves'> & {
  view: DeclaredView<unknown, unknown>;
};

function ExploreScopeBar({ view, scope, moves }: ExploreScopeBarProps) {
  const { clientFilters, filters } = DeclaredView.definition(view);
  const controls = clientFilters.useControls();
  const own = Object.keys(filters).flatMap(name => {
    const control = controls.scopeControls.get(name);
    return control ? [control] : [];
  });
  return (
    <div className="altertable-explore-scope">
      <div className="altertable-explore-position">
        <ExplorePath
          scope={scope}
          filters={filters}
          describeValue={controls.describeValue}
          moves={moves}
        />
        <ApplyToPage scope={scope} />
      </div>
      {own.length > 0 && (
        <ControlBar
          aria-label="Panel filters"
          className="altertable-explore-controls"
        >
          {own}
        </ControlBar>
      )}
    </div>
  );
}

type ExplorePathProps = Pick<FilterControls, 'describeValue'> &
  Pick<ExploredSheetProps, 'scope' | 'moves'> & {
    filters: Readonly<Record<string, unknown>>;
  };

/** The steps from the page's filters to what the panel shows; each one goes back to it. */
function ExplorePath({
  scope,
  filters,
  describeValue,
  moves,
}: ExplorePathProps) {
  const steps = useSteps(scope);
  const current = useRef<ComponentRef<'span'>>(null);
  // The row or mark a reader drilled into may be gone, so focus moves to what it opened.
  useEffect(() => {
    if (moves > 0) current.current?.focus({ preventScroll: true });
  }, [moves]);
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
    <nav aria-label="Exploration path">
      <ol className="altertable-explore-path">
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
    </nav>
  );
}

type ApplyToPageProps = { scope: ExploreScope };

function ApplyToPage({ scope }: ApplyToPageProps) {
  const steps = useSteps(scope);
  return (
    <Button
      size="compact"
      disabled={steps.length === 0}
      onClick={scope.applyToPage}
    >
      Apply to page
    </Button>
  );
}
