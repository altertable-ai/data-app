import { type Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

type ClippedRing = { control: string; clippedBy: string; edges: string[] };

/** Reports the focused control when a clipping ancestor cuts its focus outline. */
function clippedFocusRing(page: Page) {
  return page.evaluate((): ClippedRing | null => {
    const focused = document.activeElement;
    if (!(focused instanceof HTMLElement)) return null;
    function hasRing(element: Element) {
      const style = getComputedStyle(element);
      return (
        style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0
      );
    }
    // A visually hidden input lends its ring to the control that wraps it.
    let hidden = false;
    for (
      let node: Element | null = focused;
      node && !hidden;
      node = node.parentElement
    )
      // Wrappers with `display: contents` have no box of their own.
      hidden =
        getComputedStyle(node).display !== 'contents' &&
        node.getBoundingClientRect().width <= 1;
    const control =
      hasRing(focused) && !hidden
        ? focused
        : focused.parentElement?.closest('[data-atbl-focus]');
    if (!control || !hasRing(control)) return null;
    const style = getComputedStyle(control);
    const extent =
      parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
    const ring = control.getBoundingClientRect();
    const outer = {
      left: ring.left - extent,
      top: ring.top - extent,
      right: ring.right + extent,
      bottom: ring.bottom + extent,
    };
    const corners = [
      ['Top', 'Left', -1, -1],
      ['Top', 'Right', 1, -1],
      ['Bottom', 'Left', -1, 1],
      ['Bottom', 'Right', 1, 1],
    ] as const;
    function name(element: Element) {
      return (
        element.getAttribute('aria-label') ??
        (element.textContent?.trim() || element.className.toString())
      );
    }

    for (
      let ancestor = control.parentElement;
      ancestor && ancestor !== document.body;
      ancestor = ancestor.parentElement
    ) {
      const clip = getComputedStyle(ancestor);
      const clipsX = clip.overflowX !== 'visible';
      const clipsY = clip.overflowY !== 'visible';
      if (!clipsX && !clipsY) continue;
      const box = ancestor.getBoundingClientRect();
      const inner = {
        left: box.left + parseFloat(clip.borderLeftWidth),
        top: box.top + parseFloat(clip.borderTopWidth),
        right: box.right - parseFloat(clip.borderRightWidth),
        bottom: box.bottom - parseFloat(clip.borderBottomWidth),
      };
      const edges: string[] = [];
      if (clipsX && outer.left < inner.left - 0.25) edges.push('left');
      if (clipsX && outer.right > inner.right + 0.25) edges.push('right');
      if (clipsY && outer.top < inner.top - 0.25) edges.push('top');
      if (clipsY && outer.bottom > inner.bottom + 0.25) edges.push('bottom');

      // A rounded clip also cuts a ring corner that bulges past its curve.
      for (const [vertical, horizontal, sx, sy] of edges.length
        ? []
        : corners) {
        const radius =
          parseFloat(clip[`border${vertical}${horizontal}Radius`]) -
          parseFloat(clip[`border${horizontal}Width`]);
        if (radius <= 0) continue;
        const ringRadius = Math.max(
          0,
          parseFloat(style[`border${vertical}${horizontal}Radius`]) + extent
        );
        const inset = ringRadius * (1 - Math.SQRT1_2);
        const x = sx < 0 ? outer.left + inset : outer.right - inset;
        const y = sy < 0 ? outer.top + inset : outer.bottom - inset;
        const cx = sx < 0 ? inner.left + radius : inner.right - radius;
        const cy = sy < 0 ? inner.top + radius : inner.bottom - radius;
        const inCorner = (x - cx) * sx > 0 && (y - cy) * sy > 0;
        if (inCorner && Math.hypot(x - cx, y - cy) > radius + 0.5)
          edges.push(`${vertical} ${horizontal} corner`.toLowerCase());
      }
      if (edges.length)
        return { control: name(control), clippedBy: name(ancestor), edges };
    }
    return null;
  });
}

/** Tabs through a page and collects every clipped ring along the way. */
async function tabThrough(page: Page) {
  const clipped: ClippedRing[] = [];
  // Track elements, not markup: sibling controls can share their opening HTML.
  const seen = await page.evaluateHandle(() => new WeakSet<Element>());
  let visited = 0;
  for (let step = 0; step < 30; step++) {
    await page.keyboard.press('Tab');
    const repeated = await seen.evaluate(set => {
      const focused = document.activeElement;
      if (!focused || set.has(focused)) return true;
      set.add(focused);
      return false;
    });
    if (repeated) break;
    visited++;
    const ring = await clippedFocusRing(page);
    if (ring) clipped.push(ring);
  }
  return { clipped, visited };
}

test('keyboard focus rings stay whole inside scrolling and rounded containers', async ({
  page,
}) => {
  await page.goto('/focus-rings');
  await expect
    .poll(() => page.getByRole('tab', { name: 'Summary' }).count())
    .toBe(1);
  const focusRings = await tabThrough(page);
  expect(focusRings.visited).toBeGreaterThan(6);
  expect(focusRings.clipped).toEqual([]);

  // Outer table headers reach past the table's edges.
  await page.goto('/data-table');
  // The header, 12 rows, and the totals.
  await expect.poll(() => page.getByRole('row').count()).toBe(14);
  const table = await tabThrough(page);
  expect(table.visited).toBeGreaterThan(5);
  expect(table.clipped).toEqual([]);
});
