import { useState, useSyncExternalStore } from 'react';

/** Where a reader is looking in a linked chart: a time or a category. */
type ChartLinkPosition = { source: string; key: number | string };

type ChartLinkState = {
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
};

const stores = new WeakMap<ChartLink, ChartLinkStore>();

export function chartLinkStore(link: ChartLink): ChartLinkStore | undefined {
  return stores.get(link);
}

function createChartLink(): ChartLink {
  let state = idleLink;
  const listeners = new Set<() => void>();
  const link: ChartLink = { [linkBrand]: true };
  stores.set(link, {
    read: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update(change) {
      const next = { ...state, ...change };
      if (
        next.position?.key === state.position?.key &&
        next.position?.source === state.position?.source &&
        next.series === state.series &&
        next.zoom === state.zoom
      )
        return;
      state = next;
      for (const listener of listeners) listener();
    },
  });
  return link;
}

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
export function useChartLink(): ChartLink {
  const [link] = useState(createChartLink);
  return link;
}

/** Where readers are looking in linked charts, or nowhere without a link. */
export function useLinkState(store: ChartLinkStore | undefined) {
  return useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => store?.read() ?? idleLink,
    () => idleLink
  );
}
const idleLink: ChartLinkState = { position: null, series: null, zoom: null };
function noSubscribe() {
  return () => {};
}
