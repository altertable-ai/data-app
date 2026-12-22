import type { Locator, Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';
import { readChartImage } from '@/tests/public-api/chart-image';

function figure(page: Page, name: string) {
  return page.getByRole('figure', { name, exact: true });
}

/** Whether a pixel is colored: bars are, while text, lines, and the surface are gray. */
function isColored(pixel: number) {
  const channels = [pixel >> 16, (pixel >> 8) & 0xff, pixel & 0xff];
  return Math.max(...channels) - Math.min(...channels) > 60;
}

/** The painted length of each bar in a horizontal chart, from top to bottom. */
async function barLengths(chart: Locator) {
  const image = await readChartImage(chart.locator('svg.altertable-chart-svg'));
  const lengths: number[] = [];
  let inside = false;
  for (let y = 0; y < image.height; y++) {
    const row = image.pixels.slice(y * image.width, (y + 1) * image.width);
    const length = row.filter(isColored).length;
    if (length > 4) {
      if (!inside) lengths.push(0);
      lengths.push(Math.max(lengths.pop()!, length));
    }
    inside = length > 4;
  }
  return lengths;
}

function expectProportional(
  lengths: readonly number[],
  values: readonly number[]
) {
  expect(lengths).toHaveLength(values.length);
  for (const [index, value] of values.entries()) {
    const expected = value / values[0]!;
    expect(Math.abs(lengths[index]! / lengths[0]! - expected)).toBeLessThan(
      0.02
    );
  }
}

test('bars that turn into rows for long names keep lengths proportional to their values', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/charts');
  const plans = figure(page, 'Revenue by plan');
  await plans
    .getByText('Education and nonprofit discount', { exact: true })
    .waitFor();
  await expect.poll(async () => (await barLengths(plans)).length).toBe(4);
  expectProportional(await barLengths(plans), [182, 96.5, 41.2, 12.8]);
});

test('bars with negative values turn into rows for long names too', async ({
  page,
}) => {
  await page.goto('/charts?rows');
  const changes = figure(page, 'Change by page');
  await changes.locator('svg.altertable-chart-svg').waitFor();
  expectProportional(await barLengths(changes), [200, 20, 50, 100]);
});

test('vertical bars stay columns and label the categories that fit', async ({
  page,
}) => {
  await page.goto('/charts?rows');
  const hours = figure(page, 'Views by hour');
  await hours.getByText('00:00 to 00:59', { exact: true }).waitFor();
  const labels = hours.getByText(/^\d\d:00 to \d\d:59$/);
  const shown = await labels.count();
  expect(shown).toBeGreaterThan(1);
  expect(shown).toBeLessThan(24);
  // Columns share one line of labels; rows would have one line each.
  const tops = await labels.evaluateAll(nodes =>
    nodes.map(node => Math.round(node.getBoundingClientRect().top))
  );
  expect(new Set(tops).size).toBe(1);
});

test('the label of a lowest bar stays clear of the category names', async ({
  page,
}) => {
  await page.goto('/charts?rows');
  const chart = figure(page, 'Change by day');
  const label = chart.locator('.altertable-chart-callout text');
  await label.waitFor();
  expect(await label.textContent()).toBe('-100');
  const value = (await label.boundingBox())!;
  const name = (await chart.getByText('Thu', { exact: true }).boundingBox())!;
  expect(value.y + value.height).toBeLessThan(name.y);
});

test('horizontal bars read, move, and act by row', async ({ page }) => {
  await page.goto('/charts?rows');
  const teams = figure(page, 'Tickets by team');
  const support = teams.getByRole('button', { name: /^Support: 200/ });
  await support.waitFor();
  expectProportional(await barLengths(teams), [200, 100, 25]);
  // A row without actions keeps its name.
  await expect
    .poll(() => teams.getByText('Mobile', { exact: true }).isVisible())
    .toBe(true);
  const opened = page.getByLabel('Opened', { exact: true });
  await support.focus();
  await page.keyboard.press('ArrowDown');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Billing');
  await page.keyboard.press('Enter');
  await expect.poll(() => opened.textContent()).toBe('Billing');
  await support.click();
  await expect.poll(() => opened.textContent()).toBe('Support');
  // As under columns, a name opens its row's menu.
  await teams.getByRole('button', { name: 'Billing: Actions' }).click();
  await page.getByRole('menuitem', { name: 'Open Billing' }).click();
  await expect.poll(() => opened.textContent()).toBe('Billing');
});

test('horizontal bars without actions follow the pointer down their rows', async ({
  page,
}) => {
  await page.goto('/charts?rows');
  const plot = figure(page, 'Tickets against last month').getByRole(
    'application'
  );
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  const tooltip = page.getByRole('tooltip');
  for (const [index, reading] of [
    'SupportOpened200Last month 100',
    'BillingOpened100Last month 120',
    'MobileOpened25Last month 50',
  ].entries()) {
    await page.mouse.move(
      box.x + box.width / 2,
      box.y + (box.height * (index + 0.5)) / 3
    );
    await expect.poll(() => tooltip.textContent()).toContain(reading);
  }
});

test('rows that name their group draw a series per group with stable colors', async ({
  page,
}) => {
  await page.goto('/charts?rows');
  const chart = figure(page, 'Tickets by team and status');
  const legend = chart.getByRole('list');
  await expect
    .poll(() => legend.getByRole('listitem').allTextContents())
    .toEqual(['Closed', 'Open']);
  const billing = chart.getByRole('button', {
    name: /^Billing: .*Open Billing/,
  });
  // Billing has no open row, which is a gap and not a zero.
  expect(await billing.getAttribute('aria-label')).toContain('Closed 100');
  expect(await billing.getAttribute('aria-label')).not.toContain('Open 0');
  await chart
    .getByRole('button', { name: /^Support: .*Open Support/ })
    .press('Enter');
  await expect
    .poll(() => page.getByLabel('Opened', { exact: true }).textContent())
    .toBe('Open and Closed');
  function openColor() {
    return legend
      .getByRole('listitem')
      .filter({ hasText: 'Open' })
      .locator('svg, [style*="color"]')
      .first()
      .evaluate(node => getComputedStyle(node).color);
  }
  const color = await openColor();
  await page.getByRole('button', { name: 'Keep open' }).click();
  await expect
    .poll(() => legend.getByRole('listitem').allTextContents())
    .toEqual(['Open']);
  expect(await openColor()).toBe(color);
  await page.getByRole('button', { name: 'Repeat rows' }).click();
  await expect
    .poll(() => page.getByLabel('Warnings').textContent())
    .toContain('3 rows with a blank x value or group, or a repeated pair');
});

test('axis titles name what each axis measures and head the copied data', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: async (text: string) => {
        document.body.dataset.copied = text;
      },
    });
  });
  await page.goto('/charts?rows');
  const chart = figure(page, 'Requests by response time');
  for (const title of ['Requests', 'Share', 'Response time (ms)'])
    await chart
      .locator('.altertable-chart-axis-titles')
      .getByText(title, { exact: true })
      .waitFor();
  await chart.getByText('2K', { exact: false }).first().waitFor();
  const plot = chart.getByRole('application');
  await plot.focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+F10');
  await page.getByRole('menuitem', { name: /^Copy data/ }).click();
  await expect
    .poll(() => page.locator('body').getAttribute('data-copied'))
    .toMatch(/^Response time \(ms\)\tRequests\tShare\n/);
});

test('scatter points take the color of their group and read its name', async ({
  page,
}) => {
  await page.goto('/charts?rows');
  const chart = figure(page, 'Latency by region');
  await expect
    .poll(() => chart.getByRole('listitem').allTextContents())
    .toEqual(['Europe', 'Asia']);
  const names = await chart
    .getByRole('button')
    .evaluateAll(points =>
      points.map(point => point.getAttribute('aria-label'))
    );
  expect(names).toEqual([
    'a: Volume 1 requests, Latency 2 ms, Europe',
    'b: Volume 2 requests, Latency 3 ms, Asia',
    'c: Volume 3 requests, Latency 4 ms',
  ]);
  const colors = await chart
    .getByRole('button')
    .locator('span')
    .evaluateAll(points => points.map(point => getComputedStyle(point).color));
  expect(new Set(colors).size).toBe(3);
});
