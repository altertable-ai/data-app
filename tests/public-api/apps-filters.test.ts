import type { Page, Locator } from 'playwright';
import type { ComponentRef } from 'react';
import { expect } from 'vitest';

import { isChromium, test } from '@/tests/public-api/browser';
import { scrollPastToolbar } from '@/tests/public-api/filter-summary';

async function choose(
  page: Page,
  scope: Page | Locator,
  label: string,
  option: string
) {
  await scope.getByRole('button', { name: new RegExp(`^${label} `) }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}
function decode(text: string | null) {
  return JSON.parse(text ?? '{}');
}

test('presentation groups disclose secondary restrictions and preserve them across history', async ({
  page,
}) => {
  await page.goto('/filter-presentation');
  const scope = page.getByRole('group', { name: 'View controls', exact: true });
  const display = page.getByRole('dialog', {
    name: 'Display options',
    exact: true,
  });
  const more = scope.getByRole('button', {
    name: 'Filters 1 active',
    exact: true,
  });
  expect(await more.locator('svg').count()).toBe(1);
  const table = page.getByRole('grid', { includeHidden: true });
  await expect.poll(() => table.getByRole('row').count()).toBe(8);
  expect(
    await scope.getByRole('button', { name: 'Sort by Monthly spend' }).count()
  ).toBe(0);
  expect(
    await page.getByRole('button', { name: 'Sort by Monthly spend' }).count()
  ).toBe(0);
  expect(
    await page
      .getByRole('button', { name: 'Display options', exact: true })
      .count()
  ).toBe(1);
  const visibleLines = (await page.getByRole('main').innerText()).split('\n');
  expect(
    await page.getByRole('heading', { name: 'Filters', exact: true }).count()
  ).toBe(0);
  expect(visibleLines).not.toContain('Display options');
  expect(
    await scope.getByRole('button', { name: 'Active account Any' }).count()
  ).toBe(0);
  await more.focus();
  await more.press('Space');
  expect(await more.getAttribute('aria-expanded')).toBe('true');
  expect(
    await more
      .locator('svg')
      .evaluate(element => getComputedStyle(element).transform)
  ).toBe('none');
  const secondary = page.getByRole('group', {
    name: 'All filters',
    exact: true,
  });
  expect(
    await secondary
      .getByText('Active account', { exact: true })
      // The trigger repeats the label as hidden text in its name.
      .and(page.locator(':not(.altertable-sr-only)'))
      .count()
  ).toBe(1);
  const labelBox = await secondary
    .getByText('Active account', { exact: true })
    .and(page.locator(':not(.altertable-sr-only)'))
    .boundingBox();
  const inputBox = await secondary
    .getByRole('button', { name: 'Active account Any', exact: true })
    .boundingBox();
  expect(labelBox!.y + labelBox!.height).toBeLessThan(inputBox!.y);
  await choose(page, secondary, 'Active account', 'Yes');
  await expect.poll(() => table.getByRole('row').count()).toBe(6);
  const appliedURL = page.url();
  await page
    .getByRole('dialog', { name: 'Filters', exact: true })
    .getByRole('button', { name: 'Close panel' })
    .click();
  await expect
    .poll(() =>
      page.getByRole('dialog', { name: 'Filters', exact: true }).count()
    )
    .toBe(0);
  await page.reload();
  await expect.poll(() => table.getByRole('row').count()).toBe(6);
  expect(
    await scope
      .getByRole('button', { name: 'Filters 2 active', exact: true })
      .count()
  ).toBe(1);
  await scope.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect.poll(() => table.getByRole('row').count()).toBe(9);
  expect(
    await scope.getByRole('button', { name: 'Filters', exact: true }).count()
  ).toBe(1);
  await page.goBack();
  await expect.poll(() => page.url()).toBe(appliedURL);
  await expect.poll(() => table.getByRole('row').count()).toBe(6);

  const tableBefore = await table.boundingBox();
  const heading = await page
    .getByRole('heading', { name: 'Customer explorer', exact: true })
    .boundingBox();
  const displayTrigger = page.getByRole('button', {
    name: 'Display options',
    exact: true,
  });
  await displayTrigger.focus();
  await displayTrigger.press('Enter');
  expect((await table.boundingBox())!.y).toBe(tableBefore!.y);
  await choose(page, display, 'Order', 'Ascending');
  await expect
    .poll(() => table.getByRole('rowheader').first().textContent())
    .toBe('Atelier North');
  expect(
    await page
      .getByRole('button', {
        name: 'Display options, 1 changed',
        exact: true,
      })
      .count()
  ).toBe(1);
  await choose(page, display, 'Sort by', 'Customer name');
  // Filter-derived summaries render with the app's transition.
  await expect
    .poll(() =>
      page
        .getByRole('button', {
          name: 'Display options, 2 changed',
          exact: true,
        })
        .count()
    )
    .toBe(1);
  await display.getByRole('button', { name: 'Sort by Customer name' }).click();
  const selectionButton = await display
    .getByRole('button', { name: 'Sort by Customer name' })
    .boundingBox();
  await expect
    .poll(async () => {
      const menu = await page.getByRole('listbox').boundingBox();
      return Math.abs(
        menu!.x + menu!.width - selectionButton!.x - selectionButton!.width
      );
    })
    // The listbox sits inside the menu's 1px border.
    .toBeLessThan(2);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.getByRole('listbox').count()).toBe(0);
  expect(await display.count()).toBe(1);
  await expect
    .poll(() =>
      display.evaluate(element => element.contains(document.activeElement))
    )
    .toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => display.count()).toBe(0);
  await expect
    .poll(() =>
      page
        .getByRole('button', {
          name: 'Display options, 2 changed',
          exact: true,
        })
        .evaluate(element => element === document.activeElement)
    )
    .toBe(true);
  await page
    .getByRole('button', { name: 'Display options, 2 changed', exact: true })
    .click();
  expect(
    await display.getByRole('button', { name: 'Sort by Customer name' }).count()
  ).toBe(1);
  await page.mouse.click(
    heading!.x + heading!.width / 2,
    heading!.y + heading!.height / 2
  );
  await expect.poll(() => display.count()).toBe(0);
  await scope.getByRole('button', { name: 'Clear', exact: true }).click();
  expect(new URL(page.url()).searchParams.get('direction')).toBe('asc');
});

test('filters sheet and display options fit a phone viewport', async ({
  mobilePage: page,
}) => {
  await page.goto('/filter-presentation');
  await page
    .getByRole('button', { name: 'Filters 1 active', exact: true })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Filters', exact: true });
  expect(
    await sheet.getByRole('button', { name: 'Active account Any' }).isVisible()
  ).toBe(true);
  await page.addStyleTag({ content: ':root { font-size: 20px; }' });
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    expect(
      await sheet.evaluate(element => element.scrollWidth <= window.innerWidth)
    ).toBe(true);
  }
  await sheet.getByRole('button', { name: 'Country All', exact: true }).click();
  await page.getByRole('option', { name: 'France', exact: true }).click();
  await page.keyboard.press('Escape');
  expect(await sheet.isVisible()).toBe(true);
  await sheet.getByRole('button', { name: 'Close panel' }).click();
  await expect.poll(() => sheet.count()).toBe(0);
  await page
    .getByRole('button', { name: 'Display options', exact: true })
    .click();
  expect(
    await page.getByRole('button', { name: 'Order Descending' }).isVisible()
  ).toBe(true);
});

test('secondary filter fields remain ordered and clear closes the panel', async ({
  page,
}) => {
  await page.goto('/filter-presentation');
  const toggle = page.getByRole('button', {
    name: 'Filters 1 active',
    exact: true,
  });
  await toggle.click();
  const secondary = page.getByRole('group', {
    name: 'All filters',
    exact: true,
  });
  const labels = await secondary
    .getByRole('button')
    .evaluateAll(elements =>
      elements.map(
        element =>
          element.querySelector<HTMLElement>('.altertable-picker-value')
            ?.innerText ?? (element as HTMLElement).innerText
      )
    );
  expect(labels).toEqual([
    'All',
    'All',
    'Any',
    'All',
    'All',
    'At least 100',
    'Any',
  ]);
  await secondary
    .getByRole('button', { name: 'Billing status All', exact: true })
    .click();
  await page.getByRole('option', { name: 'Overdue', exact: true }).click();
  await secondary
    .getByRole('button', { name: 'Account owner All', exact: true })
    .click();
  await page.getByRole('option', { name: 'Amira', exact: true }).click();
  await page.getByRole('option', { name: 'Jonas', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect.poll(() => page.getByRole('listbox').count()).toBe(0);
  await expect
    .poll(() =>
      page
        .getByRole('grid', { includeHidden: true })
        .getByRole('row', { includeHidden: true })
        .count()
    )
    .toBe(2);
  expect(
    await page
      .getByRole('button', {
        name: 'Filters 3 active',
        exact: true,
        includeHidden: true,
      })
      .count()
  ).toBe(1);
  await page
    .getByRole('dialog', { name: 'Filters', exact: true })
    .getByRole('button', { name: 'Clear', exact: true })
    .click();
  await expect.poll(() => secondary.count()).toBe(0);
  const closed = page.getByRole('button', {
    name: 'Filters',
    exact: true,
  });
  expect(await closed.getAttribute('aria-expanded')).toBe('false');
  await expect
    .poll(() => closed.evaluate(element => element === document.activeElement))
    .toBe(true);
  await expect
    .poll(() => page.getByRole('grid').getByRole('row').count())
    .toBe(9);
  await closed.click();
  expect(
    await secondary
      .getByRole('button', { name: 'Billing status All', exact: true })
      .count()
  ).toBe(1);
  expect(
    await secondary
      .getByRole('button', { name: 'Account owner All', exact: true })
      .count()
  ).toBe(1);
});

test('search-only and display-only views never offer a filter Clear action', async ({
  page,
}) => {
  for (const mode of ['searchOnly', 'displayOnly']) {
    await page.goto(`/filter-presentation?${mode}&q=Beacon`);
    await expect
      .poll(() => page.getByRole('grid').getByRole('row').count())
      .toBe(2);
    expect(
      await page.getByRole('button', { name: 'Clear', exact: true }).count()
    ).toBe(0);
    if (mode === 'searchOnly')
      expect(
        await page
          .getByRole('group', { name: 'View controls', exact: true })
          .count()
      ).toBe(0);
    else
      expect(
        await page
          .getByRole('button', { name: 'Display options', exact: true })
          .count()
      ).toBe(1);
  }
});

test('hidden control regions leave no empty row between the header and content', async ({
  page,
}) => {
  await page.goto('/filters?hideControls');
  const main = page.getByRole('main');
  const header = await main
    .locator('header')
    .filter({
      has: page.getByRole('heading', { name: 'Filter workflows', exact: true }),
    })
    .boundingBox();
  const result = await page
    .getByRole('region', { name: 'Result', exact: true })
    .boundingBox();
  const gap = await main.evaluate(element =>
    parseFloat(getComputedStyle(element).rowGap)
  );
  expect(result!.y - header!.y - header!.height).toBeCloseTo(gap, 0);
  expect(await page.getByRole('combobox').count()).toBe(0);
  expect(
    await page.getByRole('button', { name: 'Display Alpha' }).count()
  ).toBe(0);
});

test('automatic filters retain separate search controls and URL state', async ({
  page,
}) => {
  await page.goto('/filters');
  const search = page.getByRole('group', { name: 'Search filters' });
  const filters = page.getByRole('group', {
    name: 'View controls',
    exact: true,
  });
  expect(
    await search.getByRole('combobox', { name: 'Search', exact: true }).count()
  ).toBe(1);
  expect(await filters.getByRole('combobox').count()).toBe(0);
  expect(
    await search.getByRole('button', { name: 'Display Alpha' }).count()
  ).toBe(0);
  const displayed = page.getByRole('status', { name: 'Displayed filters' });
  await search.getByRole('combobox').fill('France');
  await search.getByRole('combobox').press('Enter');
  await expect
    .poll(async () => decode(await displayed.textContent()).search)
    .toBe('France');
  expect(new URL(page.url()).searchParams.get('q')).toBe('France');
  await choose(page, filters, 'Display', 'Beta');
  await expect
    .poll(async () => decode(await displayed.textContent()).choice)
    .toBe('b');
  await filters.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect
    .poll(async () => decode(await displayed.textContent()).search)
    .toBe('France');
  expect(await search.getByRole('combobox').inputValue()).toBe('France');
  await expect
    .poll(() =>
      filters
        .getByRole('button', { name: /^Filters/ })
        .evaluate(element => element === document.activeElement)
    )
    .toBe(true);
});

test('hiding filters preserves their URL values and leaves automatic search available', async ({
  page,
}) => {
  await page.goto('/filters?hideFilters&choice=b');
  const search = page.getByRole('combobox', { name: 'Search', exact: true });
  expect(await search.isVisible()).toBe(true);
  expect(
    await page
      .getByRole('group', { name: 'View controls', exact: true })
      .count()
  ).toBe(0);
  const displayed = page.getByRole('status', { name: 'Displayed filters' });
  await expect
    .poll(async () => decode(await displayed.textContent()).choice)
    .toBe('b');
  await search.fill('France');
  await search.press('Enter');
  await expect
    .poll(async () => decode(await displayed.textContent()).search)
    .toBe('France');
  expect(new URL(page.url()).searchParams.get('choice')).toBe('b');
});

test('hiding search preserves its URL value and leaves filters available', async ({
  page,
}) => {
  await page.goto('/filters?hideSearch&q=France');
  const displayed = page.getByRole('status', { name: 'Displayed filters' });
  await expect
    .poll(async () => decode(await displayed.textContent()).search)
    .toBe('France');
  expect(await page.getByRole('combobox').count()).toBe(0);
  await choose(page, page, 'Display', 'Beta');
  await expect
    .poll(async () => decode(await displayed.textContent()).choice)
    .toBe('b');
  expect(new URL(page.url()).searchParams.get('q')).toBe('France');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect
    .poll(async () => decode(await displayed.textContent()).search)
    .toBe('France');
});

test('generated search has its own row above filters with consistent hover borders', async ({
  page,
}) => {
  await page.goto('/filters');
  const search = page.getByRole('group', { name: 'Search filters' });
  const field = search.getByRole('combobox').locator('..');
  const display = page.getByRole('button', { name: 'Display Alpha' });
  const country = page.getByRole('button', {
    name: 'Country All',
    exact: true,
  });
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 900 });
    const searchBox = await search.boundingBox();
    const fieldBox = await field.boundingBox();
    const filterBox = await display.boundingBox();
    expect(fieldBox!.width).toBeCloseTo(Math.min(searchBox!.width, 400), 0);
    expect(searchBox!.y + searchBox!.height).toBeLessThan(filterBox!.y);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await field.hover();
  const border = await field.evaluate(
    element => getComputedStyle(element).borderColor
  );
  for (const control of [display, country]) {
    await control.hover();
    await expect
      .poll(() =>
        control.evaluate(element => getComputedStyle(element).borderColor)
      )
      .toBe(border);
  }
});

test('visible single choices, independent choices, and numeric fields preserve their distinct values', async ({
  page,
}) => {
  await page.goto('/controls');
  const region = page.getByRole('region', { name: 'Filter primitives' });
  function values() {
    return region
      .getByRole('status', { name: 'Primitive values' })
      .textContent();
  }
  const currency = region.getByRole('button', { name: /^Currency / });
  await currency.focus();
  await currency.press('ArrowDown');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect.poll(async () => decode(await values()).currency).toBe('usd');
  await expect
    .poll(() =>
      currency.evaluate(element => element === document.activeElement)
    )
    .toBe(true);
  const controlHeight = await region
    .getByRole('button', { name: 'Currency US dollar', exact: true })
    .evaluate(element => element.getBoundingClientRect().height);
  for (const name of ['Cancel', 'Apply filters'])
    expect(
      await region
        .getByRole('button', { name, exact: true })
        .evaluate(element => element.getBoundingClientRect().height)
    ).toBe(controlHeight);
  const radios = region.getByRole('radiogroup', { name: 'Metric' });
  await radios.getByRole('radio', { name: 'Orders', exact: true }).focus();
  await page.keyboard.press('ArrowDown');
  expect(
    await radios
      .getByRole('radio', { name: 'Revenue', exact: true })
      .isChecked()
  ).toBe(true);
  await region.getByRole('radio', { name: 'Monthly', exact: true }).focus();
  await page.keyboard.press('Space');
  await region.getByRole('checkbox', { name: 'Pending', exact: true }).check();
  expect(decode(await values())).toMatchObject({
    currency: 'usd',
    metric: 'revenue',
    grouping: 'monthly',
    states: ['paid', 'pending'],
    threshold: 0,
  });
  const threshold = region.getByLabel('Threshold');
  await threshold.fill('2.5');
  await threshold.press('Tab');
  await expect.poll(async () => decode(await values()).threshold).toBe(2.5);
  await threshold.fill('');
  await threshold.press('Tab');
  await expect.poll(async () => decode(await values()).threshold).toBeNull();
  const range = region.getByRole('group', { name: 'Order amount' });
  await range.getByLabel('Minimum').fill('10');
  await range.getByLabel('Minimum').press('Tab');
  await range.getByLabel('Maximum').fill('5');
  await range.getByLabel('Maximum').press('Tab');
  expect(await range.getByRole('alert').textContent()).toBe(
    'Minimum must not exceed maximum.'
  );
  expect(decode(await values()).range).toEqual({ min: 10 });
  await range.getByLabel('Maximum').fill('20');
  await range.getByLabel('Maximum').press('Tab');
  await expect
    .poll(async () => decode(await values()).range)
    .toEqual({ min: 10, max: 20 });
});

test('generated filters apply typed predicates and clear restrictions atomically across URL history', async ({
  page,
}) => {
  await page.goto('/filters');
  const displayed = page.getByRole('status', { name: 'Displayed filters' });
  await expect
    .poll(async () => decode(await displayed.textContent()).active)
    .toEqual({ kind: 'is', value: true });
  await choose(page, page, 'Active', 'No');
  await expect
    .poll(async () => decode(await displayed.textContent()).active)
    .toEqual({ kind: 'is', value: false });
  await choose(page, page, 'Display', 'Beta');
  await page.getByRole('button', { name: 'Tags None', exact: true }).click();
  await page
    .getByRole('listbox', { name: 'Tags values' })
    .getByRole('option', { name: 'Alpha', exact: true })
    .click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const beforeNumberEdit = page.url();
  await page
    .getByRole('button', { name: 'Amount At least 10', exact: true })
    .click();
  const panel = page.getByRole('dialog', {
    name: 'Amount filter',
    exact: true,
  });
  await choose(page, panel, 'Condition', 'At least');
  const amount = panel.getByLabel('Value', { exact: true });
  await amount.fill('0');
  await amount.press('Tab');
  expect(page.url()).toBe(beforeNumberEdit);
  expect(decode(await displayed.textContent()).amount).toEqual({
    kind: 'range',
    min: 10,
  });
  await panel.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page
    .getByRole('button', { name: 'Amount At least 10', exact: true })
    .click();
  await choose(page, panel, 'Condition', 'At least');
  await amount.fill('0');
  await amount.press('Tab');
  await panel.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect
    .poll(async () => decode(await displayed.textContent()).amount)
    .toEqual({ kind: 'comparison', operator: 'gte', value: 0 });
  await page
    .getByRole('button', { name: 'Amount At least 0', exact: true })
    .click();
  await choose(page, panel, 'Condition', 'Between');
  await panel.getByLabel('Minimum', { exact: true }).fill('10');
  await panel.getByLabel('Minimum', { exact: true }).press('Tab');
  await panel.getByLabel('Maximum', { exact: true }).fill('5');
  await panel.getByLabel('Maximum', { exact: true }).press('Tab');
  expect(
    await panel.getByRole('button', { name: 'Apply', exact: true }).isDisabled()
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => panel.count()).toBe(0);
  expect(decode(await displayed.textContent()).amount).toEqual({
    kind: 'comparison',
    operator: 'gte',
    value: 0,
  });
  await page.getByRole('button', { name: 'Country All', exact: true }).click();
  await page.getByRole('option', { name: 'France', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await choose(page, page, 'Country matching', 'Exclude');
  await expect
    .poll(async () => decode(await displayed.textContent()).country.kind)
    .toBe('exclude');
  const countryButton = page.getByRole('button', {
    name: 'Country France',
    exact: true,
  });
  const clear = page.getByRole('button', {
    name: 'Clear',
    exact: true,
  });
  const height = await countryButton.evaluate(
    element => element.getBoundingClientRect().height
  );
  expect(
    await clear.evaluate(element => element.getBoundingClientRect().height)
  ).toBe(height);
  expect(
    await page.getByRole('button', { name: 'Reset filters' }).count()
  ).toBe(0);
  expect(await clear.textContent()).toBe('Clear');
  expect(await clear.locator('svg').count()).toBe(0);
  const selectedURL = page.url();
  expect(
    await page
      .getByRole('button', { name: 'Clear country', exact: true })
      .count()
  ).toBe(0);
  expect(await page.getByRole('list', { name: 'Active filters' }).count()).toBe(
    0
  );
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect
    .poll(async () => decode(await displayed.textContent()))
    .toMatchObject({
      amount: { kind: 'all' },
      active: { kind: 'all' },
      country: { kind: 'all' },
      choice: 'b',
      tags: ['a'],
    });
  expect(await page.getByRole('list', { name: 'Active filters' }).count()).toBe(
    0
  );
  await page.goBack();
  await expect.poll(() => page.url()).toBe(selectedURL);
  await expect
    .poll(async () => decode(await displayed.textContent()).country.kind)
    .toBe('exclude');
  await page.goto('/filters');
  await expect
    .poll(async () => decode(await displayed.textContent()))
    .toEqual({
      search: '',
      choice: 'a',
      tags: [],
      amount: { kind: 'range', min: 10 },
      active: { kind: 'is', value: true },
      country: { kind: 'all' },
    });
  await page.reload();
  await expect
    .poll(async () => decode(await displayed.textContent()).amount)
    .toEqual({ kind: 'range', min: 10 });
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.getByRole('button', { name: 'Amount Any', exact: true }).click();
  await choose(page, panel, 'Condition', 'Between');
  await panel.getByRole('button', { name: 'Apply', exact: true }).click();
  expect(await panel.getByRole('alert').textContent()).toBe(
    'Enter at least one bound.'
  );
  for (const bound of ['Minimum', 'Maximum']) {
    expect(
      await panel
        .getByLabel(bound, { exact: true })
        .getAttribute('aria-invalid')
    ).toBe('true');
  }
  await choose(page, panel, 'Condition', 'Equals');
  await panel.getByRole('button', { name: 'Apply', exact: true }).click();
  expect(await panel.getByRole('alert').textContent()).toBe('Enter a value.');
  const amountValue = panel.getByLabel('Value', { exact: true });
  expect(await amountValue.getAttribute('aria-invalid')).toBe('true');
  await amountValue.fill('5');
  await amountValue.blur();
  expect(await amountValue.getAttribute('aria-invalid')).toBeNull();
  await panel.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect
    .poll(async () => decode(await displayed.textContent()).amount)
    .toEqual({ kind: 'comparison', operator: 'eq', value: 5 });
});

test('mobile numeric entry and compact selects enforce the shared 16px minimum', async ({
  mobilePage: page,
}) => {
  await page.goto('/controls');
  const region = page.getByRole('region', { name: 'Filter primitives' });
  for (const field of [
    region.getByRole('button', { name: /^Currency / }),
    region.getByLabel('Threshold'),
  ])
    expect(
      await field.evaluate(element =>
        parseFloat(getComputedStyle(element).fontSize)
      )
    ).toBeGreaterThanOrEqual(16);
});

test('automatic search shortcuts select queries, preserve typing and restore focus', async ({
  page,
}) => {
  await page.goto('/filter-presentation?spend=all&q=Beacon');
  const search = page.getByRole('searchbox', {
    name: 'Search customers',
    exact: true,
  });
  const display = page.getByRole('button', {
    name: 'Display options',
    exact: true,
  });
  await display.focus();
  await page.keyboard.press('Control+k');
  expect(
    await search.evaluate(element => element === document.activeElement)
  ).toBe(true);
  expect(
    await search.evaluate(element => {
      const input = element as ComponentRef<'input'>;
      return [input.selectionStart, input.selectionEnd];
    })
  ).toEqual([0, 6]);
  await search.press('Escape');
  await expect.poll(() => search.inputValue()).toBe('');
  expect(
    await search.evaluate(element => element === document.activeElement)
  ).toBe(true);
  await search.press('Escape');
  expect(
    await display.evaluate(element => element === document.activeElement)
  ).toBe(true);
  await page.keyboard.press('/');
  expect(
    await search.evaluate(element => element === document.activeElement)
  ).toBe(true);
  await search.press('/');
  await expect.poll(() => search.inputValue()).toBe('/');
  await page
    .getByRole('button', { name: 'Clear search customers', exact: true })
    .click();
  await expect.poll(() => search.inputValue()).toBe('');
  expect(
    await search.evaluate(element => element === document.activeElement)
  ).toBe(true);
  await display.focus();
  await page.keyboard.press('Meta+k');
  expect(
    await search.evaluate(element => element === document.activeElement)
  ).toBe(true);
  await search.press('Escape');
  await display.click();
  const sort = page.getByRole('button', {
    name: 'Sort by Monthly spend',
    exact: true,
  });
  await sort.focus();
  await page.keyboard.press('Control+k');
  expect(
    await sort.evaluate(element => element === document.activeElement)
  ).toBe(true);
  await page.keyboard.press('Escape');
  await page.goto('/filter-presentation?searchOnly&hideSearch');
  await page.keyboard.press('/');
  expect(await page.getByRole('searchbox').count()).toBe(0);
});

test('slash search shortcut accepts the Shift modifier required by AZERTY', async ({
  page,
}) => {
  await page.goto('/filter-presentation?spend=all');
  const display = page.getByRole('button', {
    name: 'Display options',
    exact: true,
  });
  const search = page.getByRole('searchbox', {
    name: 'Search customers',
    exact: true,
  });
  await display.focus();
  if (isChromium(page)) {
    // AZERTY types "/" with Shift and the Period key; emulate that trusted key press.
    const session = await page.context().newCDPSession(page);
    for (const type of ['keyDown', 'keyUp'] as const)
      await session.send('Input.dispatchKeyEvent', {
        type,
        key: '/',
        code: 'Period',
        text: type === 'keyDown' ? '/' : undefined,
        modifiers: 8,
        windowsVirtualKeyCode: 190,
      });
  } else {
    // Other engines cannot emit a layout-specific key, so cover the plain shortcut.
    await page.keyboard.press('Slash');
  }
  expect(
    await search.evaluate(element => element === document.activeElement)
  ).toBe(true);
  expect(await search.inputValue()).toBe('');
  await search.press('Escape');
  expect(
    await display.evaluate(element => element === document.activeElement)
  ).toBe(true);
  await page.keyboard.press('Shift+Slash');
  expect(
    await display.evaluate(element => element === document.activeElement)
  ).toBe(true);
});

test('widget heading count follows displayed customer results including zero', async ({
  page,
}) => {
  await page.goto('/filter-presentation?spend=all');
  const heading = page.getByRole('heading', { name: 'Customers', exact: true });
  await expect.poll(() => heading.textContent()).toContain('8');
  const search = page.getByRole('searchbox', {
    name: 'Search customers',
    exact: true,
  });
  await search.fill('Beacon');
  await search.press('Enter');
  await expect.poll(() => heading.textContent()).toContain('1');
  await expect
    .poll(() => page.getByRole('grid').getByRole('row').count())
    .toBe(2);
  await search.fill('No matching customer');
  await search.press('Enter');
  await expect.poll(() => heading.textContent()).toContain('0');
  expect(
    await page
      .getByRole('grid')
      .getByText('No matching customers', { exact: true })
      .isVisible()
  ).toBe(true);
  await search.press('Escape');
  await expect.poll(() => heading.textContent()).toContain('8');
});

test('Filters button opens the complete sheet and Escape restores focus', async ({
  page,
}) => {
  await page.goto('/filter-presentation?spend=all');
  const trigger = page.getByRole('button', {
    name: /^Filters/,
  });
  const apple = await page.evaluate(() =>
    /Macintosh|Mac OS X|iPhone|iPad/.test(navigator.userAgent)
  );
  await trigger.focus();
  expect(await trigger.getAttribute('aria-keyshortcuts')).toBeNull();
  await page.keyboard.press(apple ? 'Meta+Shift+f' : 'Control+Shift+f');
  expect(
    await page.getByRole('dialog', { name: 'Filters', exact: true }).count()
  ).toBe(0);
  await trigger.click();
  const sheet = page.getByRole('dialog', { name: 'Filters', exact: true });
  await expect.poll(() => sheet.isVisible()).toBe(true);
  expect(
    await sheet
      .getByRole('button', { name: 'Country All', exact: true })
      .isVisible()
  ).toBe(true);
  expect(
    await sheet.getByRole('button', { name: 'Sort by Monthly spend' }).count()
  ).toBe(0);
  await sheet.getByRole('button', { name: 'Country All', exact: true }).click();
  await page.getByRole('option', { name: 'France', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect.poll(() => page.getByRole('listbox').count()).toBe(0);
  expect(await sheet.isVisible()).toBe(true);
  await sheet
    .getByRole('button', { name: 'Monthly spend (€) Any', exact: true })
    .click();
  const number = page.getByRole('dialog', {
    name: 'Monthly spend (€) filter',
    exact: true,
  });
  await choose(page, number, 'Condition', 'At least');
  await number.getByLabel('Value', { exact: true }).fill('1000');
  await number.getByLabel('Value', { exact: true }).press('Tab');
  await number.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect.poll(() => number.count()).toBe(0);
  expect(await sheet.isVisible()).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => sheet.count()).toBe(0);
  await expect
    .poll(() => trigger.evaluate(element => element === document.activeElement))
    .toBe(true);
  expect(
    await page
      .getByRole('button', { name: 'Country France', exact: true })
      .isVisible()
  ).toBe(true);
});

test('filter actions stay balanced with long selections and Done preserves filters', async ({
  page,
}) => {
  await page.goto('/filter-presentation?spend=all');
  await page.addStyleTag({
    content: ':root { --atbl-type-label-size: 17px; }',
  });
  const controls = page.getByRole('group', {
    name: 'View controls',
    exact: true,
  });
  await controls
    .getByRole('button', { name: 'Country All', exact: true })
    .click();
  for (const country of ['France', 'Germany', 'United Kingdom']) {
    await page.getByRole('option', { name: country, exact: true }).click();
  }
  await page.keyboard.press('Escape');
  await controls
    .getByRole('button', { name: 'Segment All', exact: true })
    .click();
  await page.getByRole('option', { name: 'Enterprise', exact: true }).click();
  const filtersButton = controls.getByRole('button', { name: /^Filters/ });
  const display = controls.getByRole('button', {
    name: 'Display options',
    exact: true,
  });
  for (const width of [736, 600, 375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    const inputBox = await filtersButton.boundingBox();
    const displayBox = await display.boundingBox();
    expect(Math.abs(inputBox!.y - displayBox!.y)).toBeLessThan(1);
    const clearBox = await controls
      .getByRole('button', { name: 'Clear', exact: true })
      .boundingBox();
    const lastFilterBox = await controls
      .getByRole('button', { name: 'Segment Enterprise', exact: true })
      .boundingBox();
    expect(clearBox!.y).toBeGreaterThanOrEqual(lastFilterBox!.y);
    if (Math.abs(clearBox!.y - lastFilterBox!.y) < 1)
      expect(clearBox!.x).toBeGreaterThanOrEqual(
        lastFilterBox!.x + lastFilterBox!.width
      );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
  }
  await controls.getByRole('button', { name: /^Filters(?: \d|$)/ }).click();
  const sheet = page.getByRole('dialog', { name: /^Filters(?: \(|$)/ });
  const clear = sheet.getByRole('button', { name: 'Clear', exact: true });
  const show = sheet.getByRole('button', { name: 'Done', exact: true });
  // The sheet may still be entering, so wait for the two actions to settle side by side.
  await expect
    .poll(async () => {
      const [clearBox, showBox] = await Promise.all([
        clear.boundingBox(),
        show.boundingBox(),
      ]);
      return (
        showBox!.x - clearBox!.x - clearBox!.width > 0 &&
        Math.abs(clearBox!.y - showBox!.y) < 1
      );
    })
    .toBe(true);
  const selectedURL = page.url();
  await show.click();
  await expect.poll(() => sheet.count()).toBe(0);
  expect(page.url()).toBe(selectedURL);
  await controls.getByRole('button', { name: 'Clear', exact: true }).click();
  await controls.getByRole('button', { name: /^Filters(?: \d|$)/ }).click();
  // Clearing commits asynchronously, so the reopened sheet may still list the old filters.
  await expect.poll(() => clear.isDisabled()).toBe(true);
  expect(await show.isEnabled()).toBe(true);
});

test('filter bar leads with the sheet and summarizes active secondary filters', async ({
  page,
}) => {
  await page.goto('/filter-presentation?spend=all');
  const controls = page.getByRole('group', {
    name: 'View controls',
    exact: true,
  });
  const buttons = controls.getByRole('button');
  expect(await buttons.first().textContent()).toBe('Filters');
  await page
    .getByRole('searchbox', { name: 'Search customers', exact: true })
    .fill('Beacon');
  expect(
    await controls.getByRole('button', { name: 'Filters', exact: true }).count()
  ).toBe(1);
  await controls
    .getByRole('button', { name: 'Segment All', exact: true })
    .click();
  await page.getByRole('option', { name: 'Enterprise', exact: true }).click();
  await controls
    .getByRole('button', { name: 'Filters 1 active', exact: true })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Filters', exact: true });
  await choose(page, sheet, 'Active account', 'No');
  await sheet.getByRole('button', { name: 'Done', exact: true }).click();
  await expect.poll(() => sheet.count()).toBe(0);
  expect(
    await controls
      .getByRole('button', { name: 'Filters 2 active', exact: true })
      .count()
  ).toBe(1);
  expect(
    await page.getByRole('group', { name: 'Active toolbar filters' }).count()
  ).toBe(1);
  expect(
    await page
      .getByRole('button', {
        name: 'Active account No',
        exact: true,
      })
      .count()
  ).toBe(1);
  await controls
    .getByRole('button', { name: 'Filters 2 active', exact: true })
    .click();
  await expect
    .poll(() =>
      sheet
        .getByRole('button', { name: 'Active account No', exact: true })
        .isVisible()
    )
    .toBe(true);
  // Done shows no keyboard shortcut hint beside its label.
  expect(
    await sheet.getByRole('button', { name: 'Done', exact: true }).innerText()
  ).toBe('Done');
  await choose(page, sheet, 'Active account', 'Any');
  await sheet.getByRole('button', { name: 'Done', exact: true }).click();
  expect(
    await controls
      .getByRole('button', { name: 'Filters 1 active', exact: true })
      .count()
  ).toBe(1);
  expect(
    await controls
      .getByRole('button', { name: 'Segment Enterprise', exact: true })
      .isVisible()
  ).toBe(true);
});

test('empty customer results recover only their filters and preserve display options', async ({
  page,
}) => {
  await page.goto(
    '/filter-presentation?spend=all&active=false&q=Foundry&sort=name&direction=asc'
  );
  const customers = page.getByRole('region', {
    name: 'Customers',
    exact: true,
  });
  await expect
    .poll(() => customers.getByRole('heading').textContent())
    .toContain('0');
  await customers
    .getByRole('button', { name: 'Clear filters', exact: true })
    .click();
  await expect
    .poll(() => customers.getByRole('heading').textContent())
    .toContain('1');
  const params = new URL(page.url()).searchParams;
  expect(params.get('sort')).toBe('name');
  expect(params.get('direction')).toBe('asc');
  expect(params.get('q')).toBe('Foundry');
  expect(params.get('active')).toBeNull();
  expect(
    await customers
      .getByRole('button', { name: 'Clear filters', exact: true })
      .count()
  ).toBe(0);
});

test('left filter sheet clears predicates while preserving search and display settings', async ({
  page,
}) => {
  await page.goto(
    '/filter-presentation?spend=all&active=false&q=Foundry&sort=name'
  );
  const controls = page.getByRole('group', {
    name: 'View controls',
    exact: true,
  });
  await controls
    .getByRole('button', { name: 'Filters 1 active', exact: true })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Filters', exact: true });
  await expect.poll(() => sheet.boundingBox().then(box => box?.x)).toBe(0);
  // Clicking the backdrop to the right closes a left-side sheet.
  await page.mouse.click(700, 400);
  await expect.poll(() => sheet.count()).toBe(0);
  await controls
    .getByRole('button', { name: 'Filters 1 active', exact: true })
    .click();
  await sheet.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect.poll(() => sheet.count()).toBe(0);
  await expect
    .poll(() =>
      page
        .getByRole('heading', { name: 'Customers', exact: true })
        .textContent()
    )
    .toContain('1');
  const params = new URL(page.url()).searchParams;
  expect(params.get('q')).toBe('Foundry');
  expect(params.get('sort')).toBe('name');
  expect(params.get('active')).toBeNull();
  expect(
    await controls.getByRole('button', { name: 'Clear', exact: true }).count()
  ).toBe(0);
});

test('floating summaries open the Filters sheet and preserve unrelated variables when cleared', async ({
  page,
}) => {
  await page.goto(
    '/filter-presentation?spend=all&q=Foundry&active=false&sort=name&direction=asc'
  );
  await scrollPastToolbar(page);
  const summaries = page.getByRole('group', {
    name: 'Active filters',
    exact: true,
  });
  await summaries
    .getByRole('button', {
      name: 'Open filters: Active account No',
      exact: true,
    })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Filters', exact: true });
  await choose(page, sheet, 'Active account', 'Yes');
  await expect
    .poll(() => new URL(page.url()).searchParams.get('active'))
    .toBe('true');
  await sheet.getByRole('button', { name: 'Done', exact: true }).click();
  await summaries
    .getByRole('button', { name: 'Clear filters', exact: true })
    .click();
  await expect.poll(() => summaries.count()).toBe(0);
  const params = new URL(page.url()).searchParams;
  expect(params.get('q')).toBe('Foundry');
  expect(params.get('sort')).toBe('name');
  expect(params.get('direction')).toBe('asc');
  expect(params.has('active')).toBe(false);
  await expect
    .poll(() =>
      page
        .getByRole('button', { name: 'Filters', exact: true })
        .evaluate(element => element === document.activeElement)
    )
    .toBe(true);
});

test('floating summaries scroll within their bar and reopen the same sheet for multiple selections', async ({
  page,
}) => {
  const params = new URLSearchParams({
    spend: 'all',
    owner: JSON.stringify({
      kind: 'include',
      members: [
        ['v', 'Amira'],
        ['v', 'Jonas'],
        ['v', 'Lea'],
      ],
    }),
  });
  await page.goto(`/filter-presentation?${params}`);
  await scrollPastToolbar(page);
  const summaries = page.getByRole('group', {
    name: 'Active filters',
    exact: true,
  });
  await summaries
    .getByRole('button', {
      name: 'Open filters: Account owner Amira, Jonas, Lea',
      exact: true,
    })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Filters', exact: true });
  await sheet
    .getByRole('button', {
      name: 'Account owner Amira, Jonas, Lea',
      exact: true,
    })
    .click();
  await page.getByRole('option', { name: 'Jonas', exact: true }).click();
  await expect
    .poll(() => new URL(page.url()).searchParams.get('owner'))
    .not.toContain('Jonas');
  await page.keyboard.press('Escape');
  await sheet.getByRole('button', { name: 'Done', exact: true }).click();
  await page.setViewportSize({ width: 360, height: 320 });
  await scrollPastToolbar(page);
  expect(
    await summaries.evaluate(
      element => element.scrollWidth <= element.clientWidth
    )
  ).toBe(true);
  await summaries
    .getByRole('button', { name: 'Clear filters', exact: true })
    .click();
  await expect.poll(() => summaries.count()).toBe(0);
  expect(new URL(page.url()).searchParams.has('owner')).toBe(false);
});

test('a calendar in a filter sheet can float beyond the sheet without clipping', async ({
  page,
}) => {
  await page.goto('/time-app');
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Filters', exact: true });
  await sheet.getByRole('combobox', { name: 'Date range' }).click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  const calendar = page
    .getByRole('dialog')
    .filter({ has: page.getByRole('grid') })
    .filter({ hasNot: page.getByRole('button', { name: 'Done' }) });
  const bounds = await calendar.boundingBox();
  expect(bounds!.width).toBeGreaterThan(300);
  const sheetBounds = await sheet.boundingBox();
  expect(bounds!.x + bounds!.width).toBeGreaterThan(
    sheetBounds!.x + sheetBounds!.width
  );
  const lastDay = calendar.getByRole('gridcell').last();
  const lastDayBounds = await lastDay.boundingBox();
  expect(lastDayBounds!.x + lastDayBounds!.width).toBeLessThanOrEqual(
    page.viewportSize()!.width
  );
  // The sheet does not clip the overflowing calendar: its last day still receives the pointer.
  await lastDay.hover({ trial: true, timeout: 2000 });
  await page.keyboard.press('Escape');
  await expect.poll(() => calendar.count()).toBe(0);
  expect(await sheet.isVisible()).toBe(true);
});

test('Apply and Enter work where the host forbids form submission', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  // The same restriction as the frame that hosts serve apps in.
  await page.route(
    url => ['/filters', '/datetime'].includes(url.pathname),
    async route => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'content-security-policy': 'sandbox allow-scripts allow-same-origin',
        },
      });
    }
  );
  await page.goto('/filters');
  const panel = page.getByRole('dialog', { name: 'Amount filter' });
  await page.getByRole('button', { name: 'Amount At least 10' }).click();
  await choose(page, panel, 'Condition', 'Equals');
  await panel.getByLabel('Value', { exact: true }).fill('5');
  await panel.getByRole('button', { name: 'Apply', exact: true }).click();
  await page.getByRole('button', { name: 'Amount Equals 5' }).click();
  await panel.getByLabel('Value', { exact: true }).fill('7');
  await panel.getByLabel('Value', { exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Amount Equals 7' }).waitFor();
  expect(await panel.count()).toBe(0);

  await page.goto('/datetime?controls');
  const input = page.getByRole('combobox', { name: 'Custom period' });
  const output = page.getByRole('status', { name: 'Custom selection' });
  const apply = page.getByRole('button', { name: 'Apply', exact: true });
  await input.click();
  await page
    .getByRole('option', { name: 'Past 24 hours', exact: true })
    .click();
  await input.click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  await apply.click();
  await expect
    .poll(() => output.textContent())
    .not.toContain('RELATIVE_ANCHOR');
  await input.click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  await page.getByLabel('Start time').fill('9:30');
  await page.getByLabel('Start time').press('Enter');
  await expect.poll(() => output.textContent()).toContain('T09:30:00.000Z');
  expect(errors).toEqual([]);
});
