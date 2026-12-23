import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('ranked lists read each row, filter on press, and open row menus', async ({
  page,
}) => {
  await page.goto('/charts');
  const list = page.getByRole('list', { name: 'Top pages' });
  // Each row reads as one sentence, with its columns named.
  await expect
    .poll(() => list.getByRole('button').allTextContents())
    .toEqual([
      '/, change +20%, Visitors 1,200, Filter by page ',
      '/pricing, change −25%, Visitors 300, Filter by page ',
    ]);
  // Rows past the limit wait behind a button.
  await page.getByRole('button', { name: 'Show 1 more' }).click();
  const docs = list.getByRole('button', { name: /^\/docs/ });
  await expect
    .poll(() => docs.textContent())
    .toBe('/docs, change New, Visitors 100, Filter by page ');
  // A press runs the primary action, and the row reads as chosen.
  await docs.click();
  await expect
    .poll(() => page.getByLabel('Opened').textContent())
    .toBe('filter /docs');
  await expect.poll(() => docs.getAttribute('aria-pressed')).toBe('true');
  // The context menu lists every action, and focus returns to the row after it.
  const pricing = list.getByRole('button', { name: /^\/pricing/ });
  await pricing.focus();
  await page.keyboard.press('Shift+F10');
  const menu = page.getByRole('menu', { name: '/pricing' });
  await expect
    .poll(() => menu.getByRole('menuitem').allTextContents())
    .toEqual([
      'Filter by page',
      'Set as funnel goal',
      'Copy “/pricing”',
      'Copy summary',
      'Copy dataAs a table',
    ]);
  await menu.getByRole('menuitem', { name: 'Set as funnel goal' }).click();
  await expect
    .poll(() => page.getByLabel('Opened').textContent())
    .toBe('goal /pricing');
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.textContent))
    .toBe('/pricing, change −25%, Visitors 300, Filter by page ');
});

test('ranked list rows without actions stay plain rows that offer copying', async ({
  page,
}) => {
  await page.goto('/charts');
  const list = page.getByRole('list', { name: 'Exits' });
  await expect
    .poll(() => list.getByRole('button').allTextContents())
    .toEqual(['/pricing, 40, Open page ']);
  await list.getByText('Left the site').click({ button: 'right' });
  await expect
    .poll(() =>
      page
        .getByRole('menu', { name: 'Left the site' })
        .getByRole('menuitem')
        .count()
    )
    .toBe(3);
});

test('pressing a row whose sole action is disabled opens its menu instead', async ({
  page,
}) => {
  await page.goto('/charts');
  const list = page.getByRole('list', { name: 'Archived pages' });
  await list.getByRole('button', { name: /^\/legacy/ }).click();
  const restore = page
    .getByRole('menu', { name: '/legacy' })
    .getByRole('menuitem', { name: 'Restore page' });
  await expect.poll(() => restore.getAttribute('aria-disabled')).toBe('true');
  await restore.click({ force: true });
  expect(await page.getByLabel('Opened').textContent()).toBe('none');
});

test('a row whose primary action is a link follows it on press', async ({
  page,
}) => {
  await page.goto('/charts');
  const list = page.getByRole('list', { name: 'Exits' });
  await list.getByRole('button', { name: /^\/pricing/ }).click();
  await expect
    .poll(() => page.evaluate(() => location.hash))
    .toBe('#exit-pricing');
});

test('a ranked list follows a changed limit', async ({ page }) => {
  await page.goto('/charts');
  const items = page
    .getByRole('list', { name: 'Growing list' })
    .getByRole('listitem');
  await expect.poll(() => items.count()).toBe(2);
  await page.getByRole('button', { name: 'Load visits' }).click();
  await expect.poll(() => items.count()).toBe(3);
});
