import type { Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

function table(page: Page) {
  return page.getByRole('table');
}
async function rowHeaders(page: Page) {
  return table(page).getByRole('rowheader').allInnerTexts();
}
async function bodyRowCount(page: Page) {
  return (await table(page).getByRole('row').count()) - 1;
}
function columnMenu(page: Page, column: string) {
  return page.getByRole('columnheader', { name: column }).getByRole('button');
}
async function chooseColumnAction(page: Page, column: string, action: string) {
  await columnMenu(page, column).click();
  await page
    .getByRole('menu', { name: column })
    .getByRole('menuitem', { name: action })
    .click();
}
async function openFilter(page: Page, column: string) {
  await columnMenu(page, column).click();
  await page
    .getByRole('menu', { name: column })
    .getByRole('menuitem', { name: /^(Edit filter|Filter)…$/ })
    .click();
  return page.getByRole('dialog', { name: `Filter ${column}` });
}

test('column menus sort rows and clear the sort', async ({ page }) => {
  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  const seats = page.getByRole('columnheader', { name: 'Seats' });

  await columnMenu(page, 'Seats').click();
  await expect.poll(() => page.getByRole('menuitem').count()).toBe(3);
  const menu = page.getByRole('menu', { name: 'Seats' });
  expect(await menu.getByRole('menuitem').allInnerTexts()).toEqual([
    'Sort smallest first',
    'Sort largest first',
    'Filter…',
  ]);
  await menu.getByRole('menuitem', { name: 'Sort largest first' }).click();
  expect(await seats.getAttribute('aria-sort')).toBe('descending');
  // Missing plans would stay last either way.
  expect((await rowHeaders(page)).slice(0, 2)).toEqual([
    'Account 9',
    'Account 6',
  ]);
  expect(
    await columnMenu(page, 'Seats').evaluate(
      element => element === document.activeElement
    )
  ).toBe(true);

  await chooseColumnAction(page, 'Seats', 'Sort smallest first');
  expect(await seats.getAttribute('aria-sort')).toBe('ascending');
  expect((await rowHeaders(page))[0]).toBe('Account 1');
  await chooseColumnAction(page, 'Seats', 'Clear sort');
  expect(await seats.getAttribute('aria-sort')).toBeNull();
  expect((await rowHeaders(page)).slice(0, 3)).toEqual([
    'Account 1',
    'Account 2',
    'Account 3',
  ]);

  // Text compares embedded numbers numerically; one column sorts at a time.
  await chooseColumnAction(page, 'Seats', 'Sort largest first');
  await chooseColumnAction(page, 'Name', 'Sort Z to A');
  expect(
    await page
      .getByRole('columnheader', { name: 'Name' })
      .getAttribute('aria-sort')
  ).toBe('descending');
  expect((await rowHeaders(page)).slice(0, 2)).toEqual([
    'Account 12',
    'Account 11',
  ]);
  expect(await seats.getAttribute('aria-sort')).toBeNull();
});

test('value, range, and day filters narrow rows and show removable chips', async ({
  page,
}) => {
  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);

  const plan = await openFilter(page, 'Plan');
  const options = plan.getByRole('option');
  expect(await options.allInnerTexts()).toEqual([
    expect.stringContaining('Growth'),
    expect.stringContaining('Starter'),
    expect.stringContaining('Enterprise'),
    expect.stringContaining('(Empty)'),
  ]);
  await plan.getByRole('searchbox').fill('gro');
  expect(await options.count()).toBe(1);
  await plan.getByRole('option', { name: /Growth/ }).click();
  await page.keyboard.press('Escape');
  await expect.poll(() => bodyRowCount(page)).toBe(4);
  const chips = page.getByRole('list', { name: 'Column filters' });
  expect(await chips.innerText()).toContain('Plan Growth');
  expect(await columnMenu(page, 'Plan').getAttribute('aria-label')).toBe(
    'Plan, filtered'
  );

  const seats = await openFilter(page, 'Seats');
  await seats.getByRole('textbox', { name: 'Minimum' }).fill('50');
  await seats.getByRole('textbox', { name: 'Minimum' }).press('Tab');
  await page.keyboard.press('Escape');
  await expect.poll(() => bodyRowCount(page)).toBe(2);
  expect(await rowHeaders(page)).toEqual(['Account 8', 'Account 11']);
  expect(await chips.innerText()).toContain('Seats ≥ 50');

  await page.getByRole('button', { name: 'Remove Plan filter' }).click();
  await expect.poll(() => bodyRowCount(page)).toBe(5);
  await page.getByRole('button', { name: 'Remove Seats filter' }).click();
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  expect(await chips.count()).toBe(0);

  // Missing values have their own option.
  await (
    await openFilter(page, 'Plan')
  )
    .getByRole('option', { name: /\(Empty\)/ })
    .click();
  await page.keyboard.press('Escape');
  await expect.poll(() => rowHeaders(page)).toEqual(['Account 7']);
  await page.getByRole('button', { name: 'Remove Plan filter' }).click();

  // The calendar opens on the column's latest day and ends there.
  const signedUp = await openFilter(page, 'Signed up');
  expect(
    await signedUp
      .getByRole('button', { name: /September 19, 2026/ })
      .isDisabled()
  ).toBe(true);
  await signedUp.getByRole('button', { name: /September 1, 2026/ }).click();
  await signedUp.getByRole('button', { name: /September 18, 2026/ }).click();
  await page.keyboard.press('Escape');
  await expect.poll(() => rowHeaders(page)).toEqual(['Account 9']);
  // One year for a range within it.
  expect(await chips.innerText()).toMatch(/Signed up Sep 1\s–\s18, 2026/);
});

test('filters with no matching rows offer to clear them', async ({ page }) => {
  await page.goto('/data-table');
  await (
    await openFilter(page, 'Plan')
  )
    .getByRole('option', { name: /Growth/ })
    .click();
  await page.keyboard.press('Escape');
  const seats = await openFilter(page, 'Seats');
  await seats.getByRole('textbox', { name: 'Minimum' }).fill('90');
  await seats.getByRole('textbox', { name: 'Minimum' }).press('Tab');
  await page.keyboard.press('Escape');
  await expect
    .poll(() => page.getByText('No matching results', { exact: true }).count())
    .toBe(1);
  expect(await page.getByRole('button', { name: 'Clear all' }).count()).toBe(1);
  await table(page).getByRole('button', { name: 'Clear filters' }).click();
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  expect(
    await table(page).evaluate(element => element === document.activeElement)
  ).toBe(true);
});

test('sorting applies across pages and returns to the first page', async ({
  page,
}) => {
  await page.goto('/data-table?paged&rows=30');
  await page.getByRole('button', { name: 'Next page' }).click();
  expect(await page.getByText('Page 2 of 3').count()).toBe(1);
  await chooseColumnAction(page, 'Seats', 'Sort largest first');
  expect(await page.getByText('Page 1 of 3').count()).toBe(1);
  expect((await rowHeaders(page))[0]).toBe('Account 20');
});

test('controlled sort reports changes to the app', async ({ page }) => {
  await page.goto('/data-table?controlled');
  const state = page.getByRole('status', { name: 'Sort state' });
  await expect.poll(() => state.innerText()).toBe('none');
  await chooseColumnAction(page, 'ARR', 'Sort largest first');
  await expect.poll(() => state.innerText()).toBe('arr descending');
  expect(
    await page
      .getByRole('columnheader', { name: 'ARR' })
      .getAttribute('aria-sort')
  ).toBe('descending');
});

test('long unpaginated tables render a window of rows under a sticky header', async ({
  page,
}) => {
  await page.goto('/data-table?rows=1000');
  await expect
    .poll(() => table(page).getAttribute('aria-rowcount'))
    .toBe('1001');
  const rendered = await bodyRowCount(page);
  expect(rendered).toBeGreaterThan(10);
  expect(rendered).toBeLessThan(200);
  const scroller = page.locator('.altertable-data-table-scroll');
  await scroller.evaluate(element => {
    element.scrollTop = element.scrollHeight;
  });
  await expect
    .poll(() => rowHeaders(page).then(rows => rows.at(-1)))
    .toBe('Account 1000');
  const header = page.getByRole('columnheader', { name: 'Name' });
  const [headerTop, scrollerTop] = await Promise.all([
    header.evaluate(element => element.getBoundingClientRect().top),
    scroller.evaluate(element => element.getBoundingClientRect().top),
  ]);
  expect(Math.abs(headerTop - scrollerTop)).toBeLessThan(2);

  // Sorting reorders every row, not only the rendered ones.
  await chooseColumnAction(page, 'Name', 'Sort Z to A');
  await scroller.evaluate(element => {
    element.scrollTop = 0;
  });
  await expect
    .poll(() => rowHeaders(page).then(rows => rows[0]))
    .toBe('Account 1000');
});
