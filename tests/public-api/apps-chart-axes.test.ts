import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';
import { openChartExamples, plotOf } from '@/tests/public-api/chart-examples';
import {
  backgroundOf,
  paints,
  readChartImage,
} from '@/tests/public-api/chart-image';

test('weekly date bars stay clear of value labels and inside both plot edges', async ({
  page,
}) => {
  await openChartExamples(page, ['Weekly cohort bars']);
  const plot = plotOf(page, 'Weekly cohort bar plot');
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark')
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(async () => {
          const label = await plot
            .getByText('3k', { exact: true })
            .boundingBox();
          const bounds = await plot.boundingBox();
          const image = await readChartImage(plot);
          const background = backgroundOf(image.pixels);
          const columns = image.pixels.flatMap((color, index) =>
            paints(color, 0x8040c0, background) ||
            paints(color, 0x208040, background)
              ? [index % image.width]
              : []
          );
          if (!label || !bounds || !columns.length) return false;
          const scale = image.width / bounds.width;
          return (
            Math.min(...columns) / scale >
              label.x + label.width - bounds.x + 2 &&
            Math.max(...columns) < image.width - 2
          );
        })
        .toBe(true);
    }
  }
});

test('currency semantics give compact ticks and precise keyboard readings', async ({
  page,
}) => {
  await openChartExamples(page, ['Automatic currency']);
  const plot = plotOf(page, 'Automatic currency plot');
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const label of ['-€100k', '€0', '€100k', '€200k'])
      await expect
        .poll(() => plot.getByText(label, { exact: true }).isVisible())
        .toBe(true);
  }
  await page
    .getByRole('figure', { name: 'Automatic currency plot', exact: true })
    .getByRole('application')
    .focus();
  await page.keyboard.press('Home');
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => tooltip.textContent()).toContain('-€52,345.89');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => tooltip.textContent()).toContain('€183,456.78');
});

test('automatic axis precision keeps close, fractional, and localized ticks distinct', async ({
  page,
}) => {
  await openChartExamples(page, [
    'Close large ticks',
    'Small ratios',
    'Fractional ticks',
    'German currency',
  ]);
  for (const [name, labels] of [
    ['Close large ticks', ['1M', '1.0001M', '1.0002M']],
    ['Small ratios', ['0%', '0.01%', '0.02%']],
    ['Fractional ticks', ['0', '0.0001', '0.0002']],
    ['German currency', ['0 €', '1k €', '3k €']],
  ] as const) {
    const plot = plotOf(page, `${name} plot`);
    for (const label of labels)
      await expect
        .poll(() => plot.getByText(label, { exact: true }).isVisible())
        .toBe(true);
    const ticks = await plot
      .locator('.altertable-chart-axis[data-side="start"] text')
      .allTextContents();
    expect(new Set(ticks).size).toBe(ticks.length);
  }
});

test('rows without a time leave dates on the axis and out of the plot', async ({
  page,
}) => {
  await openChartExamples(page, ['Rows without a time']);
  const plot = plotOf(page, 'Rows without a time');
  // The highest dated value, rounded up to the next unit.
  await expect
    .poll(() => plot.locator('.altertable-chart-callout').textContent())
    .toBe('1M');
  expect(
    await plot
      .locator('.altertable-chart-axis[data-side="bottom"] text')
      .allTextContents()
  ).toEqual(expect.arrayContaining(['Nov 1', 'Nov 4']));
});

test('long currency axis labels fit inside the chart at desktop and phone widths', async ({
  page,
}) => {
  await openChartExamples(page, ['Long currency labels']);
  const plot = plotOf(page, 'Long currency labels');
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark')
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(async () => {
          const bounds = await plot.boundingBox();
          const boxes = await Promise.all(
            (await plot.getByText(/€/).all()).map(label => label.boundingBox())
          );
          return (
            (await plot.getByText('-€100,000.00', { exact: true }).count()) ===
              1 &&
            (await plot.getByText('€200,000.00', { exact: true }).count()) ===
              1 &&
            !!bounds &&
            boxes.every(
              box =>
                !!box &&
                box.x >= bounds.x &&
                box.x + box.width <= bounds.x + bounds.width
            )
          );
        })
        .toBe(true);
    }
  }
});

test('retention labels its numeric periods and reads counts, gaps, and incomplete periods', async ({
  page,
}) => {
  await openChartExamples(page, ['Sparse retention']);
  const chart = page.getByRole('figure', {
    name: 'Sparse retention',
    exact: true,
  });
  expect(
    await chart
      .locator('.altertable-chart-axis[data-side="bottom"] text')
      .allTextContents()
  ).toEqual([
    'Cohort 2026 / week 0',
    'Cohort 2026 / week 2',
    'Cohort 2026 / week 7',
    'Cohort 2026 / week 11',
  ]);
  await chart.getByRole('application').focus();
  await page.keyboard.press('Home');
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => tooltip.textContent()).toContain('week 0');
  expect(await tooltip.textContent()).toContain('Alpha80%90 / 100 users');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => tooltip.textContent()).toContain('week 2');
  expect(await tooltip.textContent()).toContain('Alpha—Not observed');
  expect(await tooltip.textContent()).toContain('Beta40%20 / 50 users');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => tooltip.textContent()).toContain('week 7');
  expect(await tooltip.textContent()).toContain('Alpha0%0 / 100 users');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => tooltip.textContent()).toContain('week 11');
  expect(await tooltip.textContent()).toContain(
    'Alpha15%15 / 100 users · Incomplete'
  );
  expect(await tooltip.textContent()).toContain(
    'Beta20%10 / 50 users · Incomplete'
  );
  await page.keyboard.press('Escape');
  await expect.poll(() => tooltip.count()).toBe(0);
});

test('a category bar chart too narrow for its names reads as rows', async ({
  page,
}) => {
  await openChartExamples(page, ['Long category bars with actions']);
  const chart = page.getByRole('figure', {
    name: 'Long category bars with actions',
    exact: true,
  });
  await page.setViewportSize({ width: 320, height: 900 });
  const name = chart.getByText('International After Sales', { exact: true });
  await expect.poll(() => name.isVisible()).toBe(true);
  await name.click();
  await expect
    .poll(() => page.getByRole('menuitem', { name: 'Inspect' }).isVisible())
    .toBe(true);
});

test('chart rows keep the copy entries every sample menu has', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/charts');
  const plans = page.getByRole('figure', {
    name: 'Revenue by plan',
    exact: true,
  });
  await plans.scrollIntoViewIfNeeded();
  // Copying alone stays on the context menu, as on every other item.
  await plans
    .getByRole('button', { name: /^Starter monthly self-serve/ })
    .click({ button: 'right' });
  await expect
    .poll(() => page.getByRole('menuitem').allTextContents())
    .toEqual([
      expect.stringContaining('Copy “Starter monthly self-serve”'),
      expect.stringContaining('Copy summary'),
      expect.stringContaining('Copy data'),
    ]);
});

test('chart plots grow taller as their card widens, unless an app sets a height', async ({
  page,
}) => {
  await page.goto('/charts');
  const plot = page
    .getByRole('figure', { name: 'Daily visits', exact: true })
    .locator('svg.altertable-chart-svg');
  async function heightAt(width: number) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => plot.count()).toBe(1);
    let height = 0;
    await expect
      .poll(async () => {
        const next = (await plot.boundingBox())?.height ?? 0;
        const settled = next > 0 && next === height;
        height = next;
        return settled;
      })
      .toBe(true);
    return height;
  }
  const narrow = await heightAt(375);
  const wide = await heightAt(1600);
  expect(narrow).toBe(220);
  expect(wide).toBeGreaterThan(narrow + 60);
  expect(wide).toBeLessThanOrEqual(420);
});

test('a time axis is labeled when samples are more than a decade apart', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', { name: 'Censuses', exact: true });
  await expect
    .poll(() => chart.locator('svg').first().textContent())
    .toMatch(/20[12]\d/);
});
