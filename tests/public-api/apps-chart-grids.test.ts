import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('Cartesian charts default to themed horizontal grids and allow opt-out without changing inspection', async ({
  page,
}) => {
  await page.goto('/chart-grids');
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 900 });
    if (width === 375)
      await page.getByRole('button', { name: 'Dark theme' }).click();
    for (const name of [
      'Grid bar',
      'Grid line',
      'Grid area',
      'Grid composed',
      'Grid retention',
      'Grid funnel',
    ]) {
      const chart = page.getByRole('figure', { name, exact: true });
      await expect
        .poll(() =>
          chart.locator('.recharts-cartesian-grid-horizontal line').count()
        )
        .toBeGreaterThan(1);
      expect(await chart.locator('.recharts-cartesian-grid').count()).toBe(1);
      expect(
        await chart.locator('.recharts-cartesian-grid-vertical line').count()
      ).toBe(0);
    }
    const authored = page.getByRole('figure', {
      name: 'Authored grid',
      exact: true,
    });
    expect(await authored.locator('.recharts-cartesian-grid').count()).toBe(1);
    const scatter = page.getByRole('figure', {
      name: 'Grid scatter',
      exact: true,
    });
    expect(
      await scatter
        .locator('.altertable-scatter-gridline')
        .first()
        .evaluate(el => getComputedStyle(el).borderTopWidth)
    ).toBe('1px');
    const bar = page.getByRole('figure', { name: 'Grid bar', exact: true });
    await bar
      .getByRole('button', { name: 'Sample 1: 50 requests', exact: true })
      .hover();
    await expect
      .poll(() => page.getByRole('tooltip').textContent())
      .toContain('50 requests');
    await page.getByRole('button', { name: 'Toggle grids' }).click();
    for (const name of [
      'Grid bar',
      'Grid line',
      'Grid area',
      'Grid composed',
      'Grid retention',
      'Grid funnel',
    ]) {
      const chart = page.getByRole('figure', { name, exact: true });
      await expect
        .poll(() =>
          chart.locator('.recharts-cartesian-grid-horizontal line').count()
        )
        .toBe(0);
    }
    expect(
      await scatter
        .locator('.altertable-scatter-gridline')
        .first()
        .evaluate(el => getComputedStyle(el).borderTopWidth)
    ).toBe('0px');
    expect(
      await scatter.getByText('100', { exact: true }).count()
    ).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Toggle grids' }).click();
  }
});

test('chart plots grow taller as they widen and keep their samples inspectable', async ({
  page,
}) => {
  await page.goto('/chart-grids');
  const wide = ['Wide line', 'Wide bar', 'Grid composed', 'Grid scatter'];
  async function height(name: string) {
    return (await page
      .getByRole('figure', { name, exact: true })
      .boundingBox())!.height;
  }
  async function heights(names: string[]) {
    const result = [];
    for (const name of names) result.push(await height(name));
    return result;
  }
  await page.setViewportSize({ width: 375, height: 900 });
  const line = page.getByRole('figure', { name: 'Wide line', exact: true });
  await expect
    .poll(() => line.locator('.recharts-curve').count())
    .toBeGreaterThan(0);
  const narrow = await heights(wide);
  await page.setViewportSize({ width: 1600, height: 900 });
  await expect
    .poll(async () =>
      (await heights(wide)).every((value, index) => value > narrow[index]! + 60)
    )
    .toBe(true);
  const bar = page.getByRole('figure', { name: 'Wide bar', exact: true });
  await bar
    .getByRole('button', { name: 'Sample 1: 50 requests', exact: true })
    .hover();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('50 requests');
  // A zero bar has no top, so its tooltip anchors at the baseline of the taller plot.
  await bar
    .getByRole('button', { name: 'Sample 0: 0 requests', exact: true })
    .hover();
  await expect
    .poll(async () => {
      const tooltip = await page.getByRole('tooltip').boundingBox();
      const plot = await bar.locator('.altertable-chart-canvas').boundingBox();
      return (
        !!tooltip &&
        !!plot &&
        tooltip.y + tooltip.height / 2 > plot.y + plot.height / 2
      );
    })
    .toBe(true);
});

test('daily axis labels name the month at the ends and where it changes', async ({
  page,
}) => {
  await page.goto('/chart-grids');
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const name of ['Daily line', 'Daily bar']) {
    const chart = page.getByRole('figure', { name, exact: true });
    for (const label of ['Nov 29', '30', 'Dec 1', 'Dec 2'])
      await expect
        .poll(() => chart.getByText(label, { exact: true }).isVisible())
        .toBe(true);
    await expect
      .poll(() => chart.getByText('Nov 30', { exact: true }).count())
      .toBe(0);
  }
  await page
    .getByRole('figure', { name: 'Daily line', exact: true })
    .getByRole('button', { name: '2026-11-30: 2 orders', exact: true })
    .hover();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('2026-11-30');
});

test('long daily axes label both ends and space the rest without overlap', async ({
  page,
}) => {
  await page.goto('/chart-grids');
  for (const width of [375, 1600]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ['Long daily line', 'Long daily bar']) {
      const chart = page.getByRole('figure', { name, exact: true });
      for (const label of ['Oct 3', 'Dec 1'])
        await expect
          .poll(() => chart.getByText(label, { exact: true }).count())
          .toBe(1);
      const boxes = await chart
        .locator('.altertable-trend-tick, [data-time-tick] > span')
        .evaluateAll(elements =>
          elements.map(element => {
            const box = element.getBoundingClientRect();
            return { left: box.left, right: box.right };
          })
        );
      // Thinned day labels leave nothing that needs horizontal scrolling.
      const overflow = await chart.evaluate(figure =>
        [...figure.querySelectorAll('*')].some(
          element =>
            element.scrollWidth > element.clientWidth + 1 &&
            getComputedStyle(element).overflowX === 'auto'
        )
      );
      expect(overflow).toBe(false);
      expect(boxes.length).toBeGreaterThan(2);
      expect(boxes.length).toBeLessThan(60);
      for (let index = 1; index < boxes.length; index++)
        expect(boxes[index]!.left).toBeGreaterThan(boxes[index - 1]!.right);
    }
  }
});

test('bar charts can show a formatted value axis without moving category actions', async ({
  page,
}) => {
  await page.goto('/chart-grids');
  const chart = page.getByRole('figure', {
    name: 'Currency bar',
    exact: true,
  });

  for (const label of ['$0', '$2k', '$4k', '$6k', '$8k']) {
    await expect
      .poll(() => chart.getByText(label, { exact: true }).isVisible())
      .toBe(true);
  }

  const labels = chart.locator('.altertable-chart-item-label-row');
  await expect.poll(() => labels.nth(0).textContent()).toBe('Compute');
  await expect.poll(() => labels.nth(1).textContent()).toBe('Storage');
  await expect.poll(() => labels.nth(2).textContent()).toBe('Logging');
  expect(await labels.allTextContents()).not.toContain('$7,200.00');

  await chart
    .getByRole('button', {
      name: 'Storage: $4,800.00 USD. Inspect',
      exact: true,
    })
    .hover();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('$4,800.00 USD');
  await chart
    .getByRole('button', {
      name: 'Storage: $4,800.00 USD. Inspect',
      exact: true,
    })
    .click();
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Selected service' }).textContent()
    )
    .toBe('Storage');
  await expect
    .poll(() =>
      chart
        .getByRole('button', {
          name: 'Logging: $0.00 USD. Inspect',
          exact: true,
        })
        .isVisible()
    )
    .toBe(true);
});

test('bar value axes also format counts and fractional ratios', async ({
  page,
}) => {
  await page.goto('/chart-grids');
  const counts = page.getByRole('figure', {
    name: 'Count value axis',
    exact: true,
  });
  await expect
    .poll(() => counts.getByText('100', { exact: true }).isVisible())
    .toBe(true);
  const ratios = page.getByRole('figure', {
    name: 'Ratio value axis',
    exact: true,
  });
  await expect
    .poll(() => ratios.getByText('100%', { exact: true }).isVisible())
    .toBe(true);
  await ratios
    .getByRole('button', { name: 'Sample 1: 50% conversion', exact: true })
    .hover();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('50% conversion');
});

test('ranked bar charts keep readable phone labels and start with the leading category', async ({
  mobilePage: page,
}) => {
  await page.goto('/chart-grids');
  const chart = page.getByRole('figure', { name: 'Currency bar', exact: true });
  const leading = chart.getByRole('button', {
    name: 'Compute: $7,200.00 USD. Inspect',
    exact: true,
  });
  await expect
    .poll(async () => {
      const plot = await chart.boundingBox();
      const button = await leading.boundingBox();
      return (
        !!plot &&
        !!button &&
        button.x >= plot.x &&
        button.x + button.width <= plot.x + plot.width
      );
    })
    .toBe(true);
  for (const name of ['Compute', 'Storage', 'Logging']) {
    await expect
      .poll(() =>
        chart
          .getByText(name, { exact: true })
          .evaluate(element => element.scrollWidth <= element.clientWidth)
      )
      .toBe(true);
  }
  await chart
    .getByRole('button', { name: 'Logging: $0.00 USD. Inspect', exact: true })
    .click();
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Selected service' }).textContent()
    )
    .toBe('Logging');
});

test('daily trend axes measure their plot when empty results become populated', async ({
  page,
}) => {
  await page.goto('/chart-grids');
  for (let cycle = 0; cycle < 2; cycle++) {
    await page.getByRole('button', { name: 'Load daily results' }).click();
    for (const name of ['Loaded daily line', 'Loaded daily area']) {
      const chart = page.getByRole('figure', { name, exact: true });
      await chart.scrollIntoViewIfNeeded();
      await expect
        .poll(() => chart.locator('.altertable-trend-tick').count())
        .toBeGreaterThan(2);
    }
    await page.setViewportSize({
      width: cycle === 0 ? 375 : 1600,
      height: 900,
    });
    await page.getByRole('button', { name: 'Clear daily results' }).click();
  }
});
