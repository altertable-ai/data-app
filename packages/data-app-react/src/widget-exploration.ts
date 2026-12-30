import type { DataReading } from '@altertable/data-app/internal';
import { createContext, use, type ReactNode } from 'react';

import type { ViewSource } from './bindings.ts';
import type { DriverPart } from './drivers.ts';
import type { FilterScope } from './filter-scope.ts';
import { sourceOwner } from './source-owner.ts';
import type { InspectionRecords } from './ui/AboutData.tsx';
import type { MetricDefinition } from './ui/metric.ts';
import type { DeclaredView } from './view-runtime.tsx';

export type WidgetSplit = {
  label: string;
  parts: (
    source: ViewSource<never, never>,
    scope: FilterScope
  ) => readonly DriverPart[];
};

/** What a widget gives its Explore panel, so the panel can draw it again from its own result. */
export type WidgetExploration = {
  /** Finds the widget's panel from its rows. */
  id: string;
  view: DeclaredView<unknown, unknown>;
  /** What the widget can be in another widget's panel: a figure, or a breakdown by its
   * rows, with the filters those rows narrow. Text is neither. */
  shows:
    | {
        kind: 'figure';
        metric: MetricDefinition;
        values: (
          source: ViewSource<never, never>
        ) => DataReading<{ current: number; previous?: number | null }>;
      }
    | {
        kind: 'rows';
        filters: readonly string[];
        /** How the rows split a glossary term's number in both periods, if they do. */
        split: (term: string) => WidgetSplit | undefined;
      }
    | { kind: 'text' };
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
