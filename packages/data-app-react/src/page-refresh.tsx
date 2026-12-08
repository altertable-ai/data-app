import {
  notifyManager,
  useQueryClient,
  type FetchQueryOptions,
  type Query,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  use,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

type MarkedLoad = { status: 'marked' | 'loading' | 'loaded' };

/** One explicit refresh. Loads marked for it bypass the host's query cache until
 * one succeeds, whether they run now or when a reader needs them. */
export class PageRefresh {
  /** The time that relative date ranges resolve from. */
  readonly reference = new Date();
  #loads = new Map<string, MarkedLoad>();
  #foreground = new Set<string>();

  /** Mark a load once per refresh; true when it still needs to start. */
  mark(id: string, options?: { foreground: boolean }): boolean {
    if (options?.foreground) this.#foreground.add(id);
    if (!this.#loads.has(id)) this.#loads.set(id, { status: 'marked' });
    return this.isMarked(id);
  }

  isMarked(id: string): boolean {
    return this.#loads.get(id)?.status === 'marked';
  }

  isUnfinished(id: string): boolean {
    const load = this.#loads.get(id);
    return load !== undefined && load.status !== 'loaded';
  }

  /** Whether page actions report and cancel this load. */
  isForeground(id: string): boolean {
    return this.#foreground.has(id) && this.isUnfinished(id);
  }

  async load<Result>(
    id: string,
    run: (forceRefresh: boolean) => Promise<Result>
  ): Promise<Result> {
    if (!this.isUnfinished(id)) return run(false);
    const load: MarkedLoad = { status: 'loading' };
    this.#loads.set(id, load);
    try {
      const result = await run(true);
      load.status = 'loaded';
      return result;
    } catch (error) {
      // A request that replaced this one holds its own entry.
      load.status = 'marked';
      throw error;
    }
  }
}

const PageRefreshContext = createContext<{
  current?: PageRefresh;
  start: () => void;
}>({ start() {} });

type PageRefreshProviderProps = { children: ReactNode };

export function PageRefreshProvider({ children }: PageRefreshProviderProps) {
  const [current, setCurrent] = useState<PageRefresh>();
  const start = useCallback(() => setCurrent(new PageRefresh()), []);
  return (
    <PageRefreshContext value={{ current, start }}>
      {children}
    </PageRefreshContext>
  );
}

/** The latest explicit refresh, and the action that starts a new one. */
export function usePageRefresh() {
  return use(PageRefreshContext);
}

/** Start a marked load, replacing a running request that may use the host's cache.
 * Observers read its result and any error from the shared query state. */
export function startMarkedLoad<Result, Key extends QueryKey>(
  queryClient: QueryClient,
  options: FetchQueryOptions<Result, Error, Result, Key>
) {
  void queryClient.cancelQueries(
    { queryKey: options.queryKey, exact: true },
    { silent: true }
  );
  void queryClient.fetchQuery({ ...options, staleTime: 0 }).catch(() => {});
}

/** The refresh work that page actions report and cancel. */
export function useForegroundLoads() {
  const queryClient = useQueryClient();
  const { current } = usePageRefresh();
  const filters = {
    predicate(query: Query) {
      return current?.isForeground(query.queryHash) ?? false;
    },
  };
  const subscribe = useCallback(
    (listener: () => void) =>
      queryClient.getQueryCache().subscribe(notifyManager.batchCalls(listener)),
    [queryClient]
  );
  return {
    refreshing: useSyncExternalStore(
      subscribe,
      () => queryClient.isFetching(filters) > 0,
      () => false
    ),
    cancel() {
      return queryClient.cancelQueries(filters);
    },
  };
}
