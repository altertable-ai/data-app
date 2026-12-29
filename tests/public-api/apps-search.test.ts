import type { Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

// Playwright resolves the ARIA 1.3 mark role, but its role type does not list it yet.
const mark = 'mark' as Parameters<Page['getByRole']>[0];
const url = '/filter-presentation?spend=all&typeahead';

function tableRows(page: Page) {
  return page.getByRole('grid').getByRole('row');
}

test('a suggested filter value replaces the text that found it and narrows the page', async ({
  page,
}) => {
  await page.goto(url);
  const input = page.getByRole('combobox', { name: 'Search customers' });
  const options = page.getByRole('option');
  expect(await input.getAttribute('placeholder')).toBe(
    'Search or filter customers'
  );
  await input.click();
  expect(await page.getByRole('listbox').count()).toBe(0);
  await input.fill('ami');
  await expect
    .poll(() => options.allTextContents())
    .toEqual(['AmiraAccount owner', 'Search “ami”']);
  expect(await options.first().getByRole(mark).textContent()).toBe('Ami');
  await input.press('ArrowDown');
  expect(await input.getAttribute('aria-activedescendant')).toBe(
    await options.first().getAttribute('id')
  );
  await input.press('Enter');
  await expect.poll(() => input.inputValue()).toBe('');
  await expect.poll(() => tableRows(page).count()).toBe(4);
  expect(new URL(page.url()).searchParams.has('q')).toBe(false);
  expect(await page.getByRole('listbox').count()).toBe(0);
  expect(
    await input.evaluate(element => element === document.activeElement)
  ).toBe(true);
});

test('typing changes only the suggestions until Enter or the search row applies the text', async ({
  page,
}) => {
  await page.goto(url);
  const input = page.getByRole('combobox');
  const rows = await tableRows(page).count();
  await input.fill('beacon');
  await expect
    .poll(() => page.getByRole('option').allTextContents())
    .toEqual(['Search “beacon”']);
  // Give a debounced or late update time to land before checking it did not.
  await page.waitForTimeout(300);
  expect(await tableRows(page).count()).toBe(rows);
  expect(new URL(page.url()).searchParams.has('q')).toBe(false);
  await page.getByRole('option', { name: 'Search “beacon”' }).click();
  await expect.poll(() => tableRows(page).count()).toBe(2);
  expect(new URL(page.url()).searchParams.get('q')).toBe('beacon');
  expect(await input.inputValue()).toBe('beacon');
  await input.fill('delta');
  await page.waitForTimeout(300);
  expect(await tableRows(page).count()).toBe(2);
  await input.press('Enter');
  await expect
    .poll(() => page.getByText('Customers matching “delta”').count())
    .toBe(1);
  await input.fill('');
  await expect.poll(() => tableRows(page).count()).toBe(rows);
  expect(new URL(page.url()).searchParams.has('q')).toBe(false);
});

test('text typed after Enter survives the page update, and clearing removes it', async ({
  page,
}) => {
  await page.goto(`${url}&slowSearch`);
  const input = page.getByRole('combobox');
  await input.fill('zzz');
  await input.press('Enter');
  await expect
    .poll(() =>
      input.evaluate(
        element =>
          getComputedStyle(element.parentElement!.querySelector('svg')!)
            .animationName
      )
    )
    .toBe('altertable-spin');
  // Keep typing before the search reaches the page.
  await input.pressSequentially(' top');
  await expect
    .poll(() => page.getByText('No matching customers').count())
    .toBe(1);
  expect(await input.inputValue()).toBe('zzz top');
  await page.getByRole('button', { name: 'Clear search customers' }).click();
  await expect.poll(() => input.inputValue()).toBe('');
  expect(new URL(page.url()).searchParams.has('q')).toBe(false);
});

test('a multiple selection gains suggested values and omits selected ones', async ({
  page,
}) => {
  await page.goto(url);
  const input = page.getByRole('combobox');
  const options = page.getByRole('option');
  await input.fill('ami');
  await options.first().click();
  await expect.poll(() => tableRows(page).count()).toBe(4);
  await input.fill('ami');
  await expect.poll(() => options.allTextContents()).toEqual(['Search “ami”']);
  await input.fill('jon');
  await expect
    .poll(() => options.allTextContents())
    .toEqual(['JonasAccount owner', 'Search “jon”']);
  await options.first().click();
  await expect.poll(() => tableRows(page).count()).toBe(7);
});

test('a single selection is replaced by a suggested value', async ({
  page,
}) => {
  await page.goto(url);
  const input = page.getByRole('combobox');
  const table = page.getByRole('grid');
  await input.fill('gro');
  await page.getByRole('option', { name: /Growth/ }).click();
  await expect
    .poll(() => table.getByRole('gridcell', { name: 'Enterprise' }).count())
    .toBe(0);
  await input.fill('ent');
  await page.getByRole('option', { name: /Enterprise/ }).click();
  await expect
    .poll(() => table.getByRole('gridcell', { name: 'Enterprise' }).count())
    .toBe(4);
  expect(await table.getByRole('gridcell', { name: 'Growth' }).count()).toBe(0);
});

test('values with a word starting with the query rank first', async ({
  page,
}) => {
  await page.goto(url);
  await page.getByRole('combobox').fill('g');
  await expect
    .poll(() => page.getByRole('option').allTextContents())
    .toEqual([
      'GermanyCountry',
      'GrowthSegment',
      'United KingdomCountry',
      'Search “g”',
    ]);
});

test('a value must match every word of the query', async ({ page }) => {
  await page.goto(url);
  await page.getByRole('combobox').fill('g kingdom');
  await expect
    .poll(() => page.getByRole('option').allTextContents())
    .toEqual(['United KingdomCountry', 'Search “g kingdom”']);
});

test('the search states the scope it narrowed the page to and marks table matches', async ({
  page,
}) => {
  await page.goto(url);
  const input = page.getByRole('combobox');
  await input.fill('beacon');
  await input.press('Enter');
  await expect
    .poll(() => page.getByText('Customers matching “beacon”').count())
    .toBe(1);
  expect(await tableRows(page).count()).toBe(2);
  expect(
    await page.getByRole('grid').getByRole(mark).allTextContents()
  ).toEqual(['Beacon']);
  expect(await page.getByRole('listbox').count()).toBe(0);
  await input.fill('');
  await expect
    .poll(() => page.getByRole('grid').getByRole(mark).count())
    .toBe(0);
  expect(await page.getByText(/Customers matching/).count()).toBe(0);
});

test('a table the page search empties announces it and offers to clear the search', async ({
  page,
}) => {
  await page.goto(url);
  const input = page.getByRole('combobox');
  await input.fill('beacon');
  await input.press('Enter');
  await expect
    .poll(() => page.getByRole('status').allTextContents())
    .toContain('Customers: 1 result for “beacon”');

  await input.fill('zzzz');
  await input.press('Enter');
  const customers = page.getByRole('region', {
    name: 'Customers',
    exact: true,
  });
  // The author's empty state stays; the table adds the way back.
  await expect
    .poll(() => customers.getByText('No matching customers').count())
    .toBe(1);
  await customers.getByRole('button', { name: 'Clear search' }).click();
  await expect.poll(() => input.inputValue()).toBe('');
  await expect.poll(() => tableRows(page).count()).toBeGreaterThan(2);
  expect(new URL(page.url()).searchParams.get('q')).toBeNull();
});

test('Escape dismisses suggestions before clearing search', async ({
  page,
}) => {
  await page.goto(url);
  const input = page.getByRole('combobox');
  await input.fill('ami');
  const options = page.getByRole('option');
  await expect.poll(() => options.count()).toBe(2);
  await input.press('Escape');
  expect(await input.inputValue()).toBe('ami');
  expect(await input.getAttribute('aria-expanded')).toBe('false');
  await input.press('ArrowUp');
  expect(await options.last().getAttribute('aria-selected')).toBe('true');
  await input.press('Escape');
  await input.press('Escape');
  await expect.poll(() => input.inputValue()).toBe('');
});

test('arrow navigation cycles through every suggestion and the unselected search state', async ({
  page,
}) => {
  await page.goto(url);
  const input = page.getByRole('combobox');
  await input.fill('g');
  const options = page.getByRole('option');
  await expect.poll(() => options.count()).toBe(4);
  expect(await input.getAttribute('aria-activedescendant')).toBeNull();
  for (let index = 0; index < 4; index++) await input.press('ArrowDown');
  expect(await options.last().getAttribute('aria-selected')).toBe('true');
  await input.press('ArrowDown');
  expect(await input.getAttribute('aria-activedescendant')).toBeNull();
  await input.press('Enter');
  expect(await input.inputValue()).toBe('g');
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe('g');
  // The committed text is no longer offered as a search.
  await input.press('ArrowUp');
  expect(await options.count()).toBe(3);
  expect(await options.last().getAttribute('aria-selected')).toBe('true');
  for (let index = 0; index < 3; index++) await input.press('ArrowUp');
  expect(await input.getAttribute('aria-activedescendant')).toBeNull();
});

test('suggestions align with the input and stay within the viewport', async ({
  page,
}) => {
  await page.goto(url);
  const input = page.getByRole('combobox');
  await input.fill('g');
  const options = page.getByRole('option');
  await expect.poll(() => options.count()).toBe(4);
  const inputBox = await input.boundingBox();
  const titleBox = await options
    .first()
    .getByText('Germany', { exact: true })
    .boundingBox();
  const detailBox = await options
    .first()
    .getByText('Country', { exact: true })
    .boundingBox();
  expect(Math.abs(inputBox!.x - titleBox!.x)).toBeLessThanOrEqual(1);
  // Row icons sit under the field's search icon.
  const fieldIcon = await input
    .locator('xpath=..')
    .locator('svg')
    .first()
    .boundingBox();
  for (const option of await options.all()) {
    const icon = await option.locator('svg').boundingBox();
    expect(Math.abs(fieldIcon!.x - icon!.x)).toBeLessThanOrEqual(1);
  }
  expect(Math.abs(titleBox!.y - detailBox!.y)).toBeLessThan(5);
  const panelBox = await page.getByRole('listbox').boundingBox();
  expect(panelBox!.x).toBeLessThan(inputBox!.x);
  expect(panelBox!.width).toBeLessThanOrEqual(640);
  expect(panelBox!.x + panelBox!.width).toBeLessThanOrEqual(1280 - 12);
});

test('touch selection works in a popup constrained to the mobile search field', async ({
  mobilePage: page,
}) => {
  await page.goto(url);
  const input = page.getByRole('combobox');
  await input.fill('ami');
  const option = page.getByRole('option', { name: /Amira/ });
  await option.waitFor();
  const panel = await page.getByRole('listbox').boundingBox();
  expect(panel!.x).toBeGreaterThanOrEqual(0);
  expect(panel!.x + panel!.width).toBeLessThanOrEqual(375);
  await option.tap();
  await expect.poll(() => input.inputValue()).toBe('');
  await expect.poll(() => tableRows(page).count()).toBe(4);
});

test('hidden search does not expose a suggestion panel', async ({ page }) => {
  await page.goto(`${url}&hideSearch&q=Beacon`);
  await expect.poll(() => tableRows(page).count()).toBe(2);
  expect(await page.getByRole('combobox').count()).toBe(0);
  expect(await page.getByRole('listbox').count()).toBe(0);
});

test('suggestions can be disabled while keeping search and its scope', async ({
  page,
}) => {
  await page.goto('/filter-presentation?spend=all');
  const input = page.getByRole('searchbox', { name: 'Search customers' });
  expect(await input.getAttribute('placeholder')).toBe('Search customers');
  await input.fill('Beacon');
  await input.press('Enter');
  await expect.poll(() => tableRows(page).count()).toBe(2);
  expect(await page.getByText('Customers matching “Beacon”').count()).toBe(1);
  expect(await page.getByRole('combobox').count()).toBe(0);
  expect(await page.getByRole('listbox').count()).toBe(0);
});

test('only the first declared search takes the page shortcut', async ({
  page,
}) => {
  await page.goto('/search-catalog?secondSearch');
  const primary = page.getByRole('searchbox', { name: 'Search workspace' });
  const secondary = page.getByRole('searchbox', { name: 'Search notes' });
  await secondary.fill('a');
  expect(await page.getByRole('listbox').count()).toBe(0);
  await page.keyboard.press('Control+k');
  expect(
    await primary.evaluate(element => element === document.activeElement)
  ).toBe(true);
  expect(await secondary.inputValue()).toBe('a');
});

test('page search shortcuts remain unconsumed inside a native modal sheet', async ({
  page,
}) => {
  await page.goto('/filter-presentation?spend=all');
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters', exact: true });
  await expect.poll(() => sheet.count()).toBe(1);
  const target = sheet.getByRole('button').first();
  for (const modifier of ['Control', 'Meta']) {
    await target.press(`${modifier}+k`);
    expect(
      await target.evaluate(element => element === document.activeElement)
    ).toBe(true);
    expect(await sheet.isVisible()).toBe(true);
  }
});

test('search text stops at the length the page accepts', async ({ page }) => {
  await page.goto(url);
  const input = page.getByRole('combobox', { name: 'Search customers' });
  await input.click();
  await page.keyboard.insertText('a'.repeat(250));
  expect(await input.inputValue()).toHaveLength(200);
  await input.press('Enter');
  await expect
    .poll(() => new URL(page.url()).searchParams.get('q'))
    .toBe('a'.repeat(200));
});
