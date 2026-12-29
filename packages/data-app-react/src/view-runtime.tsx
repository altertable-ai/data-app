import { type DisclosedQuery } from '@altertable/data-app/contract';
import {
  assertAuthoring,
  type DataView,
  type DisplayedSnapshot,
  type FilterCollection,
} from '@altertable/data-app/internal';
import { createContext, type ReactNode } from 'react';

import { type WidgetTarget } from './content.ts';
import { type DataContext } from './ui/data-context.ts';
import { type EmptyContent } from './ui/presentation.ts';

export type ViewResult<Data, Input> = {
  dataContext: DataContext;
  timeZone?: string;
  view: DataView<Data, Input>;
  snapshot?: DisplayedSnapshot<Data, Input>;
  /** Retry the last load, which stays forced until a refresh of it succeeds. */
  refetch: () => unknown;
  cancel: () => unknown;
  refreshing: boolean;
  queries?: DisclosedQuery[];
  /** When the shown data was read from the lakehouse, as an ISO timestamp. */
  queriedAt?: string;
  /** When the shown relative date range was rounded down to share cached results,
   * the time it resolved from. It caps `queriedAt`. */
  roundedReference?: string;
  emptyFallback: EmptyContent;
};

export type ViewRequest = {
  /** Whether the view may send its request now. A disabled view keeps what it shows,
   * and applies a page refresh once enabled. */
  enabled: boolean;
  /** Leave this view's refresh out of the page's refresh state. */
  background?: boolean;
};

/** What the page needs to know about a view: its filters, and the client they belong to. */
export type DeclaredViewDefinition = {
  filters: FilterCollection;
  /** The filter that sets the reporting period. */
  dateFilter?: string;
  describeInput: (input: never) => string;
  clientFilters: ClientFilters;
};

/** The executor is private; declarations expose data composition, not subscription hooks. */
export class DeclaredView<Data, Input> {
  #definition: DeclaredViewDefinition;
  #useResult: (request: ViewRequest) => ViewResult<Data, Input>;
  constructor(
    definition: DeclaredViewDefinition,
    useResult: (request: ViewRequest) => ViewResult<Data, Input>
  ) {
    this.#definition = definition;
    this.#useResult = useResult;
  }
  static definition(view: DeclaredView<unknown, unknown>) {
    return view.#definition;
  }
  static useResult<View extends DeclaredView<unknown, unknown>>(
    view: View,
    request: ViewRequest
  ): DeclaredViewResult<View> {
    return view.#useResult(request) as DeclaredViewResult<View>;
  }
}

/** Distribute across declarations so each result keeps its own data and input together. */
type DeclaredViewResult<View> =
  View extends DeclaredView<infer Data, infer Input>
    ? ViewResult<Data, Input>
    : never;

export function useDeclaredResult<View extends DeclaredView<unknown, unknown>>(
  view: View,
  request: ViewRequest = { enabled: true }
): DeclaredViewResult<View> {
  return DeclaredView.useResult(view, request);
}

export type FilterControls = {
  /** The first declared search, which suggests filter values and marks table text. */
  searchName?: string;
  /** Applies a query to the first declared search, such as from a table cell. */
  setSearch?: (query: string) => void;
  /** Each scope filter's control by filter name, for a panel with its own scope. */
  scopeControls: ReadonlyMap<string, ReactNode>;
  /** Names a filter value for readers, with the option labels loaded so far. */
  describeValue: (name: string, value: unknown) => string;
  searchControls: ReactNode;
  filterControls: ReactNode;
};

/** Every filter one client's operations read, and the hook rendering their controls. */
export type ClientFilters = {
  filters: FilterCollection;
  widgets: ReadonlyMap<string, WidgetTarget>;
  useControls: () => FilterControls;
};

/** The views `<DataApp>` runs, so their sections reuse each view's own result. */
export const AppViewResultsContext = createContext<{
  primaryView: DeclaredView<unknown, unknown>;
  clientFilters: ClientFilters;
  results: ReadonlyMap<object, ViewResult<unknown, unknown>>;
} | null>(null);

/** `<DataApp>` renders the controls of its client's filters, so every view it shows
 * must come from the same `createDataHooks()` result. */
export function assertAppFilters(
  view: DeclaredView<unknown, unknown>,
  clientFilters: ClientFilters
) {
  assertAuthoring(
    DeclaredView.definition(view).clientFilters === clientFilters,
    'Views inside <DataApp> must come from the same createDataHooks() client, which owns their filter controls.'
  );
}
