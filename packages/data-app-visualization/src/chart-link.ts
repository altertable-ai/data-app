import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react';

import type { ChartXValue } from './chart-keys.ts';

/** A place on linked charts: a time or a category, and what points at it. */
type ChartLinkPosition = { source: string; key: number | string };

type ChartLinkState = {
  /** Where a reader is looking, or else where the app rests the link. */
  position: ChartLinkPosition | null;
  /** The series the reader points at, highlighted wherever its ID appears. */
  series: string | null;
  /** The time window readers zoomed to, applied to every linked time chart. */
  zoom: readonly [number, number] | null;
};

const linkBrand: unique symbol = Symbol('ChartLink');

/** Charts that move together. Create with `useChartLink` and pass to each chart's `link`. */
export type ChartLink = { readonly [linkBrand]: true };

export type ChartLinkStore = {
  read: () => ChartLinkState;
  subscribe: (listener: () => void) => () => void;
  update: (change: Partial<ChartLinkState>) => void;
  /** Where the link points while no reader does. */
  rest: (key: number | string | null) => void;
};

const idleLink: ChartLinkState = { position: null, series: null, zoom: null };

const stores = new WeakMap<ChartLink, ChartLinkStore>();

export function chartLinkStore(link: ChartLink): ChartLinkStore | undefined {
  return stores.get(link);
}

function createChartLink(): ChartLink {
  let state: ChartLinkState = idleLink;
  let pointed: ChartLinkPosition | null = null;
  let resting: ChartLinkPosition | null = null;
  const listeners = new Set<() => void>();
  const link: ChartLink = { [linkBrand]: true };
  function set(next: ChartLinkState) {
    if (
      next.position?.key === state.position?.key &&
      next.position?.source === state.position?.source &&
      next.series === state.series &&
      next.zoom === state.zoom
    )
      return;
    state = next;
    for (const listener of listeners) listener();
  }
  stores.set(link, {
    read: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update(change) {
      if (change.position !== undefined) pointed = change.position;
      set({ ...state, ...change, position: pointed ?? resting });
    },
    rest(key) {
      resting = key === null ? null : { source: 'app', key };
      set({ ...state, position: pointed ?? resting });
    },
  });
  return link;
}

export type ChartLinkOptions = {
  /** Where the link points while no reader does, such as at each frame of a
   * replay. On a time axis, pass a `Date` or epoch milliseconds: a string
   * names a category, even one that reads as a date. */
  resting?: ChartXValue | null;
};

/**
 * A link for charts that move together. Pass it to each chart's `link` prop:
 * pointing at a time or category in one chart marks it in all of them,
 * hovering a series highlights it wherever it appears, and zooming a time
 * chart zooms the others.
 * @example
 * const link = useChartLink();
 * <Chart link={link} rows={traffic} x={row => row.hour} series={[requests]} ariaLabel="Requests" />
 * <Chart link={link} rows={latency} x={row => row.hour} series={[p95]} ariaLabel="Latency" />
 */
export function useChartLink({
  resting = null,
}: ChartLinkOptions = {}): ChartLink {
  const [link] = useState(createChartLink);
  const key = resting instanceof Date ? resting.getTime() : resting;
  useLayoutEffect(() => chartLinkStore(link)?.rest(key), [link, key]);
  return link;
}

/**
 * Where a link points: a category, a number, or a time in epoch milliseconds,
 * or `null`. Use it to show the moment under the pointer elsewhere on the page.
 * @example
 * const time = useChartLink();
 * const pointed = useChartLinkPosition(time);
 * const hour = hours.find(({ start }) => start.getTime() === pointed);
 */
export function useChartLinkPosition(link: ChartLink): number | string | null {
  return useLinkState(chartLinkStore(link)).position?.key ?? null;
}

/** What a link's charts share now; nothing without a link. */
export function useLinkState(store: ChartLinkStore | undefined) {
  return useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => store?.read() ?? idleLink,
    () => idleLink
  );
}
function noSubscribe() {
  return () => {};
}

/** Points a link from one chart, and lets go as the chart unmounts. With `has`,
 * it also lets go of a mark that is no longer drawn, such as a sample or row:
 * the browser sends no leave or blur when what was pointed at is removed. */
export function usePointLink(
  store: ChartLinkStore | undefined,
  has?: (key: number | string) => boolean
) {
  const source = useId();
  const point = useCallback(
    (key: number | string | null) => {
      if (key !== null) store?.update({ position: { source, key } });
      // Another chart may have taken over since.
      else if (store?.read().position?.source === source)
        store.update({ position: null });
    },
    [store, source]
  );
  useEffect(() => () => point(null), [point]);
  const { position } = useLinkState(store);
  const isGone =
    position?.source === source && has !== undefined && !has(position.key);
  useEffect(() => {
    if (isGone) point(null);
  }, [isGone, point]);
  return { source, point };
}
