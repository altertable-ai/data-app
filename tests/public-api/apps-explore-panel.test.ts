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
/** What the Breakdown tab splits the number by, besides the widget's own content. */
function splits(panel: Panel) {
  return panel
    .getByRole('region', { name: /^By / })
    .evaluateAll(sections => sections.map(each => each.ariaLabel));
}
function currentTab(panel: Panel) {
  return panel.getByRole('tab', { selected: true }).innerText();
}
/** How often each operation ran. */
async function runs(page: Page) {
  const names = await page.evaluate(() => document.body.dataset.runs ?? '');
  return Object.fromEntries(
    [...new Set(names.split(' '))].map(name => [
      name,
      names.split(' ').filter(each => each === name).length,
    ])
  );
}
const pageRuns = { totals: 1, regions: 1, days: 1, sold: 1 };
async function openPage(page: Page, search = '') {
  await page.goto(`/explore-panel${search}`);
  await total(page, '336').waitFor();
  await expect.poll(() => runs(page)).toEqual(pageRuns);
}
function answer(panel: Panel) {
  return panel.getByText(/accounts for|spread out|Nothing stands out/);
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
  await openPage(page);
  const panel = await openPanel(page, 'Revenue by region');
  await panel.getByRole('list', { name: 'Region list' }).waitFor();
  // The widget comes first, then what else splits its number, days before the rest.
  expect(await tabs(panel)).toEqual(['Breakdown', 'About']);
  expect(await splits(panel)).toEqual(['By Day', 'By Channel']);
  await panel.getByText('Ads', { exact: true }).waitFor();
  // Without a comparison, no part is new.
  expect(await panel.getByText('New', { exact: true }).count()).toBe(0);
  // Only the breakdown that the page does not show had to run.
  await expect.poll(() => runs(page)).toEqual({ ...pageRuns, channels: 1 });
  // Nothing differs from the page yet.
  expect(await path(panel)).toEqual([]);
  expect(
    await panel.getByRole('button', { name: 'Apply to page' }).count()
  ).toBe(0);

  await panel.getByText('eu', { exact: true }).click();
  await expect.poll(() => path(panel)).toEqual(['Page filters', 'Europe']);
  // One region is left, so only what still splits it stays.
  expect(await splits(panel)).toEqual(['By Day', 'By Channel']);
  expect(await panel.getByRole('list', { name: 'Region list' }).count()).toBe(
    0
  );
  await total(panel, '303').waitFor();
  await panel.getByText('Ads', { exact: true }).waitFor();
  // The number and the breakdowns on screen ran again, and nothing else.
  expect(await runs(page)).toEqual({
    ...pageRuns,
    totals: 2,
    days: 2,
    channels: 2,
  });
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
  // The path returns to the rows the reader picked from.
  await panel.getByRole('button', { name: 'Page filters' }).click();
  await expect.poll(() => path(panel)).toEqual([]);
  await panel.getByText('us', { exact: true }).waitFor();
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.textContent))
    .toBe('Breakdown');

  await panel.getByRole('button', { name: 'Close panel' }).click();
  await expect.poll(() => new URL(page.url()).search).toBe('');
});

test('a day drill compares with the day before, in the reporting zone', async ({
  page,
}) => {
  await openPage(page);
  const panel = await openPanel(page, 'Sales');
  await panel
    .getByRole('row')
    .filter({ hasText: '2026-03-02' })
    .first()
    .getByRole('button')
    .click();
  await page
    .getByRole('menuitem', { name: 'Drill into Mar 2, 2026', exact: true })
    .click();
  await expect
    .poll(() => path(panel))
    .toEqual(['Page filters', 'Mar 2, 2026 vs previous period']);
  await panel.getByText(/vs Mar 1, 2026/).waitFor();
  // The comparison adds a tab without leaving the table.
  expect(await tabs(panel)).toEqual(['What changed', 'Breakdown', 'About']);
  expect(await currentTab(panel)).toBe('Breakdown');
  // One day is left, so days split nothing.
  expect(await splits(panel)).toEqual(['By Region', 'By Channel']);
  await expect
    .poll(() => panel.getByRole('gridcell', { name: '2026-03-02' }).count())
    .toBe(3);
  expect(
    await panel.getByRole('gridcell', { name: '2026-03-01' }).count()
  ).toBe(0);
  // The day no longer narrows anything, so the row drills straight into its region.
  await panel.getByRole('row').nth(1).getByRole('button').click();
  await expect
    .poll(() => path(panel))
    .toEqual(['Page filters', 'Mar 2, 2026 vs previous period', 'Europe']);
});

test('what changed names the part behind it, which a reader can drill into', async ({
  page,
}) => {
  await openPage(page, '?compare=previous');
  const panel = await openPanel(page, 'Revenue');
  expect(await currentTab(panel)).toBe('What changed');
  await expect
    .poll(() => answer(panel).innerText())
    .toBe('Ads accounts for all of the rise.');
  // Days have no counterpart to compare, and the region breakdown was loaded.
  expect(await runs(page)).toEqual({ ...pageRuns, channels: 1 });

  await panel
    .getByRole('region', { name: 'Change by Channel' })
    .getByRole('button', { name: /^Ads/ })
    .click();
  await expect.poll(() => path(panel)).toEqual(['Page filters', 'Ads']);
  await total(panel, '123').waitFor();
  await panel.getByRole('tab', { name: 'Breakdown' }).click();
  expect(await splits(panel)).toEqual(['By Day', 'By Region']);

  // Clearing brings back the channels, and focus stays in the panel.
  await panel.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect.poll(() => path(panel)).toEqual([]);
  expect(await splits(panel)).toEqual(['By Day', 'By Region', 'By Channel']);
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.textContent))
    .toBe('Breakdown');
});

test('a breakdown that changed evenly stays closed until a reader opens it', async ({
  page,
}) => {
  await openPage(page, '?compare=previous');
  const panel = await openPanel(page, 'Revenue');
  // Web sales barely moved, in either region.
  await panel
    .getByRole('region', { name: 'Change by Channel' })
    .getByRole('button', { name: /^Web/ })
    .click();
  const region = panel.getByRole('region', { name: 'Change by Region' });
  const toggle = region.getByRole('button', { name: /^Region/ });
  await toggle.waitFor();
  expect(await toggle.getAttribute('aria-expanded')).toBe('false');
  expect(await region.getByRole('listitem').count()).toBe(0);

  await toggle.focus();
  await page.keyboard.press('Enter');
  await region.getByRole('listitem').first().waitFor();
  expect(await toggle.getAttribute('aria-expanded')).toBe('true');
});

test('an average shows how each part changed, without splitting it', async ({
  page,
}) => {
  await openPage(page, '?compare=previous');
  const panel = await openPanel(page, 'Average sale');
  await panel.getByText(/^Average sale is not the sum of its parts/).waitFor();
  expect(
    await panel
      .getByRole('region', { name: 'Change by Channel' })
      .getByRole('listitem')
      .allInnerTexts()
  ).toEqual([
    expect.stringMatching(/^Ads\s+\+41/),
    expect.stringMatching(/^Web\s+\+1/),
  ]);
});

test('a breakdown that fails leaves the others, and retries alone', async ({
  page,
}) => {
  await openPage(page, '?compare=previous');
  await page.evaluate(() => {
    document.body.dataset.fail = 'channels';
  });
  const panel = await openPanel(page, 'Revenue');
  const failure = panel.getByRole('alert');
  await failure.getByText(/Channel couldn’t be loaded/).waitFor({
    timeout: 15_000,
  });
  await expect.poll(() => answer(panel).innerText()).toMatch(/^Europe/);
  await page.evaluate(() => {
    delete document.body.dataset.fail;
  });
  await failure.getByRole('button', { name: 'Retry' }).click();
  await expect.poll(() => answer(panel).innerText()).toMatch(/^Ads/);
  expect(await runs(page)).toMatchObject({ totals: 1, regions: 1 });
});

test('rows take the names their column writes', async ({ page }) => {
  await openPage(page, '?named&compare=previous');
  const panel = await openPanel(page, 'Revenue');
  await expect
    .poll(() => answer(panel).innerText())
    .toBe('Channel ads accounts for all of the rise.');
  await panel.getByRole('tab', { name: 'Breakdown' }).click();
  await panel
    .getByRole('region', { name: 'By Channel' })
    .getByText('Channel ads', { exact: true })
    .waitFor();
});

test('a number that fails explains no change', async ({ page }) => {
  await openPage(page, '?compare=previous');
  const panel = await openPanel(page, 'Revenue');
  await answer(panel).waitFor();
  await page.evaluate(() => {
    document.body.dataset.fail = 'totals';
  });
  await panel
    .getByRole('region', { name: 'Change by Channel' })
    .getByRole('button', { name: /^Ads/ })
    .click();
  await panel.getByRole('alert').waitFor({ timeout: 15_000 });
  expect(await currentTab(panel)).toBe('What changed');
  expect(await panel.getByText(/not the sum|Comparing/).count()).toBe(0);
  expect(await answer(panel).count()).toBe(0);
});

test('a row on the page opens its panel already narrowed', async ({ page }) => {
  await openPage(page);
  await page.getByText('eu', { exact: true }).first().click();
  const panel = page.getByRole('dialog', { name: 'Revenue by region' });
  await expect.poll(() => path(panel)).toEqual(['Page filters', 'Europe']);
  await total(panel, '303').waitFor();
  expect(pageFilters(page)).toEqual([]);
  await page.goBack();
  await expect.poll(() => panel.count()).toBe(0);
});

test('a row opens the panel of its own widget when two show one dataset', async ({
  page,
}) => {
  await openPage(page, '?twin');
  await page
    .getByRole('grid', { name: 'Region table' })
    .getByRole('row')
    .filter({ hasText: 'eu' })
    .getByRole('button')
    .click();
  const panel = page.getByRole('dialog', { name: 'Region table' });
  await expect.poll(() => path(panel)).toEqual(['Page filters', 'Europe']);
});

test('rows of a focused widget offer no panel, which it cannot open', async ({
  page,
}) => {
  await page.goto('/explore-panel?_widget=region-list');
  const list = page.getByRole('list', { name: 'Region list' });
  await list.waitFor();
  expect(await list.getByRole('button').count()).toBe(0);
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

test('a number is broken down by the datasets that measure it, once opened', async ({
  page,
}) => {
  await openPage(page);
  const revenue = await openPanel(page, 'Revenue');
  expect(await tabs(revenue)).toEqual(['Breakdown', 'About']);
  expect(await splits(revenue)).toEqual(['By Day', 'By Region', 'By Channel']);
  await revenue.getByText('Ads', { exact: true }).waitFor();
  expect(await runs(page)).toEqual({ ...pageRuns, channels: 1 });
  await revenue.getByRole('tab', { name: 'About' }).click();
  await revenue.getByText('Paid sales.').waitFor();
  await revenue.getByText('1 SQL query').waitFor();
  await page.reload();
  await expect.poll(() => currentTab(revenue)).toBe('About');
  await revenue.getByRole('button', { name: 'Close panel' }).click();

  // Nothing measures refunds, so the panel shows the number and what it means.
  const refunds = await openPanel(page, 'Refunds');
  expect(await tabs(refunds)).toEqual(['About']);
  await total(refunds, '0').waitFor();
  await refunds.getByText('Returned sales.').waitFor();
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
    document.body.dataset.fail = 'totals';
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

test('a metric takes up to six breakdowns', async ({ page }) => {
  await page.goto('/explore-panel?extras=3');
  await total(page, '336').waitFor();
});

for (const [mistake, message] of [
  [
    'extras=4',
    'Revenue has 7 breakdowns in `explore`. Keep the 6 that explain it best.',
  ],
  ['unmatched', 'Dataset Sales splits no metric in `explore`.'],
  [
    'ambiguous',
    'Dataset Revenue by day and region is in `explore`, so its rows must split by one column, not day, region.',
  ],
] as const)
  test(`an exploration that a panel cannot show says why: ${mistake}`, async ({
    page,
  }) => {
    // React reports the error that an authoring check throws while rendering.
    const reported = page.waitForEvent('console', entry =>
      entry.text().includes(message)
    );
    await page.goto(`/explore-panel?${mistake}`);
    await reported;
  });

test('dragging across the days narrows the panel, and leaves the page', async ({
  page,
}) => {
  await openPage(page);
  const panel = await openPanel(page, 'Revenue');
  const days = panel.getByRole('region', { name: 'By Day' });
  const plot = days.locator('svg').first();
  await expect.poll(() => plot.count()).toBe(1);
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.45, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 2, y, { steps: 5 });
  await page.mouse.up();

  await expect
    .poll(() => path(panel))
    .toEqual(['Page filters', 'Mar 2–3, 2026']);
  // Every list follows, not only the chart.
  await total(panel, '226').waitFor();
  await panel
    .getByRole('region', { name: 'By Channel' })
    .getByRole('button', { name: /^Ads.*\b83\b/ })
    .waitFor();
  expect(pageFilters(page)).toEqual([]);
  await page.goBack();
  await expect.poll(() => path(panel)).toEqual([]);
  await total(panel, '336').waitFor();
});

test('a menu in the panel opens where the reader clicks', async ({ page }) => {
  await openPage(page);
  const panel = await openPanel(page, 'Revenue');
  const row = panel
    .getByRole('region', { name: 'By Channel' })
    .getByRole('button', { name: /^Web/ });
  await row.waitFor();
  // The panel slides in first.
  await row.click({ trial: true });
  const box = (await row.boundingBox())!;
  const point = { x: box.x + 30, y: box.y + 10 };
  await page.mouse.click(point.x, point.y, { button: 'right' });
  const menu = page.getByRole('menu', { name: 'Web' });
  await menu.waitFor();
  const opened = (await menu.boundingBox())!;
  expect(Math.abs(opened.x - point.x)).toBeLessThan(20);
  expect(Math.abs(opened.y - point.y)).toBeLessThan(20);
});
