import { useEffect, useState } from 'react';

/** How long the pointer rests on a region before the wheel scrolls it. */
const REST_MS = 200;
const WHEEL_LINE_HEIGHT = 24;

/** Keeps the page scrolling when the pointer passes over a region that scrolls
 * inside it. The wheel moves the region only once the pointer has rested on it,
 * or while it holds focus, and goes back to the page at either end. Touch,
 * keyboard, sideways, and zoom gestures stay with the browser. Returns the ref
 * of the region, which must keep `overscroll-behavior-y: auto`. */
export function useScrollGuard(enabled = true) {
  const [region, setRegion] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!enabled || !region) return;
    return guardScroll(region);
  }, [enabled, region]);
  return setRegion;
}

function guardScroll(region: HTMLElement) {
  let rested = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function rest() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      rested = true;
    }, REST_MS);
  }
  function leave() {
    clearTimeout(timer);
    rested = false;
  }
  function onWheel(event: WheelEvent) {
    if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY))
      return;
    const active =
      rested || region.contains(region.ownerDocument.activeElement);
    if (active && canScroll(region, event.deltaY)) return;
    // Scrolling the page brings the region under a still pointer, which is not
    // yet a rest.
    if (!rested) rest();
    const parent = scrollParent(region, event.deltaY);
    if (!parent) return;
    event.preventDefault();
    parent.scrollBy({
      top: wheelPixels(event, parent),
      behavior: 'instant',
    });
  }
  region.addEventListener('mouseenter', rest);
  region.addEventListener('mouseleave', leave);
  region.addEventListener('wheel', onWheel, { passive: false });
  return () => {
    clearTimeout(timer);
    region.removeEventListener('mouseenter', rest);
    region.removeEventListener('mouseleave', leave);
    region.removeEventListener('wheel', onWheel);
  };
}

/** The nearest ancestor that can still scroll that way, up to one that keeps
 * scrolling to itself, such as a sheet. */
function scrollParent(region: HTMLElement, deltaY: number): Element | null {
  const { body, scrollingElement } = region.ownerDocument;
  for (
    let parent = region.parentElement;
    parent && parent !== body;
    parent = parent.parentElement
  ) {
    const { overflowY, overscrollBehaviorY } = getComputedStyle(parent);
    if (overflowY !== 'auto' && overflowY !== 'scroll') continue;
    if (canScroll(parent, deltaY)) return parent;
    if (overscrollBehaviorY !== 'auto') return null;
  }
  return scrollingElement && canScroll(scrollingElement, deltaY)
    ? scrollingElement
    : null;
}

function canScroll(element: Element, deltaY: number) {
  return deltaY < 0
    ? element.scrollTop > 1
    : element.scrollTop + element.clientHeight < element.scrollHeight - 1;
}

function wheelPixels(event: WheelEvent, parent: Element) {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE)
    return event.deltaY * WHEEL_LINE_HEIGHT;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE)
    return event.deltaY * parent.clientHeight;
  return event.deltaY;
}
