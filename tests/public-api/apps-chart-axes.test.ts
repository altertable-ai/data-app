import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';
import { openChartExamples } from '@/tests/public-api/chart-examples';
import { readChartImage } from '@/tests/public-api/chart-image';

test('weekly date bars stay clear of Y labels and inside both plot edges', async ({
  page,
}) => {
  await openChartExamples(page, ['Weekly cohort bars']);
  const plot = page.getByRole('application', {
    name: 'Weekly cohort bar plot',
    exact: true,
  });
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark')
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(async () => {
          const label = await plot
            .getByText('3.2k', { exact: true })
            .boundingBox();
          const bounds = await plot.boundingBox();
          const image = await readChartImage(plot);
          const columns = image.pixels.flatMap((color, index) =>
            color === 0x8040c0 || color === 0x208040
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

test('shared currency semantics produce compact ticks and precise keyboard readings', async ({
  page,
}) => {
  await openChartExamples(page, ['Automatic currency']);
  const chart = page.getByRole('figure', {
    name: 'Automatic currency plot',
    exact: true,
  });
  const plot = chart.getByRole('application');
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const label of ['-€100k', '€0', '€100k', '€200k']) {
      await expect
        .poll(() => plot.getByText(label, { exact: true }).isVisible())
        .toBe(true);
    }
  }
  await plot.focus();
  await expect
    .poll(() => chart.getByRole('tooltip').textContent())
    .toContain('-€52,345.89');
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => chart.getByRole('tooltip').textContent())
    .toContain('€183,456.78');
});

test('automatic axis precision distinguishes close, fractional, and localized ticks', async ({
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
    ['German currency', ['0 €', '1,5k €', '3k €']],
  ] as const) {
    const plot = page.getByRole('application', {
      name: `${name} plot`,
      exact: true,
    });
    for (const label of labels) {
      await expect
        .poll(() => plot.getByText(label, { exact: true }).isVisible())
        .toBe(true);
    }
  }
});

test('long currency axis labels fit inside the plot at desktop and phone widths', async ({
  page,
}) => {
  await openChartExamples(page, ['Long currency labels']);
  const chart = page.getByRole('region', {
    name: 'Long currency labels basic example',
    exact: true,
  });
  const plot = chart.getByRole('application');
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    }
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(async () => {
          const bounds = await plot.boundingBox();
          const labels = await plot.getByText(/€/).all();
          const boxes = await Promise.all(
            labels.map(label => label.boundingBox())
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

test('retention derives ticks, inspection, and accessible readings from authored periods', async ({
  page,
}) => {
  await openChartExamples(page, ['Sparse retention'], { palette: true });
  const chart = page.getByRole('region', {
    name: 'Sparse retention',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const labels = await plot.getByText(/Cohort/).allTextContents();
  expect(labels.length).toBeGreaterThan(0);
  expect(
    labels.every(label => /^Cohort 2026 \/ week (0|2|7|11)$/.test(label))
  ).toBe(true);
  await plot.focus();
  const tooltip = chart.getByRole('tooltip');
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Alpha: 80% · 90 / 100 users');
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Alpha: Not observed');
  expect(await tooltip.textContent()).toContain('Beta: 40% · 20 / 50 users');
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Alpha: 0% · 0 / 100 users');
  expect(await tooltip.textContent()).not.toContain('Beta');
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Alpha: 15% · 15 / 100 users · Incomplete period');
  expect(await tooltip.textContent()).toContain(
    'Beta: 20% · 10 / 50 users · Incomplete period'
  );
  await page.keyboard.press('Escape');
  await expect.poll(() => tooltip.count()).toBe(0);
  const image = await readChartImage(plot);
  const tailPixels = image.pixels.filter(
    (_, index) =>
      index % image.width > image.width * 0.7 &&
      Math.floor(index / image.width) > image.height * 0.5
  );
  // Alpha's observed zero joins its dotted tail. Beta's missing week 7 breaks it.
  expect(tailPixels.filter(pixel => pixel === 0x8040c0).length).toBeGreaterThan(
    10
  );
  expect(tailPixels.filter(pixel => pixel === 0x208040).length).toBe(0);
  const readings = await chart
    .getByRole('list', { name: 'Sparse retention readings', exact: true })
    .getByRole('listitem')
    .allTextContents();
  expect(readings[0]).toBe(
    'Alpha · Cohort 2026 / week 0: 80% · 90 / 100 users · Cohort 2026 / week 2: Not observed · Cohort 2026 / week 7: 0% · 0 / 100 users · Cohort 2026 / week 11: 15% · 15 / 100 users · Incomplete period'
  );
});
