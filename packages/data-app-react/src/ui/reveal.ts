/** Room for part of the next item, which shows that the list goes on. */
const NEIGHBOR = 48;

/** Scrolls only this element to show an item; scrollIntoView could also move the page. */
export function revealItem(scroller: Element, item: Element) {
  const box = item.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  scroller.scrollBy({
    left: distanceInto(box.left, box.right, view.left, view.right),
    top: distanceInto(box.top, box.bottom, view.top, view.bottom),
  });
}

function distanceInto(
  start: number,
  end: number,
  viewStart: number,
  viewEnd: number
) {
  if (start < viewStart) return start - viewStart - NEIGHBOR;
  if (end > viewEnd) return end - viewEnd + NEIGHBOR;
  return 0;
}
