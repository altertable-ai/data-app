import type { Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

function table(page: Page) {
  return page.getByRole('grid');
}
async function rowHeaders(page: Page) {
  return table(page).locator('tbody').getByRole('rowheader').allInnerTexts();
}
async function bodyRowCount(page: Page) {
  // Every row but the header and the totals.
  return (
    (await table(page).locator('tbody').getByRole('row').count()) -
    (await table(page).getByText('No matching results').count())
  );
}
function focused(page: Page) {
  return page.evaluate(() => document.activeElement?.textContent ?? '');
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
  await expect.poll(() => page.getByRole('menuitem').count()).toBe(5);
  const menu = page.getByRole('menu', { name: 'Seats' });
  expect(await menu.getByRole('menuitem').allInnerTexts()).toEqual([
    'Sort smallest first',
    'Sort largest first',
    'Filter…',
    'Hide column',
    'Columns',
  ]);
  await menu.getByRole('menuitem', { name: 'Sort largest first' }).click();
  expect(await seats.getAttribute('aria-sort')).toBe('descending');
  // Missing plans would stay last either way.
  expect((await rowHeaders(page)).slice(0, 2)).toEqual([
    'Account 9',
    'Account 6',
  ]);
  await expect
    .poll(() =>
      columnMenu(page, 'Seats').evaluate(
        element => element === document.activeElement
      )
    )
    .toBe(true);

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
  await expect.poll(() => options.count()).toBe(1);
  await plan.getByRole('option', { name: /Growth/ }).click();
  await page.keyboard.press('Escape');
  await expect.poll(() => bodyRowCount(page)).toBe(4);
  const chips = page.getByRole('list', { name: 'Column filters' });
  expect(await chips.innerText()).toContain('Plan Growth');
  expect(await columnMenu(page, 'Plan').textContent()).toBe('Plan, filtered');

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
  // The removed button had focus; the keyboard continues from the rows.
  expect(
    await page.evaluate(() => document.activeElement?.closest('table') !== null)
  ).toBe(true);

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

test('a long column filter ends with a hint that a short screen can reach', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 620 });
  await page.goto('/data-table?rows=500');
  await page.getByRole('columnheader', { name: 'Name' }).click();
  await page.getByRole('menuitem', { name: /Filter/ }).click();
  const editor = page.getByRole('dialog', { name: 'Filter Name' });
  const search = editor.getByRole('searchbox');
  const searchTop = (await search.boundingBox())!.y;

  // Only the options scroll: the search stays above them.
  const hint = editor.getByText('Showing 100 of 500. Search to find more.');
  await hint.scrollIntoViewIfNeeded();
  expect((await search.boundingBox())!.y).toBe(searchTop);
  const last = editor.getByRole('option', { name: 'Account 100' });
  const lastBox = await last.boundingBox();
  const hintBox = await hint.boundingBox();
  expect(hintBox!.y).toBeGreaterThanOrEqual(lastBox!.y + lastBox!.height);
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
  // Focus returns to the grid's active cell.
  expect(
    await table(page).evaluate(element =>
      element.contains(document.activeElement)
    )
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

test('a sort that comes from a link returns to the first page', async ({
  page,
}) => {
  await page.goto('/data-table?paged&rows=30');
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect.poll(() => page.getByText('Page 2 of 3').count()).toBe(1);
  await page.evaluate(() => {
    const url = new URL(location.href);
    url.searchParams.set('_sort.accounts', 'seats:desc');
    history.pushState(null, '', url);
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect.poll(async () => (await rowHeaders(page))[0]).toBe('Account 20');
  expect(await page.getByText('Page 1 of 3').count()).toBe(1);
});

test('a link drops filters and sorts its table cannot show', async ({
  page,
}) => {
  const filters = {
    gone: { kind: 'values', values: ['x'] },
    seats: { kind: 'values', values: ['1'] },
    plan: { kind: 'values', values: ['Growth'] },
    signedUp: { kind: 'days', from: '2026-02-31', to: '2026-02-31' },
  };
  await page.goto(
    `/data-table?_sort.accounts=gone:desc&_filter.accounts=${encodeURIComponent(JSON.stringify(filters))}`
  );
  await expect.poll(() => bodyRowCount(page)).toBe(4);
  const editor = await openFilter(page, 'Plan');
  // Choosing a searched value keeps the selection the search hides, once.
  await editor.getByRole('searchbox').fill('enter');
  await editor.getByRole('option', { name: /Enterprise/ }).click();
  await expect
    .poll(() =>
      JSON.parse(
        new URL(page.url()).searchParams.get('_filter.accounts') ?? '{}'
      )
    )
    .toEqual({ plan: { kind: 'values', values: ['Growth', 'Enterprise'] } });
});

test('a link cannot hide the first column, and later edits drop the attempt', async ({
  page,
}) => {
  await page.goto('/data-table?_columns.accounts=-name,-plan');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  expect(await page.getByRole('columnheader', { name: 'Name' }).count()).toBe(
    1
  );
  await chooseColumnAction(page, 'Seats', 'Hide column');
  await expect
    .poll(() => new URL(page.url()).searchParams.get('_columns.accounts'))
    .toBe('-plan,-seats');
});

test('the tab stop stays on its column as others hide', async ({ page }) => {
  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  await columnMenu(page, 'ARR').focus();
  await page.evaluate(() => {
    const url = new URL(location.href);
    url.searchParams.set('_columns.accounts', '-plan');
    history.pushState(null, '', url);
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect
    .poll(() => page.getByRole('columnheader', { name: 'Plan' }).count())
    .toBe(0);
  expect(await columnMenu(page, 'ARR').getAttribute('tabindex')).toBe('0');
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
    .toBe('1002');
  const rendered = await bodyRowCount(page);
  expect(rendered).toBeGreaterThan(10);
  expect(rendered).toBeLessThan(200);
  const scroller = table(page).locator('xpath=..');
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

  // Focus stays in the grid when its row scrolls out of the drawn window, and
  // an arrow key brings that row back.
  await scroller.evaluate(element => {
    element.scrollTop = 0;
  });
  await table(page).focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => focused(page)).toBe('Account 1');
  await scroller.evaluate(element => {
    element.scrollTop = element.scrollHeight;
  });
  await expect
    .poll(() => rowHeaders(page).then(rows => rows.at(-1)))
    .toBe('Account 1000');
  expect(
    await table(page).evaluate(element =>
      element.contains(document.activeElement)
    )
  ).toBe(true);
  expect(await table(page).getAttribute('tabindex')).toBe('0');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => focused(page)).toBe('Account 2');

  // Sorting reorders every row, not only the rendered ones.
  await chooseColumnAction(page, 'Name', 'Sort Z to A');
  await scroller.evaluate(element => {
    element.scrollTop = 0;
  });
  await expect
    .poll(() => rowHeaders(page).then(rows => rows[0]))
    .toBe('Account 1000');
});

test('a total row sums and averages every filtered row', async ({ page }) => {
  await page.goto('/data-table?paged&rows=30');
  const totals = table(page).locator('tfoot').getByRole('row');
  // Over all 30 accounts, not only the first page.
  expect(await totals.getByRole('rowheader').innerText()).toBe('Total');
  expect(
    await totals.getByRole('gridcell', { name: 'Total Seats' }).count()
  ).toBe(1);
  const seats = await totals
    .getByRole('gridcell', { name: /^Total Seats: / })
    .textContent();
  expect(seats).toBe('Total Seats: 1,450');
  await (
    await openFilter(page, 'Plan')
  )
    .getByRole('option', { name: /Growth/ })
    .click();
  await page.keyboard.press('Escape');
  await expect
    .poll(() =>
      totals.getByRole('gridcell', { name: /^Total Seats: / }).textContent()
    )
    .not.toBe(seats);
  expect(
    await totals.getByRole('gridcell', { name: /^Average ARR: / }).count()
  ).toBe(1);
});

test('the grid moves by arrow keys and offers each cell a menu', async ({
  page,
}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  // The grid's one tab stop starts on its first header.
  await table(page).focus();
  await expect.poll(() => focused(page)).toBe('Name');
  expect(await table(page).locator('[tabindex="0"]').count()).toBe(1);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => focused(page)).toBe('Account 1');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => focused(page)).toBe('Enterprise');
  await page.keyboard.press('End');
  await expect.poll(() => focused(page)).toBe('Jan 10, 2026');
  await page.keyboard.press('Control+Home');
  await expect.poll(() => focused(page)).toBe('Name');
  await page.keyboard.press('Control+End');
  await expect.poll(() => focused(page)).toBe('');

  // A cell's menu filters to its value and copies it.
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => focused(page)).toBe('Growth');
  // Enter runs only a row's own action; this table has none.
  await page.keyboard.press('Enter');
  expect(await bodyRowCount(page)).toBe(12);
  await page.keyboard.press('Shift+F10');
  const menu = page.getByRole('menu', { name: 'Account 2' });
  await expect
    .poll(() => menu.getByRole('menuitem').allTextContents())
    .toEqual([
      'Show only “Growth”',
      'Copy “Growth”',
      'Copy summaryEvery column',
      'Copy dataAs a table',
    ]);
  await menu.getByRole('menuitem', { name: 'Copy “Growth”' }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('Growth');
  await expect.poll(() => focused(page)).toBe('Growth');
  await page.keyboard.press('Shift+F10');
  await menu.getByRole('menuitem', { name: 'Show only “Growth”' }).click();
  await expect.poll(() => bodyRowCount(page)).toBe(4);
  expect(
    await page.getByRole('list', { name: 'Column filters' }).innerText()
  ).toContain('Plan Growth');
});

test('copied data keeps one cell per value when values hold tabs or line breaks', async ({
  page,
}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/data-table?multiline&rows=2');
  await expect.poll(() => bodyRowCount(page)).toBe(2);
  await page.getByRole('gridcell', { name: 'Growth' }).click({
    button: 'right',
  });
  await page.getByRole('menuitem', { name: 'Copy data' }).click();
  await expect
    .poll(async () => {
      const text = await page.evaluate(() => navigator.clipboard.readText());
      return text.split('\n').map(line => line.split('\t').slice(0, 2));
    })
    .toEqual([
      ['Name', 'Plan'],
      ['Account 1', 'Enterprise'],
      ['Account 2', 'Growth'],
    ]);
});

test('headers resize with Shift and an arrow key, and reset from their menu', async ({
  page,
}) => {
  await page.goto('/data-table');
  const plan = page.getByRole('columnheader', { name: 'Plan' });
  function width() {
    return plan.evaluate(element =>
      Math.round(element.getBoundingClientRect().width)
    );
  }
  const before = await width();
  await columnMenu(page, 'Plan').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(width).toBe(before + 32);
  await chooseColumnAction(page, 'Plan', 'Reset column widths');
  await expect.poll(width).toBe(before);
});

test('sort, filters, and hidden columns survive a reload through the URL', async ({
  page,
}) => {
  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  await chooseColumnAction(page, 'Seats', 'Sort largest first');
  await page.getByRole('gridcell', { name: 'Growth' }).first().click({
    button: 'right',
  });
  await page.getByRole('menuitem', { name: 'Show only “Growth”' }).click();
  await expect.poll(() => bodyRowCount(page)).toBe(4);
  await chooseColumnAction(page, 'Signed up', 'Hide column');
  await expect
    .poll(() => page.getByRole('columnheader', { name: 'Signed up' }).count())
    .toBe(0);
  const params = new URL(page.url()).searchParams;
  expect(params.get('_sort.accounts')).toBe('seats:desc');
  expect(JSON.parse(params.get('_filter.accounts') ?? '')).toEqual({
    plan: { kind: 'values', values: ['Growth'] },
  });
  expect(params.get('_columns.accounts')).toBe('-signedUp');

  await page.reload();
  await expect.poll(() => bodyRowCount(page)).toBe(4);
  expect(
    await page
      .getByRole('columnheader', { name: 'Seats' })
      .getAttribute('aria-sort')
  ).toBe('descending');
  expect(
    await page.getByRole('columnheader', { name: 'Signed up' }).count()
  ).toBe(0);

  // The Columns submenu lists every column and brings a hidden one back.
  await columnMenu(page, 'Seats').click();
  await page.getByRole('menuitem', { name: 'Columns' }).click();
  const columns = page.getByRole('menu', { name: 'Columns' });
  expect(
    await columns
      .getByRole('menuitemcheckbox')
      .evaluateAll(items =>
        items.map(item => [
          item.textContent,
          item.getAttribute('aria-checked'),
          item.getAttribute('aria-disabled'),
        ])
      )
  ).toEqual([
    ['Name', 'true', 'true'],
    ['Plan', 'true', null],
    ['Seats', 'true', null],
    ['ARR', 'true', null],
    ['Signed up', 'false', null],
  ]);
  await columns.getByRole('menuitemcheckbox', { name: 'Signed up' }).click();
  await expect
    .poll(() => page.getByRole('columnheader', { name: 'Signed up' }).count())
    .toBe(1);
});

test('cell menus show only one number or day', async ({ page }) => {
  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  const row = table(page).locator('tbody').getByRole('row').nth(1);
  await row.getByRole('gridcell').nth(1).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Show only “37”' }).click();
  await expect.poll(() => bodyRowCount(page)).toBe(1);
  expect(
    await page.getByRole('list', { name: 'Column filters' }).innerText()
  ).toContain('Seats 37');

  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  await row.getByRole('gridcell').nth(3).click({ button: 'right' });
  await page.getByRole('menuitem', { name: /^Show only “Feb/ }).click();
  await expect.poll(() => bodyRowCount(page)).toBe(1);
});

test('search marks matches in the columns it reads, also in custom cells', async ({
  page,
}) => {
  await page.goto('/data-table?search');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  const field = page.getByRole('searchbox', { name: 'Search accounts' });
  await field.fill('growth');
  await expect.poll(() => bodyRowCount(page)).toBe(4);
  const marks = table(page).locator('tbody mark');
  expect(await marks.allTextContents()).toEqual(
    Array.from({ length: 4 }, () => 'Growth')
  );
  expect(await page.getByText('4 of 12').count()).toBe(1);

  await field.fill('account 1');
  await expect.poll(() => bodyRowCount(page)).toBeGreaterThan(0);
  // The author's cell marks through `cell.mark`; numbers are not searched.
  expect(
    await table(page)
      .locator('[data-account="account-0"] mark')
      .allTextContents()
  ).toEqual(['Account', '1']);
  expect(await table(page).locator('td[data-type] mark').count()).toBe(0);
});

test('the search field and the grid hand focus to each other', async ({
  page,
}) => {
  await page.goto('/data-table?search');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  const field = page.getByRole('searchbox', { name: 'Search accounts' });
  await field.fill('growth');
  await expect.poll(() => bodyRowCount(page)).toBe(4);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => focused(page)).toBe('Name');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => focused(page)).toBe('Account 2');
  await page.keyboard.press('Escape');
  expect(
    await field.evaluate(element => element === document.activeElement)
  ).toBe(true);
  expect(await field.inputValue()).toBe('growth');
});

test('columns read their definitions, categories, and priority', async ({
  page,
}) => {
  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  await columnMenu(page, 'Seats').hover();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toBe('Paid seats on the plan.');

  // A category keeps its color wherever the same value appears.
  const swatches = await table(page)
    .locator('tbody .altertable-table-category')
    .evaluateAll(items =>
      items.map(item => [
        item.textContent,
        getComputedStyle(item, '::before').backgroundColor,
      ])
    );
  const colors = new Map<string, Set<string>>();
  for (const [plan, color] of swatches)
    colors.set(plan!, (colors.get(plan!) ?? new Set()).add(color!));
  expect([...colors.keys()].sort()).toEqual([
    'Enterprise',
    'Growth',
    'Starter',
  ]);
  for (const set of colors.values()) expect(set.size).toBe(1);
  expect(new Set([...colors.values()].map(set => [...set][0])).size).toBe(3);

  // Low-priority columns step aside on narrow tables and return when wide.
  await page.setViewportSize({ width: 480, height: 800 });
  await expect
    .poll(() => page.getByRole('columnheader', { name: 'Signed up' }).count())
    .toBe(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect
    .poll(() => page.getByRole('columnheader', { name: 'Signed up' }).count())
    .toBe(1);
});

test('rows span their card, and bars line up', async ({ page }) => {
  function insets() {
    return table(page).evaluate(grid => {
      const card = grid.closest('.altertable-data-widget')!;
      const outer = card.getBoundingClientRect();
      const row = grid.querySelector('tbody tr')!.getBoundingClientRect();
      const heading = card.querySelector('h2, h3')!.getBoundingClientRect();
      const name = grid
        .querySelector('tbody [data-account]')!
        .getBoundingClientRect();
      return {
        // Rows end at the card's border, and their text under its title.
        start: Math.round(row.left - outer.left),
        end: Math.round(outer.right - row.right),
        text: Math.round(name.left - heading.left),
      };
    });
  }
  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  expect(await insets()).toEqual({ start: 0, end: 0, text: 0 });
  const bars = await table(page)
    .locator('.altertable-table-bar')
    .evaluateAll(elements =>
      elements.map(element => {
        const { left, right } = element.getBoundingClientRect();
        return `${Math.round(left)}–${Math.round(right)}`;
      })
    );
  expect(bars.length).toBeGreaterThan(1);
  expect(new Set(bars).size).toBe(1);

  // Narrowing a column leaves no gap at the end.
  await columnMenu(page, 'Plan').focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(insets).toEqual({ start: 0, end: 0, text: 0 });

  // Nor does it cut the row actions there.
  await page.goto('/data-table?actions');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  await columnMenu(page, 'Plan').focus();
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(insets).toEqual({ start: 0, end: 0, text: 0 });
  const action = page.getByText('Open account').first();
  expect(
    await action.evaluate(button => {
      const cell = button.closest('td')!;
      return cell.scrollWidth - cell.clientWidth;
    })
  ).toBe(0);
});

test('a table shown alone fits its page', async ({ page }) => {
  await page.goto('/data-table?_widget=accounts');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  const { start, end } = await table(page).evaluate(grid => {
    const { left, right } = grid.getBoundingClientRect();
    return {
      start: Math.round(left),
      end: Math.round(document.documentElement.clientWidth - right),
    };
  });
  expect({ start, end }).toEqual({ start: 0, end: 0 });
});

test('a header opens the same menu from a click, a right-click, and the keyboard', async ({
  page,
}) => {
  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  const menu = page.getByRole('menu', { name: 'Seats' });
  const header = page.locator('button[aria-haspopup="menu"]', {
    hasText: 'Seats',
  });
  async function entries() {
    await expect.poll(() => menu.count()).toBe(1);
    expect(await header.getAttribute('aria-expanded')).toBe('true');
    const labels = await menu.getByRole('menuitem').allInnerTexts();
    await page.keyboard.press('Escape');
    await expect.poll(() => menu.count()).toBe(0);
    expect(await header.getAttribute('aria-expanded')).toBe(null);
    await expect.poll(() => focused(page)).toBe('Seats');
    return labels;
  }
  await columnMenu(page, 'Seats').click();
  const clicked = await entries();
  expect(clicked).toContain('Hide column');
  await page
    .getByRole('columnheader', { name: 'Seats' })
    .click({ button: 'right', position: { x: 12, y: 8 } });
  expect(await entries()).toEqual(clicked);
  await page.keyboard.press('Shift+F10');
  expect(await entries()).toEqual(clicked);
});

test('a narrow table scrolls rather than cutting its headers short', async ({
  mobilePage: page,
}) => {
  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  // Values narrower than their headers, so the headers size the columns.
  await page.addStyleTag({ content: 'tbody * { font-size: 4px !important; }' });
  const cut = await table(page)
    .getByRole('columnheader')
    .getByRole('button')
    .evaluateAll(buttons =>
      buttons
        .map(button => button.firstElementChild!)
        .filter(label => label.scrollWidth > label.clientWidth)
        .map(label => label.textContent)
    );
  expect(cut).toEqual([]);
});

test('hidden columns come back from any header', async ({ page }) => {
  await page.goto('/data-table');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  const headers = page.getByRole('columnheader');
  const all = ['Name', 'Plan', 'Seats', 'ARR', 'Signed up'];
  await expect.poll(() => headers.allInnerTexts()).toEqual(all);

  await chooseColumnAction(page, 'Seats', 'Hide column');
  await expect
    .poll(() => headers.allInnerTexts())
    .toEqual(['Name', 'Plan', 'ARR', 'Signed up']);
  // The header that had focus is gone, so the grid keeps it on another cell.
  await expect.poll(() => focused(page)).toBe('ARR');
  await chooseColumnAction(page, 'Name', 'Show “Seats”');
  await expect.poll(() => headers.allInnerTexts()).toEqual(all);

  // The open submenu follows each change, and keeps the ones before it.
  await columnMenu(page, 'Name').click();
  await page.getByRole('menuitem', { name: 'Columns' }).click();
  function option(name: string) {
    return page.getByRole('menuitemcheckbox', { name, exact: true });
  }
  for (const name of ['Plan', 'Seats']) {
    await option(name).click();
    await expect
      .poll(() => option(name).getAttribute('aria-checked'))
      .toBe('false');
  }
  await expect
    .poll(() => headers.allInnerTexts())
    .toEqual(['Name', 'ARR', 'Signed up']);
  await option('Plan').click();
  await expect
    .poll(() => option('Plan').getAttribute('aria-checked'))
    .toBe('true');
  await option('Plan').click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect.poll(() => page.getByRole('menu').count()).toBe(0);
  await chooseColumnAction(page, 'ARR', 'Show 2 hidden columns');
  await expect.poll(() => headers.allInnerTexts()).toEqual(all);

  // Unchecking the column a menu hangs from closes the menu with it, and a
  // marker where the column was shows it again.
  await columnMenu(page, 'Seats').click();
  await page.getByRole('menuitem', { name: 'Columns' }).click();
  await option('Seats').click();
  await expect.poll(() => page.getByRole('menu').count()).toBe(0);
  await expect.poll(() => focused(page)).toBe('ARR');
  await headers
    .filter({ hasText: 'Plan' })
    .locator('.altertable-table-hidden-columns button')
    .click();
  await expect.poll(() => headers.allInnerTexts()).toEqual(all);
});

test('a label alone searches every text column', async ({ page }) => {
  await page.goto('/data-table?search=label');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  const field = page.getByRole('searchbox', { name: 'Search accounts' });
  await field.fill('growth');
  await expect.poll(() => bodyRowCount(page)).toBe(4);
  expect(new Set(await page.locator('td mark').allInnerTexts())).toEqual(
    new Set(['Growth'])
  );
  await field.fill('nothing like it');
  await page.getByRole('button', { name: 'Clear search' }).last().click();
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  expect(await field.inputValue()).toBe('');
});

test('a table finds, ranks, and marks rows the way its author says', async ({
  page,
}) => {
  await page.goto('/data-table?search=find');
  // Growth accounts with a 1 in their name, most seats first.
  await expect.poll(() => rowHeaders(page)).toEqual(['Account 11']);
  expect(await page.locator('tbody mark').allInnerTexts()).toEqual(['11']);

  const field = page.getByRole('searchbox', { name: 'Search accounts' });
  await field.fill('account');
  await expect.poll(() => bodyRowCount(page)).toBe(12);
  const ranked = await rowHeaders(page);
  await chooseColumnAction(page, 'Name', 'Sort A to Z');
  await expect.poll(() => rowHeaders(page)).not.toEqual(ranked);
  await chooseColumnAction(page, 'Name', 'Best match');
  await expect.poll(() => rowHeaders(page)).toEqual(ranked);
});

test('the wheel scrolls the page over a table until the pointer rests on it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 500 });
  await page.goto('/data-table?rows=200');
  const scroller = table(page).locator('xpath=..');
  await expect.poll(() => bodyRowCount(page)).toBeGreaterThan(5);
  // Room to scroll on both sides of the table.
  await page.addStyleTag({
    content: 'body { padding-block: 600px !important; }',
  });
  function positions() {
    return scroller.evaluate(element => ({
      page: Math.round(document.scrollingElement?.scrollTop ?? 0),
      table: Math.round(element.scrollTop),
    }));
  }
  await scroller.evaluate(element =>
    scrollTo(0, element.getBoundingClientRect().top + scrollY - 50)
  );
  const start = await positions();
  const box = await scroller.boundingBox();
  if (!box) throw new Error('The table is not shown.');

  // Passing over it, the page keeps the wheel.
  await page.mouse.move(5, 5);
  await page.mouse.move(box.x + 100, box.y + 150);
  await page.mouse.wheel(0, 40);
  await expect
    .poll(positions)
    .toEqual({ page: start.page + 40, table: start.table });

  // After a rest, the table takes it.
  await page.waitForTimeout(300);
  await page.mouse.wheel(0, 120);
  await expect
    .poll(positions)
    .toEqual({ page: start.page + 40, table: start.table + 120 });

  // At its end, the page takes over again.
  await scroller.evaluate(element => {
    element.scrollTop = element.scrollHeight;
  });
  await page.mouse.wheel(0, 40);
  await expect.poll(async () => (await positions()).page).toBe(start.page + 80);
});
