import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('a heatmap moves by row and column, and keeps missing cells apart from zero', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const heatmap = page.getByRole('figure', { name: 'Orders by shift' });
  const cells = heatmap.getByRole('button');
  await expect
    .poll(() => cells.evaluateAll(all => all.map(cell => cell.ariaLabel)))
    .toEqual([
      'Morning · Mon.: Orders: 12',
      'Morning · Tue.: Orders: 30',
      'Morning · Wed.: Orders: 0',
      'Evening · Mon.: Orders: 8',
      'Evening · Tue.: Orders: No data',
      'Evening · Wed.: Orders: 21',
    ]);
  const tooltip = page.getByRole('tooltip');
  await cells.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => tooltip.textContent())
    .toBe('Morning · Tue.Orders: 30');
  await page.keyboard.press('ArrowDown');
  await expect
    .poll(() => tooltip.textContent())
    .toBe('Evening · Tue.Orders: No dataClosed that shift');
  // A missing cell has no row to act on.
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.getByRole('status', { name: 'Opened' }).textContent())
    .toBe('');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.getByRole('status', { name: 'Opened' }).textContent())
    .toBe('Morning Wed');
});

test('a chart drawn with ChartFrame gets tooltips and asks for PlotLabel over raw text', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Goals by region' });
  const north = chart.getByRole('button', {
    name: 'North: Won: 80, Target: 100',
  });
  await north.hover();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toBe('NorthWon: 80Target: 100');
  await expect
    .poll(() => page.getByRole('status', { name: 'Warnings' }).textContent())
    .toContain(
      'ChartFrame draws text with <PlotLabel> and <ChartAxis>, so labels stay readable over marks and match other charts.'
    );
});

test('ChartFrame draws ongoing marks and reference lines, and asks for legends in its slot', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Open work' });
  await expect
    .poll(() => chart.locator('.altertable-chart-reference').textContent())
    .toBe('Now');
  // The open task fades through a gradient the frame defines beside it.
  const fill = await chart
    .getByRole('button', { name: 'Audit: Ongoing' })
    .evaluate(element => {
      const id = /url\("?#([^")]+)"?\)/.exec(
        getComputedStyle(element).fill
      )?.[1];
      return id
        ? (element as SVGElement).ownerSVGElement?.getElementById(id)?.tagName
        : undefined;
    });
  expect(fill).toBe('linearGradient');
  await expect
    .poll(() => page.getByRole('status', { name: 'Warnings' }).textContent())
    .toContain(
      'Pass a legend to ChartFrame as `legend`, so it sits above the plot as on other charts.'
    );
});

test('a focused mark keeps its ring around it when the chart resizes', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Goals by region' });
  const north = chart.getByRole('button', { name: /^North/ });
  await north.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  function ringFits() {
    return chart.evaluate(figure => {
      const mark = figure.querySelector(':focus')!.getBoundingClientRect();
      const ring = figure
        .querySelector('.altertable-chart-focus-ring rect:not([data-halo])')
        ?.getBoundingClientRect();
      return (
        ring !== undefined &&
        Math.abs(ring.left + 3 - mark.left) < 1.5 &&
        Math.abs(ring.right - 3 - mark.right) < 1.5
      );
    });
  }
  await expect.poll(ringFits).toBe(true);
  await page.setViewportSize({ width: 420, height: 800 });
  await expect.poll(ringFits).toBe(true);
});

test('pointing at a ChartFrame legend entry, or focusing a mark, picks out its group', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Open work' });
  const audit = chart.getByRole('button', { name: 'Audit: Ongoing' });
  const migration = chart.getByRole('button', { name: 'Migration: Done' });
  await page
    .locator('.altertable-chart-legend-item', { hasText: 'Ongoing' })
    .first()
    .hover();
  await expect.poll(() => migration.getAttribute('data-dim')).toBe('true');
  expect(await audit.getAttribute('data-dim')).toBeNull();
  // A drawing in the done group that is no mark recedes with its marks.
  const guide = chart.locator('.altertable-chart-group');
  expect(await guide.getAttribute('data-dim')).toBe('true');
  await page.mouse.move(0, 0);
  await expect.poll(() => migration.getAttribute('data-dim')).toBeNull();
  expect(await guide.getAttribute('data-dim')).toBeNull();
  // From the keyboard, a focused mark picks out its group and legend entry.
  await page.keyboard.press('Shift');
  await audit.focus();
  await expect.poll(() => migration.getAttribute('data-dim')).toBe('true');
  const entries = chart.locator('.altertable-chart-legend-item[data-group]');
  await expect
    .poll(() =>
      entries.evaluateAll(all =>
        all.map(entry => [entry.textContent, entry.hasAttribute('data-dim')])
      )
    )
    .toContainEqual([expect.stringContaining('Ongoing'), false]);
  expect(
    await entries.evaluateAll(all => all.some(e => e.hasAttribute('data-dim')))
  ).toBe(true);
  await audit.blur();
  await expect.poll(() => migration.getAttribute('data-dim')).toBeNull();
});

test("a time axis labels its dates in the app's format", async ({ page }) => {
  await page.goto('/custom-charts');
  const axis = page
    .getByRole('figure', { name: 'Release days', exact: true })
    .locator('.altertable-chart-axis-custom');
  await expect
    .poll(async () => (await axis.locator('text').allTextContents()).length)
    .toBeGreaterThan(1);
  for (const label of await axis.locator('text').allTextContents())
    expect(label).toMatch(/^Day \d+$/);
});

test('a time axis down the left labels its dates in order', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const axis = page
    .getByRole('figure', { name: 'Release days, down' })
    .locator('.altertable-chart-axis-custom[data-side="left"]');
  const labels = axis.locator('text');
  await expect.poll(() => labels.allTextContents()).toEqual(['Mar 2', 'Mar 9']);
  const tops = await labels.evaluateAll(all =>
    all.map(label => label.getBoundingClientRect().top)
  );
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  for (const [index, top] of tops.entries())
    if (index > 0) expect(top - tops[index - 1]!).toBeGreaterThanOrEqual(12);
});

test('a plot label near the edge moves in, so the plot never cuts it off', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Goals by region' });
  // South's label starts at the plot's right end, where it would overflow.
  const label = chart.locator('.altertable-plot-label', { hasText: '120' });
  await expect.poll(() => label.count()).toBe(1);
  const [text, plot] = await Promise.all([
    label.evaluate(element => element.getBoundingClientRect().right),
    chart
      .locator('svg')
      .first()
      .evaluate(element => element.getBoundingClientRect().right),
  ]);
  expect(text).toBeLessThanOrEqual(plot);
});
