import type { Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

async function openPanel(page: Page, name: string) {
  await page
    // A table's title counts its rows.
    .getByRole('button', { name: new RegExp(`^Explore ${name}( \\d+)?$`) })
    .click();
  const panel = page.getByRole('dialog', { name, exact: true });
  await panel.waitFor();
  return panel;
}
type Panel = Awaited<ReturnType<typeof openPanel>>;
function path(panel: Panel) {
  return panel
    .getByRole('navigation', { name: 'Exploration path' })
    .getByRole('listitem')
    .allInnerTexts();
}
function tabs(panel: Panel) {
  return panel
    .getByRole('tablist', { name: 'Explore by' })
    .getByRole('tab')
    .allInnerTexts();
}
function currentTab(panel: Panel) {
  return panel.getByRole('tab', { selected: true }).innerText();
}
function runs(page: Page) {
  return page.evaluate(() => document.body.dataset.runs);
}
/** The page's filters, without what an open panel keeps. */
function pageFilters(page: Page) {
  return [...new URL(page.url()).searchParams.keys()].filter(
    key => !key.startsWith('_')
  );
}
function total(scope: Page | Panel, value: string) {
  return scope.getByText(value, { exact: true }).first();
}

test('drilling narrows the panel alone, and Back and the path return', async ({
  page,
}) => {
  await page.goto('/explore-panel');
  await total(page, '336').waitFor();
  const panel = await openPanel(page, 'Revenue by region');
  await panel.getByRole('list', { name: 'Region list' }).waitFor();
  expect(await runs(page)).toBe('1');
  expect(await tabs(panel)).toEqual([
    'Overview',
    'Revenue by day',
    'Sales',
    'About',
  ]);
  // Nothing differs from the page yet.
  expect(await path(panel)).toEqual([]);
  expect(
    await panel.getByRole('button', { name: 'Apply to page' }).count()
  ).toBe(0);

  await panel.getByText('eu', { exact: true }).click();
  await expect.poll(() => path(panel)).toEqual(['Page filters', 'Europe']);
  // One region is left, so the reader moves on to what still splits it.
  expect(await currentTab(panel)).toBe('Revenue by day');
  await total(panel, '303').waitFor();
  expect(await runs(page)).toBe('2');
  expect(pageFilters(page)).toEqual([]);
  // Focus follows the drill: the row that had it may be gone.
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.textContent))
    .toBe('Europe');

  await page.goBack();
  await expect.poll(() => path(panel)).toEqual([]);
  await panel.getByText('us', { exact: true }).waitFor();
  await page.goForward();
  await expect.poll(() => path(panel)).toEqual(['Page filters', 'Europe']);
  expect(await currentTab(panel)).toBe('Revenue by day');
  // The path returns to the rows the reader picked from.
  await panel.getByRole('button', { name: 'Page filters' }).click();
  await expect.poll(() => path(panel)).toEqual([]);
  await panel.getByText('us', { exact: true }).waitFor();
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.textContent))
    .toBe('Overview');

  await panel.getByRole('button', { name: 'Close panel' }).click();
  await expect.poll(() => new URL(page.url()).search).toBe('');
});

test('a row with several linked columns offers each drill, by calendar day in the reporting zone', async ({
  page,
}) => {
  await page.goto('/explore-panel');
  const panel = await openPanel(page, 'Sales');
  await panel.getByRole('row').nth(3).getByRole('button').click();
  await page
    .getByRole('menuitem', { name: 'Drill into Mar 2, 2026', exact: true })
    .click();
  await expect.poll(() => path(panel)).toEqual(['Page filters', 'Mar 2, 2026']);
  await expect
    .poll(() => panel.getByRole('gridcell', { name: '2026-03-02' }).count())
    .toBe(2);
  expect(
    await panel.getByRole('gridcell', { name: '2026-03-01' }).count()
  ).toBe(0);
  // The day no longer narrows anything, so the row drills straight into its region.
  await panel.getByRole('row').nth(1).getByRole('button').click();
  await expect
    .poll(() => path(panel))
    .toEqual(['Page filters', 'Mar 2, 2026', 'Europe']);
  await panel.getByRole('button', { name: 'Mar 2, 2026', exact: true }).click();
  await expect.poll(() => path(panel)).toEqual(['Page filters', 'Mar 2, 2026']);
});

test('a metric panel changes with its own controls, and applies them to the page', async ({
  page,
}) => {
  await page.goto('/explore-panel');
  await total(page, '336').waitFor();
  const panel = await openPanel(page, 'Revenue');
  const region = panel
    .getByRole('group', { name: 'Panel filters' })
    .getByRole('button', { name: /^Region/ });
  await region.click();
  await page.getByRole('option', { name: 'America' }).click();
  await total(panel, '33').waitFor();
  expect(await path(panel)).toEqual(['Page filters', 'America']);
  expect(pageFilters(page)).toEqual([]);

  await panel.getByRole('button', { name: 'Apply to page' }).click();
  await expect
    .poll(() => page.getByRole('dialog', { name: 'Revenue' }).count())
    .toBe(0);
  await total(page, '33').waitFor();
  expect(pageFilters(page)).toEqual(['region']);
  expect(new URL(page.url()).searchParams.has('_explore')).toBe(false);
  await page.goBack();
  await expect
    .poll(() => new URL(page.url()).searchParams.has('_explore'))
    .toBe(true);
});

test('a link opens the same exploration and ignores what is not its own', async ({
  page,
}) => {
  await page.goto('/explore-panel');
  const panel = await openPanel(page, 'Revenue by region');
  await panel.getByText('us', { exact: true }).click();
  await expect.poll(() => path(panel)).toEqual(['Page filters', 'America']);
  const link = new URL(page.url());
  await page.goto(link.href);
  await expect.poll(() => path(panel)).toEqual(['Page filters', 'America']);
  await expect
    .poll(() => panel.getByText('eu', { exact: true }).count())
    .toBe(0);

  for (const steps of [
    'not json',
    '{"region":"x"}',
    '[1,null,{"_theme":"dark"},{"other":"x"},{"region":3}]',
  ]) {
    link.searchParams.set('_explore', steps);
    link.searchParams.set('_tab', 'unknown');
    await page.goto(link.href);
    await expect.poll(() => path(panel)).toEqual([]);
    await panel.getByText('eu', { exact: true }).waitFor();
  }
});

test('a figure is broken down by the widgets that share its term alone', async ({
  page,
}) => {
  await page.goto('/explore-panel');
  await total(page, '336').waitFor();
  const revenue = await openPanel(page, 'Revenue');
  expect(await tabs(revenue)).toEqual([
    'Revenue by region',
    'Revenue by day',
    'Sales',
    'About',
  ]);
  const before = await runs(page);
  for (const name of ['Revenue by day', 'Sales', 'Revenue by region']) {
    await revenue.getByRole('tab', { name, exact: true }).click();
    await total(revenue, '336').waitFor();
  }
  // Every breakdown reads the result the panel already has.
  expect(await runs(page)).toBe(before);
  await revenue.getByRole('tab', { name: 'About' }).click();
  await revenue.getByText('Paid sales.').waitFor();
  await revenue.getByText('1 SQL query').waitFor();
  await page.reload();
  await expect.poll(() => currentTab(revenue)).toBe('About');
  await revenue.getByRole('button', { name: 'Close panel' }).click();

  // The same query reads refunds, but revenue does not explain them.
  const refunds = await openPanel(page, 'Refunds');
  expect(await tabs(refunds)).toEqual(['Overview', 'About']);
  await total(refunds, '0').waitFor();
});

test('the panel opens on the view the page shows', async ({ page }) => {
  await page.goto('/explore-panel');
  await page
    .getByRole('radio', { name: 'Other' })
    .or(page.getByRole('tab', { name: 'Other' }))
    .click();
  const panel = await openPanel(page, 'Revenue by region');
  await panel.getByRole('list', { name: 'Other region list' }).waitFor();
});

test('a failed drill keeps the path and leaves the page alone', async ({
  page,
}) => {
  await page.goto('/explore-panel');
  await total(page, '336').waitFor();
  const panel = await openPanel(page, 'Revenue by region');
  await page.evaluate(() => {
    document.body.dataset.fail = 'true';
  });
  await panel.getByText('eu', { exact: true }).click();
  const failure = panel.getByRole('alert');
  await failure.waitFor({ timeout: 15_000 });
  expect(await path(panel)).toEqual(['Page filters', 'Europe']);
  await total(page, '336').waitFor();
  await page.evaluate(() => {
    delete document.body.dataset.fail;
  });
  await failure.getByRole('button', { name: 'Retry' }).click();
  await total(panel, '303').waitFor();
});

test('tabs meet, so a click between two never misses', async ({ page }) => {
  await page.goto('/explore-panel');
  const panel = await openPanel(page, 'Revenue by region');
  const list = panel.getByRole('tablist', { name: 'Explore by' });
  function reached() {
    return list.evaluate(element => {
      const tabs = [...element.querySelectorAll('[role="tab"]')].map(tab =>
        tab.getBoundingClientRect()
      );
      const { top, height } = tabs[0]!;
      const names = [];
      for (let x = tabs[0]!.left + 1; x < tabs.at(-1)!.right; x++)
        names.push(
          document
            .elementFromPoint(x, top + height / 2)
            ?.closest('[role="tab"]')?.textContent
        );
      return [...new Set(names)];
    });
  }
  // The panel slides in first.
  await expect.poll(reached).toEqual(await tabs(panel));
  expect(
    await list.evaluate(element => element.scrollWidth - element.clientWidth)
  ).toBe(0);
});
