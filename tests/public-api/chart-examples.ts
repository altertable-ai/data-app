import type { Page } from 'playwright';
import { expect } from 'vitest';

/**
 * Opens `/chart-legends` with only the named examples. The full page renders
 * dozens of charts, which on a loaded CI runner can take longer than an action
 * timeout, so each test renders only the charts it uses.
 */
export async function openChartExamples(
  page: Page,
  names: readonly string[],
  { palette = false } = {}
) {
  const search = new URLSearchParams(names.map(name => ['example', name]));
  if (palette) search.set('palette', '');
  await page.goto(`/chart-legends?${search}`);
  // An unknown name renders nothing, so name the examples instead of timing out later.
  await expect
    .poll(
      () =>
        page
          .getByRole('region', { name: / basic example$/ })
          .evaluateAll(regions =>
            regions.map(region =>
              region.getAttribute('aria-label')!.replace(/ basic example$/, '')
            )
          ),
      { message: `/chart-legends renders ${names.join(', ')}` }
    )
    .toEqual(expect.arrayContaining([...names]));
}

/** The drawing of the chart named `name`: its axes, marks, and labels. */
export function plotOf(page: Page, name: string) {
  return page
    .getByRole('figure', { name, exact: true })
    .locator('svg.altertable-chart-svg');
}
