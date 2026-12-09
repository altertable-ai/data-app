import {
  useLayoutEffect,
  useMemo,
  useState,
  type ComponentRef,
  type FocusEvent,
  type RefObject,
} from 'react';

/** Long series render sample controls only near the visible scroll window. */
export const VIRTUALIZE_AFTER_SAMPLES = 200;

export type SampleRange = { start: number; end: number };

/**
 * The samples within one viewport of the visible scroll window, measured before
 * paint. Samples share the width of the scrollport's first child equally.
 */
export function useVisibleSamples(
  scrollport: RefObject<ComponentRef<'div'> | null>,
  count: number
): SampleRange {
  const enabled = count > VIRTUALIZE_AFTER_SAMPLES;
  // Long series render no samples until measured, which happens before paint.
  const [range, setRange] = useState<SampleRange>({ start: count, end: count });
  useLayoutEffect(() => {
    const scrollElement = scrollport.current;
    const plotElement = scrollElement?.firstElementChild;
    if (!enabled || !scrollElement || !plotElement) return;
    // Hoisted callbacks below do not see narrowing, so keep the narrowed values.
    const element = scrollElement;
    const plot = plotElement;
    let frame = 0;
    function measure() {
      frame = 0;
      const sample = plot.getBoundingClientRect().width / count;
      if (!sample) return;
      const overscan = Math.ceil(element.clientWidth / sample);
      const first = Math.floor(element.scrollLeft / sample) - overscan;
      const last =
        Math.ceil((element.scrollLeft + element.clientWidth) / sample) +
        overscan;
      const next = { start: Math.max(0, first), end: Math.min(count, last) };
      setRange(current =>
        current.start === next.start && current.end === next.end
          ? current
          : next
      );
    }
    function schedule() {
      frame ||= requestAnimationFrame(measure);
    }
    measure();
    element.addEventListener('scroll', schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('scroll', schedule);
      observer.disconnect();
    };
  }, [scrollport, count, enabled]);
  const start = enabled ? Math.min(range.start, count) : 0;
  const end = enabled ? Math.min(range.end, count) : count;
  // A stable range keeps memoized sample lists from rendering on every hover.
  return useMemo(() => ({ start, end }), [start, end]);
}

const SAMPLE_INDEX = 'data-atbl-internal-sample-index';

/** Identifies the element of the sample at `index`. */
export function sampleProps(index: number) {
  return { [SAMPLE_INDEX]: index };
}

/**
 * The samples to render: the visible range, widened to keep a focused sample
 * mounted when the window scrolls away from it. Spread `sampleProps(index)` on
 * each sample and `focusEvents` on their container.
 */
export function useRenderedSamples(range: SampleRange) {
  const [focused, setFocused] = useState<number>();
  return {
    start: Math.min(range.start, focused ?? range.start),
    end: Math.max(range.end, focused == null ? 0 : focused + 1),
    sampleProps,
    focusEvents: {
      onFocusCapture(event: FocusEvent) {
        const index = (event.target as Element)
          .closest(`[${SAMPLE_INDEX}]`)
          ?.getAttribute(SAMPLE_INDEX);
        setFocused(index == null ? undefined : Number(index));
      },
      onBlurCapture(event: FocusEvent) {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(undefined);
      },
    },
  };
}

/** The rendered sample at `index`, if any. */
export function sampleElement(container: Element | null, index: number) {
  return container?.querySelector(`[${SAMPLE_INDEX}="${index}"]`) ?? null;
}

/** The index of the sample whose `part` (a selector) contains `target`. */
export function sampleAt(target: EventTarget | null, part: string) {
  const index =
    target instanceof Element
      ? target
          .closest(part)
          ?.closest(`[${SAMPLE_INDEX}]`)
          ?.getAttribute(SAMPLE_INDEX)
      : null;
  return index == null ? undefined : Number(index);
}

type SampleSpacerProps = {
  count: number;
  /** The minimum width of one sample. */
  minWidth: number;
};

/** Holds the width of samples outside the rendered window. */
export function SampleSpacer({ count, minWidth }: SampleSpacerProps) {
  return count > 0 ? (
    <div
      aria-hidden="true"
      style={{ flex: `${count} ${count} 0%`, minWidth: count * minWidth }}
    />
  ) : null;
}
