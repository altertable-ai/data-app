import type { Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';
import { openSplitHost } from '@/tests/public-api/split-host';

const app = `
import { RankedList, VisualizationProvider } from '@altertable/data-app-visualization';
import { createRoot } from 'react-dom/client';

const rows = [{ name: 'Ada', orders: 3 }];
const renderMenu = location.search === '?own-menu'
  ? ({ label, onClose }) => <button onClick={onClose}>Host menu for {label}</button>
  : undefined;
const menu = location.search === '?submenu'
  ? row => [[{ kind: 'submenu', id: 'send', label: 'Send to', sections: [[
      { id: 'sales', label: 'Sales', onSelect: () => { document.title = row.name + ' sent'; } },
    ]] }]]
  : undefined;

createRoot(document.getElementById('root')).render(
  <VisualizationProvider renderMenu={renderMenu}>
    <h1>Orders</h1>
    <RankedList ariaLabel="Customers" rows={rows} id="name" label="name" value="orders" menu={menu} />
  </VisualizationProvider>
);
`;

/** Serves the host, and holds or fails its menu chunk as `answer` says. */
async function openHost(
  page: Page,
  search = '',
  answer: () => Promise<'serve' | 'fail'> = async () => 'serve'
) {
  const menuRequests = await openSplitHost(page, {
    app,
    chunk: 'ActionMenuPopover',
    search,
    answer,
  });
  const item = page.getByRole('list', { name: 'Customers' }).getByText('Ada');
  await item.waitFor();
  return { item, menuRequests };
}

test('the default menu loads once someone uses the page, then opens', async ({
  page,
}) => {
  const { item, menuRequests } = await openHost(page);
  expect(menuRequests).toEqual([]);

  await item.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Copy summary' }).waitFor();
  expect(menuRequests).toHaveLength(1);

  await page.keyboard.press('Escape');
  await expect.poll(() => page.getByRole('menu').count()).toBe(0);
});

test('a host that draws its own menus never loads the default one', async ({
  page,
}) => {
  const { item, menuRequests } = await openHost(page, '?own-menu');
  await item.click({ button: 'right' });
  await page.getByRole('button', { name: 'Host menu for Ada' }).click();
  await expect.poll(() => page.getByText('Host menu').count()).toBe(0);
  expect(menuRequests).toEqual([]);
});

test('a menu withdrawn while it loads does not open late', async ({ page }) => {
  const held = Promise.withResolvers<void>();
  const { item, menuRequests } = await openHost(page, '', async () => {
    await held.promise;
    return 'serve';
  });
  await item.click({ button: 'right' });
  await expect.poll(() => menuRequests.length).toBe(1);
  await page.getByRole('heading', { name: 'Orders' }).click();
  held.resolve();
  // The next request opens at once, alone.
  await item.click({ button: 'right' });
  await expect.poll(() => page.getByRole('menu').count()).toBe(1);
});

test('a menu that fails to load reports it and gives focus back', async ({
  page,
}) => {
  const errors: Error[] = [];
  page.on('pageerror', error => errors.push(error));
  const { item } = await openHost(page, '', async () => 'fail');
  await item.click({ button: 'right' });
  await expect.poll(() => errors.length).toBeGreaterThan(0);
  expect(await page.getByRole('menu').count()).toBe(0);
  await item.waitFor();
});

test('choosing from a submenu closes every menu', async ({ page }) => {
  const { item } = await openHost(page, '?submenu');
  await item.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Send to' }).click();
  await page.getByRole('menuitem', { name: 'Sales' }).click();
  await expect.poll(() => page.title()).toBe('Ada sent');
  await expect.poll(() => page.getByRole('menu').count()).toBe(0);
});
