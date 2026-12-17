const SAMPLE_INDEX = 'data-atbl-internal-sample-index';

/** Marks the element of the sample at `index`. */
export function sampleProps(index: number) {
  return { [SAMPLE_INDEX]: index };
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
