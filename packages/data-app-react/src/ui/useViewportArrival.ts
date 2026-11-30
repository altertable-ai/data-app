import { useCallback, useState } from 'react';

/** Start requests slightly before a section scrolls into view so it is ready on arrival. */
const PREFETCH_MARGIN = '200px 0px';

/** Whether the element was near the viewport when observation began or came near later. */
type Arrival = 'initial' | 'later';

/** Track whether an element has come within the prefetch margin of the viewport since
 * `occasion` last changed. The answer latches until then: a section that has loaded
 * keeps following its filters. */
export function useViewportArrival(
  occasion: unknown
): [
  ref: (element: Element | null) => (() => void) | undefined,
  arrival: Arrival | undefined,
] {
  const [latched, setLatched] = useState<{
    occasion: unknown;
    arrival: Arrival;
  } | null>(null);
  let arrival: Arrival | undefined;
  if (typeof IntersectionObserver === 'undefined') arrival = 'initial';
  else if (latched?.occasion === occasion) arrival = latched?.arrival;
  const hasArrived = arrival !== undefined;
  const ref = useCallback(
    (element: Element | null) => {
      if (!element || hasArrived) return;
      let arrival: Arrival = 'initial';
      const observer = new IntersectionObserver(
        entries => {
          if (entries.some(entry => entry.isIntersecting))
            setLatched({ occasion, arrival });
          arrival = 'later';
        },
        { rootMargin: PREFETCH_MARGIN }
      );
      observer.observe(element);
      return () => observer.disconnect();
    },
    [hasArrived, occasion]
  );
  return [ref, arrival];
}
