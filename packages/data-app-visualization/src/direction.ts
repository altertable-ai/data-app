import type { RefObject } from 'react';

/** Whether `element` sits in a right-to-left page or section. It reads the
 * nearest `dir`, since plots set the CSS `direction` for themselves. */
export function isRightToLeft(element: Element | null) {
  const section = element?.closest('[dir]') ?? document.documentElement;
  return getComputedStyle(section).direction === 'rtl';
}

/** Gives `popup`, drawn elsewhere in the page, the direction of what opened it. */
export function followDirection(
  popup: HTMLElement | null,
  opener: RefObject<Element | null>
) {
  if (popup) popup.dir = isRightToLeft(opener.current) ? 'rtl' : 'ltr';
}
