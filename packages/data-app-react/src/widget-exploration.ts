import type { DataReading } from '@altertable/data-app/internal';
import { createContext, use, type ReactNode } from 'react';

import type { ViewSource } from './bindings.ts';
import type { AnyMetric, ExploreBinding } from './explore-bindings.ts';
import { ownedSource, sourceOwner } from './source-owner.ts';
import type { InspectionRecords } from './ui/AboutData.tsx';
import { DeclaredView, type ViewResult } from './view-runtime.tsx';

/** What a widget gives its Explore panel, so the panel can draw it again from its own result. */
export type WidgetExploration = {
  /** Tells apart widgets that show the same dataset. */
  widgetId: string;
  view: DeclaredView<unknown, unknown>;
  /** A figure stands above every tab. Other content leads the Breakdown tab, unless its
   * rows are all of one member of a filter. */
  shows:
    | { kind: 'figure'; metric: AnyMetric }
    | { kind: 'content'; filters: readonly string[] };
  /** What `<DataApp>` lets people explore. */
  explore: readonly ExploreBinding[];
  /** The dataset a widget shows, which stands in for its breakdown. */
  binding?: string;
  /** The input whose data the page shows. */
  input?: unknown;
  /** The widget again. In the panel it reads the panel's result instead of the page's.
   * `initialView` starts a widget with several views on the one the page shows. */
  widget: (initialView?: string) => ReactNode;
  records?: (source: ViewSource<never, never>) => InspectionRecords | undefined;
};

/** Set by a bound widget for its own title, which opens the panel. */
export const WidgetExplorationContext = createContext<WidgetExploration | null>(
  null
);

export type ExploredSource = ViewSource<never, never> & {
  scope: DataReading<string>;
};

/** The panel's result, for the view it explores. */
export const ExploredSourceContext = createContext<{
  view: object;
  source: ExploredSource;
} | null>(null);

/** What a binding shows: the panel's result inside an Explore panel, whatever the
 * widget's author passed from the page. */
export function useDisplayed() {
  const explored = use(ExploredSourceContext);
  function belongs(value: object) {
    return !!explored && sourceOwner(value) === explored.view;
  }
  return {
    source<Data, Input>(
      source: ViewSource<Data, Input>
    ): ViewSource<Data, Input> {
      return explored && belongs(source) ? explored.source : source;
    },
    scope(scope: DataReading<string>): DataReading<string> {
      return explored && belongs(scope) ? explored.source.scope : scope;
    },
  };
}

/** A view's displayed result as its bindings read it. */
export function exploredSource(
  view: DeclaredView<unknown, unknown>,
  { snapshot }: ViewResult<unknown, unknown>
): ExploredSource {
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
}
