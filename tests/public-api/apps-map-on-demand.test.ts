import type { Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';
import { openSplitHost } from '@/tests/public-api/split-host';

const app = `
import { Visualization, VisualizationProvider } from '@altertable/data-app-visualization';
import { createRoot } from 'react-dom/client';

const rows = [
  { country: 'FR', visitors: 300 },
  { country: 'BR', visitors: 100 },
];
const spec = location.search === '?list'
  ? { type: 'ranked-list', id: 'country', label: 'country', value: 'visitors' }
  : { type: 'world-map', country: 'country', value: 'visitors', unit: 'visitors' };

createRoot(document.getElementById('root')).render(
  <VisualizationProvider
    mode={location.search === '?static' ? 'static' : 'interactive'}
    onReady={() => { document.documentElement.dataset.ready = 'true'; }}
  >
    <Visualization spec={spec} rows={rows} ariaLabel="Visitors" />
  </VisualizationProvider>
);
`;

function openHost(
  page: Page,
  search: string,
  answer?: () => Promise<'serve' | 'fail'>
) {
  return openSplitHost(page, { app, chunk: 'renderer', search, answer });
}

function isReady(page: Page) {
  return page.evaluate(() => document.documentElement.dataset.ready === 'true');
}

test('a page that draws another spec never loads the map', async ({ page }) => {
  const requests = await openHost(page, '?list');
  await expect.poll(() => isReady(page)).toBe(true);
  expect(requests).toEqual([]);
});

for (const search of ['', '?static'])
  test(`a capture waits for the map to load${search && ', in static mode'}`, async ({
    page,
  }) => {
    // Without a GPU, each frame of a page-wide map is slow enough to time out captures.
    await page.setViewportSize({ width: 360, height: 400 });
    const { promise, resolve } = Promise.withResolvers<'serve'>();
    const requests = await openHost(page, search, () => promise);
    const map = page.getByRole('figure', { name: 'Visitors' });
    await expect.poll(() => requests.length).toBe(1);
    const size = await map.boundingBox();
    // Fonts, sizes and frames settle well within this time.
    await page.waitForTimeout(500);
    expect(await isReady(page)).toBe(false);
    const before = await map.screenshot();

    resolve('serve');
    await expect.poll(() => isReady(page)).toBe(true);
    expect(await map.boundingBox()).toEqual(size);
    expect((await map.screenshot()).equals(before)).toBe(false);
  });

test('a map that cannot load lists its countries, and a capture goes on', async ({
  page,
}) => {
  await openHost(page, '?static', async () => 'fail');
  await expect.poll(() => isReady(page)).toBe(true);
  const list = page.getByRole('list', { name: 'Visitors' });
  expect(await list.getByText('France').count()).toBe(1);
  expect(await page.locator('canvas').count()).toBe(0);
});
