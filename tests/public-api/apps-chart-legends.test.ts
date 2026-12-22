import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';
import { openChartExamples } from '@/tests/public-api/chart-examples';

test('long series names shorten within the chart on a phone and keep their full text', async ({
  mobilePage: page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await openChartExamples(page, ['LineChart — long labels']);
  const legend = page
    .getByRole('figure', {
      name: 'Regional service response times',
      exact: true,
    })
    .getByRole('list', {
      name: 'Regional service response times series',
      exact: true,
    });
  await expect.poll(() => legend.getByRole('listitem').count()).toBe(12);
  const label = legend.getByText(
    'Analytics — production workspaces in North America (ms)',
    {
      exact: true,
    }
  );
  expect(await label.getAttribute('title')).toBe(
    'Analytics — production workspaces in North America (ms)'
  );
  expect(
    await label.evaluate(element => element.scrollWidth > element.clientWidth)
  ).toBe(true);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth
    )
  ).toBe(true);
});

test('hiding a series rescales the value axis to the series still shown', async ({
  page,
}) => {
  await openChartExamples(page, ['Mixed value-axis focus']);
  const chart = page.getByRole('figure', {
    name: 'Mixed value-axis plot',
    exact: true,
  });
  const ticks = chart.locator('.altertable-chart-axis[data-side="start"] text');
  async function top() {
    const values = await ticks.allTextContents();
    return Math.max(...values.map(value => Number.parseFloat(value)));
  }
  await expect.poll(top).toBeGreaterThanOrEqual(100);
  await chart.getByRole('button', { name: 'Revenue', exact: true }).click();
  await expect.poll(top).toBeLessThan(100);
  await chart.getByRole('button', { name: 'Revenue', exact: true }).click();
  await expect.poll(top).toBeGreaterThanOrEqual(100);
});

test('a funnel population hides with its drop-off, and legend state follows changing populations', async ({
  page,
}) => {
  await openChartExamples(page, ['Dynamic funnel focus']);
  const example = page.getByRole('region', {
    name: 'Dynamic funnel focus basic example',
    exact: true,
  });
  const chart = example.getByRole('figure', {
    name: 'Dynamic funnel plot',
    exact: true,
  });
  const legend = chart.getByRole('list', {
    name: 'Dynamic funnel plot series',
    exact: true,
  });
  // Each population is one legend entry: its conversion and drop-off bars together.
  expect(await legend.getByRole('listitem').allTextContents()).toEqual([
    'Free plan',
    'Paid plan',
    'Enterprise plan',
  ]);
  const bars = chart.locator('path.altertable-chart-bars');
  await expect.poll(() => bars.count()).toBe(6);
  const free = legend.getByRole('button', { name: 'Free plan', exact: true });
  await free.click();
  expect(await free.getAttribute('aria-pressed')).toBe('false');
  await expect.poll(() => bars.count()).toBe(4);
  await example.getByRole('button', { name: 'Remove Free plan' }).click();
  await expect.poll(() => legend.getByRole('listitem').count()).toBe(2);
  await expect.poll(() => bars.count()).toBe(4);
  const paid = legend.getByRole('button', { name: 'Paid plan', exact: true });
  await paid.click();
  await expect.poll(() => bars.count()).toBe(2);
  // The last population shown stays visible.
  await legend
    .getByRole('button', { name: 'Enterprise plan', exact: true })
    .click();
  await expect.poll(() => bars.count()).toBe(2);
});

test('independent legends preserve complete long names and expand on a phone', async ({
  mobilePage: page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await openChartExamples(page, ['LineChart — long labels']);
  const legend = page.getByRole('list', {
    name: 'Regional services legend',
    exact: true,
  });
  const label = legend.getByText('API — production workspaces in Europe (ms)', {
    exact: true,
  });
  await expect.poll(() => label.isVisible()).toBe(true);
  expect(await label.getAttribute('title')).toBe(
    'API — production workspaces in Europe (ms)'
  );
  expect(
    await label.evaluate(element => element.scrollWidth > element.clientWidth)
  ).toBe(true);
  await legend.getByRole('button', { name: '+9 more', exact: true }).tap();
  await expect.poll(() => legend.getByRole('listitem').count()).toBe(13);
  await expect
    .poll(() =>
      legend
        .getByText('Analytics — production workspaces in North America (ms)', {
          exact: true,
        })
        .isVisible()
    )
    .toBe(true);
  await page
    .getByRole('button', { name: 'Switch to dark theme', exact: true })
    .tap();
  await legend.getByRole('button', { name: 'Show fewer', exact: true }).tap();
  await expect.poll(() => legend.getByRole('listitem').count()).toBe(4);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
    )
    .toBe(true);
});

test('authored legends describe measures without controls and pie legends can be hidden from view', async ({
  page,
}) => {
  await openChartExamples(page, [
    'Standalone line',
    'Sparse retention',
    'Standalone pie',
  ]);
  const legend = page.getByRole('list', { name: 'Measures', exact: true });
  expect(await legend.getByRole('listitem').textContent()).toBe(
    'Response time (ms)'
  );
  expect(await legend.getByRole('button').count()).toBe(0);
  expect(await legend.getByRole('img').count()).toBe(0);
  const sparseRetention = page.getByRole('region', {
    name: 'Sparse retention basic example',
    exact: true,
  });
  expect(
    await sparseRetention
      .getByRole('list', { name: 'Sparse retention cohorts' })
      .getByRole('button')
      .count()
  ).toBe(0);
  const pie = page.getByRole('region', {
    name: 'Standalone pie basic example',
    exact: true,
  });
  const categories = pie.getByRole('list', {
    name: 'Standalone pie plot legend',
    exact: true,
  });
  expect(await categories.getByRole('listitem').count()).toBe(3);
  await pie
    .getByRole('button', { name: 'Hide pie legend', exact: true })
    .click();
  // The legend leaves the layout but stays for screen readers and keyboards.
  expect(await categories.getByRole('listitem').count()).toBe(3);
  expect(
    await categories
      .getByRole('listitem')
      .first()
      .evaluate(item => {
        const box = item.getBoundingClientRect();
        const hit = document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2
        );
        return item.contains(hit);
      })
  ).toBe(false);
  expect(
    await pie
      .getByRole('figure', { name: 'Standalone pie plot', exact: true })
      .isVisible()
  ).toBe(true);
  await pie
    .getByRole('button', { name: 'Show pie legend', exact: true })
    .click();
  expect(await categories.getByRole('listitem').count()).toBe(3);
});

test('hiding a stacked series lowers the series above it to the baseline', async ({
  page,
}) => {
  await openChartExamples(page, ['Sparse stacked bars']);
  const chart = page.getByRole('figure', {
    name: 'Sparse stacked bars',
    exact: true,
  });
  const bars = chart.locator('path.altertable-chart-bars');
  await expect.poll(() => bars.count()).toBe(2);
  const tick = chart.locator('svg text', { hasText: /^H3$/ });
  // Whether the last bar series fills the plot just above the baseline at H3,
  // where Organization B sits on Organization A until A is hidden.
  async function fillsBaseAtH3() {
    const label = (await tick.boundingBox())!;
    const bottom = await bars.evaluateAll(paths =>
      Math.max(...paths.map(path => path.getBoundingClientRect().bottom))
    );
    return bars.last().evaluate(
      (path, point) => {
        const svgPath = path as SVGPathElement;
        const local = new DOMPoint(point.x, point.y).matrixTransform(
          svgPath.getScreenCTM()!.inverse()
        );
        return svgPath.isPointInFill(local);
      },
      { x: label.x + label.width / 2, y: bottom - 2 }
    );
  }
  expect(await fillsBaseAtH3()).toBe(false);
  await chart
    .getByRole('button', { name: 'Organization A', exact: true })
    .click();
  await expect.poll(() => bars.count()).toBe(1);
  await expect.poll(fillsBaseAtH3).toBe(true);
});

test('pointing between two legend items always reaches one of them', async ({
  page,
}) => {
  await openChartExamples(page, ['LineChart — many series', 'Standalone pie']);
  const lists = [
    page
      .getByRole('region', {
        name: 'LineChart — many series basic example',
        exact: true,
      })
      .getByRole('list')
      .first(),
    page.getByRole('list', { name: 'Standalone pie plot legend', exact: true }),
  ];
  for (const list of lists) {
    await list.scrollIntoViewIfNeeded();
    const missed = await list.evaluate(element => {
      const buttons = [...element.querySelectorAll('button')].filter(
        button => !button.closest('.altertable-chart-legend-overflow')
      );
      const misses: string[] = [];
      for (const [index, button] of buttons.entries()) {
        const next = buttons[index + 1];
        if (!next) break;
        const a = button.getBoundingClientRect();
        const b = next.getBoundingClientRect();
        // The midpoint of the gap between two neighbours: beside each other on a
        // row, or one above the other in a column. A wrap to a new row has none.
        const sameRow = Math.abs(a.top - b.top) < 1;
        if (!sameRow && Math.abs(a.left - b.left) > 1) continue;
        const x = sameRow ? (a.right + b.left) / 2 : a.left + a.width / 2;
        const y = sameRow ? a.top + a.height / 2 : (a.bottom + b.top) / 2;
        const hit = document.elementFromPoint(x, y)?.closest('button');
        if (hit !== button && hit !== next)
          misses.push(button.textContent ?? '');
      }
      return misses;
    });
    expect(missed).toEqual([]);
  }
});
