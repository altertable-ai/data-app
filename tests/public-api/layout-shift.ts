import type { Page } from 'playwright';

type LayoutShift = { value: number; sources: string[] };

/**
 * Records the page's layout shifts from navigation on, as Chromium reports them
 * for Cumulative Layout Shift. Shifts right after user input are excluded,
 * because readers expect the page to respond to what they did.
 * Call before `page.goto`.
 */
export async function recordLayoutShifts(page: Page) {
  await page.addInitScript(() => {
    const shifts: LayoutShift[] = [];
    Object.assign(window, { layoutShifts: shifts });
    type Entry = PerformanceEntry & {
      value: number;
      hadRecentInput: boolean;
      sources?: { node?: Node | null }[];
    };
    new PerformanceObserver(list => {
      for (const entry of list.getEntries() as Entry[]) {
        if (entry.hadRecentInput) continue;
        shifts.push({
          value: entry.value,
          sources: (entry.sources ?? []).map(({ node }) =>
            node instanceof Element
              ? `<${node.localName} class="${node.className}">`
              : (node?.nodeName ?? 'unknown')
          ),
        });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });

  return {
    /** The total shift score so far, and what moved, for assertion messages. */
    async read() {
      const shifts = await page.evaluate(
        () =>
          (window as unknown as { layoutShifts: LayoutShift[] }).layoutShifts
      );
      return {
        score: shifts.reduce((total, shift) => total + shift.value, 0),
        moved: [...new Set(shifts.flatMap(shift => shift.sources))],
      };
    },
  };
}
