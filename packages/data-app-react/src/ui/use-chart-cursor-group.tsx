import {
  createContext,
  useEffect,
  useId,
  useMemo,
  useSyncExternalStore,
} from 'react';

import { chartLinkStore, useChartLink, type ChartLink } from './chart-link.ts';

/** @deprecated Use `ChartLink`. Cursor groups are chart links, so old and new charts link together. */
export type ChartCursorGroup = ChartLink;

/** @deprecated Use `useChartLink()`, which also links series highlight and zoom. */
export function useChartCursorGroup(): ChartCursorGroup {
  return useChartLink();
}

function emptySubscribe() {
  return () => {};
}

/** A chart's handle on its cursor group. Stable for the chart's lifetime, so
 * publishing never re-renders the chart; peers subscribe with useLinkedCursorValue. */
export type LinkedChartCursor = {
  setTime: (time: number | undefined) => void;
  reset: () => void;
  subscribe: (listener: () => void) => () => void;
  /** The timestamp another chart in the group is hovering. */
  peerTime: () => number | undefined;
};

export const noLinkedChartCursor: LinkedChartCursor = {
  setTime: () => {},
  reset: () => {},
  subscribe: emptySubscribe,
  peerTime: () => undefined,
};

export function useLinkedChartCursor(
  group?: ChartCursorGroup
): LinkedChartCursor {
  const store = group == null ? undefined : chartLinkStore(group);
  const id = useId();
  const cursor = useMemo<LinkedChartCursor>(() => {
    if (!store) return noLinkedChartCursor;
    function reset() {
      if (store?.read().position?.source === id)
        store.update({ position: null });
    }
    return {
      setTime: time => {
        if (time != null && Number.isFinite(time))
          store.update({ position: { source: id, key: time } });
        else reset();
      },
      reset,
      subscribe: store.subscribe,
      peerTime: () => {
        const position = store.read().position;
        return position?.source !== id && typeof position?.key === 'number'
          ? position.key
          : undefined;
      },
    };
  }, [store, id]);
  useEffect(() => cursor.reset, [cursor]);
  return cursor;
}

/** Subscribes to a derived peer cursor value. Return a primitive so only the
 * marks whose value changes re-render while the pointer moves. */
export function useLinkedCursorValue<T>(
  cursor: LinkedChartCursor,
  select: (time: number | undefined) => T
): T {
  return useSyncExternalStore(
    cursor.subscribe,
    () => select(cursor.peerTime()),
    () => select(undefined)
  );
}

export const ChartCursorChartContext = createContext<{
  mouseHover: boolean;
  cursor: LinkedChartCursor;
} | null>(null);
