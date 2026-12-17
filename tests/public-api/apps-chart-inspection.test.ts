import type { ComponentRef } from 'react';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';
import { openChartExamples } from '@/tests/public-api/chart-examples';

test('mixed chart series describe their measures and inspect the same monthly values with the keyboard', async ({
  page,
}) => {
  await openChartExamples(page, ['ComposedChart']);
  const chart = page.getByRole('figure', {
    name: 'Monthly revenue, forecast, and conversion',
    exact: true,
  });
  expect(
    await chart
      .getByRole('application', {
        name: 'Monthly revenue, forecast, and conversion',
        exact: true,
      })
      .count()
  ).toBe(1);
  const legend = chart.getByRole('list', { name: 'Chart legend', exact: true });
  await expect.poll(() => legend.getByRole('listitem').count()).toBe(3);
  for (const name of ['Revenue (€k)', 'Forecast (€k)', 'Conversion (%)']) {
    await expect
      .poll(() => legend.getByText(name, { exact: true }).isVisible())
      .toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
    )
    .toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await chart.getByRole('application').focus();
  await expect
    .poll(() => chart.getByRole('tooltip').textContent())
    .toContain('Jan');
  await expect
    .poll(() => chart.getByRole('tooltip').textContent())
    .toContain('42');
  await expect
    .poll(() => chart.getByRole('tooltip').textContent())
    .toContain('2.4');
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => chart.getByRole('tooltip').textContent())
    .toContain('Feb');
  await expect
    .poll(() => chart.getByRole('tooltip').textContent())
    .toContain('48');
});

test('funnel inspection follows the hovered or tapped conversion and drop-off portion', async ({
  page,
  mobilePage,
}) => {
  for (const [current, touch] of [
    [page, false],
    [mobilePage, true],
  ] as const) {
    await current.setViewportSize({ width: 1280, height: 900 });
    await openChartExamples(current, ['FunnelChart']);
    const plot = current.getByRole('figure', {
      name: 'Activation funnel plot',
      exact: true,
    });
    await plot.scrollIntoViewIfNeeded();
    const visited = await plot
      .getByText('Visited', { exact: true })
      .boundingBox();
    const signedUp = await plot
      .getByText('Signed up', { exact: true })
      .boundingBox();
    const zero = await plot.getByText('0%', { exact: true }).boundingBox();
    const hundred = await plot.getByText('100%', { exact: true }).boundingBox();
    const center = signedUp!.x + signedUp!.width / 2;
    const band = center - (visited!.x + visited!.width / 2);
    const x = center - band / 4;
    const bottom = zero!.y + zero!.height / 2;
    const top = hundred!.y + hundred!.height / 2;
    for (const [rate, expected] of [
      [0.3, '600 of 1,000 users'],
      [0.8, '400 of 1,000 users'],
    ] as const) {
      const y = bottom - (bottom - top) * rate;
      if (touch) await current.touchscreen.tap(x, y);
      else await current.mouse.move(x, y);
      await expect
        .poll(() => plot.getByRole('tooltip').textContent())
        .toContain(expected);
      expect(await plot.getByRole('tooltip').textContent()).not.toContain(
        'Paid plan'
      );
      await expect
        .poll(() => plot.getByRole('tooltip').textContent())
        .toContain(rate === 0.3 ? '60% conversion' : '40% drop-off');
    }
    await plot.getByRole('application').focus();
    await current.keyboard.press('ArrowRight');
    await expect
      .poll(() => plot.getByRole('tooltip').textContent())
      .toContain('Paid plan');
  }
});

test('default composed inspection formats the hovered measure and restores complete keyboard readings', async ({
  page,
}) => {
  await openChartExamples(page, ['Hover defaults']);
  const bars = page.getByRole('figure', { name: 'Hover bars', exact: true });
  const barPlot = bars.getByRole('application');
  await barPlot.scrollIntoViewIfNeeded();
  const label = await barPlot.getByText('One', { exact: true }).boundingBox();
  const barBounds = await barPlot.boundingBox();
  // The fixture's grouped bars straddle the category label with a 4px gap.
  await page.mouse.move(
    label!.x + label!.width / 2 + 17,
    barBounds!.y + barBounds!.height * 0.8
  );
  await expect
    .poll(() => bars.getByRole('tooltip').textContent())
    .toContain('Green : 1,234.568');
  expect(await bars.getByRole('tooltip').textContent()).not.toContain('Purple');
  const lines = page.getByRole('figure', { name: 'Hover lines', exact: true });
  const plot = lines.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const bounds = await plot.boundingBox();
  await page.mouse.move(
    bounds!.x + bounds!.width * 0.25,
    bounds!.y + bounds!.height * 0.65
  );
  await expect
    .poll(() => lines.getByRole('tooltip').textContent())
    .toContain('Green : 1,234.568');
  expect(await lines.getByRole('tooltip').getByRole('listitem').count()).toBe(
    1
  );
  await page.mouse.move(0, 0);
  await plot.focus();
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => lines.getByRole('tooltip').textContent())
    .toContain('Purple');
});

test('sparse stacked bars follow the nearest populated hour and closest visible series', async ({
  page,
}) => {
  await openChartExamples(page, ['Sparse stacked bars']);
  const chart = page.getByRole('region', {
    name: 'Sparse stacked bars basic example',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const bars = await chart
    .locator('.recharts-bar-rectangle')
    .evaluateAll(elements =>
      elements
        .map(element => element.getBoundingClientRect())
        .filter(rect => rect.width > 0 && rect.height > 0)
        .map(rect => ({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
        }))
        .sort((left, right) => left.x - right.x || right.y - left.y)
    );
  const [a0, b2, a3, b3] = bars;
  const tooltip = chart.getByRole('tooltip');
  await page.mouse.move(a0!.x + a0!.width / 2, a0!.y + a0!.height / 2);
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Organization A : 5');
  await page.mouse.move(b2!.x + b2!.width / 2, b2!.y + b2!.height / 2);
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Organization B : 7');
  const anchored = (await tooltip.boundingBox())!;
  const distanceToBar = Math.min(
    Math.abs(anchored.x - (b2!.x + b2!.width)),
    Math.abs(anchored.x + anchored.width - b2!.x)
  );
  expect(distanceToBar).toBeLessThanOrEqual(20);
  await page.mouse.move(b2!.x + b2!.width / 2, b2!.y - 20);
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Organization B : 7');
  expect(await tooltip.boundingBox()).toEqual(anchored);
  const emptyHour = await plot.getByText('H1', { exact: true }).boundingBox();
  await page.mouse.move(
    emptyHour!.x + emptyHour!.width * 0.75,
    b2!.y + b2!.height / 2
  );
  await expect.poll(() => tooltip.textContent()).toContain('H2');
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Organization B : 7');
  expect(await tooltip.boundingBox()).toEqual(anchored);
  const nullHour = await plot.getByText('H4', { exact: true }).boundingBox();
  await page.mouse.move(
    nullHour!.x + nullHour!.width / 2,
    b3!.y + b3!.height / 2
  );
  await expect.poll(() => tooltip.isVisible()).toBe(true);
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Organization B : 3');
  await page.mouse.move(a3!.x + a3!.width / 2, a3!.y + a3!.height / 2);
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Organization A : 2');
  const axisBaseline = await plot
    .locator('.recharts-xAxis .recharts-cartesian-axis-line')
    .evaluate(element => element.getBoundingClientRect().y);
  const lowBarTooltip = (await tooltip.boundingBox())!;
  expect(
    axisBaseline - (lowBarTooltip.y + lowBarTooltip.height)
  ).toBeGreaterThanOrEqual(8);
  await expect
    .poll(() =>
      chart.locator('.recharts-bar-rectangle [opacity="0.75"]').count()
    )
    .toBe(1);
  await page.mouse.move(b3!.x + b3!.width / 2, b3!.y + b3!.height / 2);
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Organization B : 3');
  await expect
    .poll(() =>
      chart.locator('.recharts-bar-rectangle [opacity="0.75"]').count()
    )
    .toBe(1);

  await page.setViewportSize({ width: 320, height: 900 });
  await plot.scrollIntoViewIfNeeded();
  const rightmostBar = await chart
    .locator('.recharts-bar-rectangle')
    .evaluateAll(
      elements =>
        elements
          .map(element => element.getBoundingClientRect())
          .filter(rect => rect.width > 0 && rect.height > 0)
          .map(rect => ({
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
          }))
          .sort((left, right) => right.x - left.x)[0]
    );
  await page.mouse.move(
    rightmostBar!.x + rightmostBar!.width / 2,
    rightmostBar!.y + rightmostBar!.height / 2
  );
  await expect.poll(() => tooltip.isVisible()).toBe(true);
  const narrowPlot = (await plot.boundingBox())!;
  const narrowTooltip = (await tooltip.boundingBox())!;
  expect(narrowTooltip.x).toBeGreaterThanOrEqual(narrowPlot.x);
  expect(narrowTooltip.x + narrowTooltip.width).toBeLessThanOrEqual(
    narrowPlot.x + narrowPlot.width
  );
});

test('brushed stacked bars inspect nested values and authored shapes after data and size changes', async ({
  page,
}) => {
  await openChartExamples(page, ['Stacked bar inspection regressions']);
  const chart = page.getByRole('region', {
    name: 'Stacked bar inspection regressions basic example',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const bShape = chart.locator('[data-custom-shape="b"]');
  await expect.poll(() => bShape.count()).toBeGreaterThan(0);
  const bBar = (await bShape.first().boundingBox())!;
  const pointer = { x: bBar.x + bBar.width / 2, y: bBar.y + bBar.height / 2 };
  await page.mouse.move(pointer.x, pointer.y);
  const tooltip = chart.getByRole('tooltip');
  await expect.poll(() => tooltip.textContent()).toContain('H2');
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Organization B : 7');
  await expect
    .poll(() => chart.locator('[data-custom-active-shape="b"]').count())
    .toBe(1);
  expect(
    await chart
      .locator('[data-custom-active-shape="b"]')
      .getAttribute('data-inspection-active')
  ).toBe('true');

  await chart.getByRole('button', { name: 'Update bars' }).evaluate(button => {
    (button as ComponentRef<'button'>).click();
  });
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Organization B : 9');

  await chart.locator('figure.altertable-composed-chart').evaluate(element => {
    (element as HTMLElement).style.width = '70%';
  });
  await expect
    .poll(async () => {
      const bar = await chart
        .locator('[data-custom-active-shape="b"]')
        .first()
        .boundingBox();
      const tip = await tooltip.boundingBox();
      if (!bar || !tip) return Infinity;
      return Math.min(
        Math.abs(tip.x - (bar.x + bar.width)),
        Math.abs(tip.x + tip.width - bar.x)
      );
    })
    .toBeLessThanOrEqual(20);
});

test('a mixed chart inspects the nearest line point or stacked bar and preserves authored shapes', async ({
  page,
}) => {
  await openChartExamples(page, ['Mixed stacked inspection']);
  const chart = page.getByRole('region', {
    name: 'Mixed stacked inspection basic example',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const a = (await chart
    .locator('.recharts-bar-rectangle [name="Organization A"]')
    .first()
    .boundingBox())!;
  const b = (await chart
    .locator('.recharts-bar-rectangle [name="Organization B"]')
    .first()
    .boundingBox())!;
  expect(
    await chart
      .locator('.recharts-bar-rectangle [name="Organization A"]')
      .first()
      .getAttribute('fill')
  ).toBe('#13579b');
  const tooltip = chart.getByRole('tooltip');
  const linePoint = await chart
    .locator('.recharts-line-curve')
    .evaluate(path => {
      const curve = path as ComponentRef<'path'>;
      const point = curve.getPointAtLength(0);
      const screen = point.matrixTransform(curve.getScreenCTM()!);
      return { x: screen.x, y: screen.y };
    });
  await page.mouse.move(linePoint.x, linePoint.y);
  await expect.poll(() => tooltip.textContent()).toContain('Trend : 11');
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Organization B : 3');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Organization A : 5');
  await expect
    .poll(() => chart.locator('[data-active-shape="a"]').count())
    .toBe(1);
  await chart
    .getByRole('button', { name: 'Trend', exact: true })
    .evaluate(button => {
      button.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
  await expect
    .poll(() =>
      chart
        .locator('[data-active-shape="a"]')
        .evaluate(element => Boolean(element.closest('g[opacity="0.2"]')))
    )
    .toBe(true);
});

for (const name of [
  'Wrapped category axis inspection',
  'Wrapped vertical category axis inspection',
]) {
  test(`${name} supplies the tooltip label for the selected axis ID`, async ({
    page,
  }) => {
    await openChartExamples(page, [name]);
    const chart = page.getByRole('region', {
      name: `${name} basic example`,
      exact: true,
    });
    await chart.getByRole('application').scrollIntoViewIfNeeded();
    const bar = (await chart
      .locator('.recharts-bar-rectangle path')
      .first()
      .boundingBox())!;
    await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
    const tooltip = chart.getByRole('tooltip');
    await expect.poll(() => tooltip.textContent()).toContain('H0');
    expect(await tooltip.textContent()).not.toContain('Wrong 0');
  });
}

test('touch inspection retains only the tapped series after releasing the screen', async ({
  mobilePage: page,
}) => {
  await openChartExamples(page, ['Hover defaults']);
  const chart = page.getByRole('figure', { name: 'Hover bars', exact: true });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const label = await plot.getByText('One', { exact: true }).boundingBox();
  const bounds = await plot.boundingBox();
  for (const [offset, reading, other] of [
    [17, 'Green : 1,234.568', 'Purple'],
    [-17, 'Purple : 2,400.123', 'Green'],
  ] as const) {
    await page.touchscreen.tap(
      label!.x + label!.width / 2 + offset,
      bounds!.y + bounds!.height * 0.8
    );
    await expect
      .poll(() => chart.getByRole('tooltip').textContent())
      .toContain(reading);
    expect(await chart.getByRole('tooltip').textContent()).not.toContain(other);
  }
});

test('area and line inspection shows only the nearest measure with formatted precision', async ({
  page,
}) => {
  await openChartExamples(page, ['Inspection lines', 'Inspection areas']);
  for (const name of ['Inspection areas', 'Inspection lines']) {
    const chart = page.getByRole('region', { name, exact: true });
    const plot = chart.getByRole('application');
    await plot.scrollIntoViewIfNeeded();
    const bounds = await plot.boundingBox();
    // The lower fixture series lies near two thirds of the plot height.
    await page.mouse.move(
      bounds!.x + bounds!.width / 2,
      bounds!.y + bounds!.height * 0.65
    );
    const tooltip = chart.getByRole('tooltip');
    await expect.poll(() => tooltip.textContent()).toContain('Green');
    expect(await tooltip.getByRole('listitem').count()).toBe(1);
    expect(await tooltip.textContent()).not.toMatch(/\d\.\d{4}/);
  }
});

test('single-series inspection remains available away from the line', async ({
  page,
}) => {
  await openChartExamples(page, ['Inspection single line']);
  const chart = page.getByRole('region', {
    name: 'Inspection single line',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const bounds = await plot.boundingBox();
  await page.mouse.move(
    bounds!.x + bounds!.width / 2,
    bounds!.y + bounds!.height * 0.8
  );
  const tooltip = chart.getByRole('tooltip');
  await expect.poll(() => tooltip.isVisible()).toBe(true);
  expect(await tooltip.textContent()).toContain('Purple');
  expect(await tooltip.getByRole('listitem').count()).toBe(1);
});

test('tooltip stays anchored while moving vertically around the same point', async ({
  page,
}) => {
  await openChartExamples(page, ['Inspection lines']);
  const chart = page.getByRole('region', {
    name: 'Inspection lines',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const bounds = await plot.boundingBox();
  const point = {
    x: bounds!.x + bounds!.width / 2,
    y: bounds!.y + bounds!.height * 0.6,
  };
  await page.mouse.move(point.x, point.y + 10);
  const tooltip = chart.getByRole('tooltip');
  await expect.poll(() => tooltip.isVisible()).toBe(true);
  const content = await tooltip.textContent();
  // A new tooltip is drawn once before it measures itself; wait until it sits beside the pointer.
  await expect
    .poll(async () => (await tooltip.boundingBox())!.x)
    .toBeGreaterThan(point.x);
  const initial = await tooltip.boundingBox();
  for (const offset of [20, 30, 15]) {
    await page.mouse.move(point.x, point.y + offset);
    expect(await tooltip.textContent()).toBe(content);
    expect(await tooltip.boundingBox()).toEqual(initial);
  }
  await page.mouse.move(point.x + 70, point.y + 10);
  await expect.poll(() => tooltip.textContent()).not.toBe(content);
});

test('composed inspection switches between nearest pointer series and complete keyboard readings', async ({
  page,
}) => {
  await openChartExamples(page, ['Inspection lines']);
  const chart = page.getByRole('region', {
    name: 'Inspection lines',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const bounds = await plot.boundingBox();
  const tooltip = chart.getByRole('tooltip');
  // Inspect empty plot space near the lower series, then near the upper series.
  for (const [height, name] of [
    [0.65, 'Green'],
    [0.25, 'Purple'],
    [0.65, 'Green'],
  ] as const) {
    await page.mouse.move(
      bounds!.x + bounds!.width / 2,
      bounds!.y + bounds!.height * height
    );
    await expect.poll(() => tooltip.textContent()).toContain(name);
    await expect.poll(() => tooltip.getByRole('listitem').count()).toBe(1);
  }
  await plot.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => tooltip.getByRole('listitem').count()).toBe(2);
  expect(await tooltip.textContent()).toContain('Green');
  expect(await tooltip.textContent()).toContain('Purple');
  await page.mouse.move(
    bounds!.x + bounds!.width / 2,
    bounds!.y + bounds!.height * 0.65
  );
  await expect.poll(() => tooltip.textContent()).toContain('Green');
  await expect.poll(() => tooltip.getByRole('listitem').count()).toBe(1);
});

for (const name of ['Hover bars', 'Inspection lines', 'Inspection areas']) {
  for (const exit of ['leave', 'blur']) {
    test(`${name} ${exit} restores complete focus readings`, async ({
      page,
    }) => {
      // Leaving moves the pointer to the Hover lines plot.
      await openChartExamples(
        page,
        name === 'Hover bars' ? ['Hover defaults'] : ['Hover defaults', name]
      );
      const chart = page.getByRole(
        name === 'Hover bars' ? 'figure' : 'region',
        {
          name: name === 'Hover bars' ? name : `${name} basic example`,
          exact: true,
        }
      );
      const plot = chart.getByRole('application');
      const tooltip = chart.getByRole('tooltip');
      if (exit === 'blur') {
        // Keep the previous focus target in view so tabbing away cannot scroll.
        await page.setViewportSize({ width: 1280, height: 2400 });
      }
      await plot.scrollIntoViewIfNeeded();
      if (exit === 'blur') await plot.focus();
      const bounds = (await plot.boundingBox())!;
      const label =
        name === 'Hover bars'
          ? (await plot.getByText('One', { exact: true }).boundingBox())!
          : null;
      await page.mouse.move(
        label ? label.x + label.width / 2 + 17 : bounds.x + bounds.width / 2,
        bounds.y + bounds.height * (label ? 0.8 : 0.65)
      );
      await expect.poll(() => tooltip.getByRole('listitem').count()).toBe(1);
      if (exit === 'leave') {
        // Leave for a stable sibling plot without focusing the inspected plot.
        await page
          .getByRole('application', { name: 'Hover lines', exact: true })
          .hover();
        await expect.poll(() => tooltip.isVisible()).toBe(false);
      } else {
        // Move keyboard focus out of the plot while the pointer stays over it.
        const scrollY = await page.evaluate(() => window.scrollY);
        await page.keyboard.press('Shift+Tab');
        expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
        await expect
          .poll(() =>
            plot.evaluate(element => element.contains(document.activeElement))
          )
          .toBe(false);
      }
      await plot.focus();
      await expect.poll(() => tooltip.getByRole('listitem').count()).toBe(2);
    });
  }
}

test('time-axis inspection reads every series at the hovered time with a cursor', async ({
  page,
}) => {
  await openChartExamples(page, ['Query activity over time']);
  const chart = page.getByRole('region', {
    name: 'Query activity over time basic example',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const bar = (await chart
    .locator('.recharts-bar-rectangle path')
    .nth(10)
    .boundingBox())!;
  const grid = (await chart.locator('.recharts-cartesian-grid').boundingBox())!;
  const tooltip = chart.getByRole('tooltip');
  const readings: string[] = [];
  // Low on the bar, then at the top of the plot: the same time either way.
  for (const y of [bar.y + bar.height - 4, grid.y + 4]) {
    await page.mouse.move(bar.x + bar.width / 2, y);
    await expect.poll(() => tooltip.getByRole('listitem').count()).toBe(2);
    readings.push((await tooltip.textContent())!);
  }
  expect(readings[0]).toContain('Queries');
  expect(readings[0]).toContain('Avg duration (ms)');
  expect(readings[1]).toBe(readings[0]);
  await expect
    .poll(() => chart.locator('.recharts-tooltip-cursor').count())
    .toBe(1);
  await page.mouse.move(0, 0);
  await expect.poll(() => tooltip.count()).toBe(0);
});

test('long time-axis readings keep the largest values and count the rest', async ({
  page,
}) => {
  await openChartExamples(page, ['Pool usage across pods']);
  const chart = page.getByRole('region', {
    name: 'Pool usage across pods basic example',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const bounds = (await plot.boundingBox())!;
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 3
  );
  const tooltip = chart.getByRole('tooltip');
  await expect.poll(() => tooltip.getByRole('listitem').count()).toBe(9);
  expect(await tooltip.textContent()).toContain('+12 more');
});

test('expanding a crowded legend keeps the plot height', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 900 });
  await openChartExamples(page, ['Pool usage across pods']);
  const chart = page.getByRole('region', {
    name: 'Pool usage across pods basic example',
    exact: true,
  });
  await chart.scrollIntoViewIfNeeded();
  const grid = chart.locator('.recharts-cartesian-grid');
  const before = (await grid.boundingBox())!.height;
  const legend = chart.getByRole('list', { name: 'Chart legend', exact: true });
  await legend.getByRole('button', { name: /more$/ }).click();
  await expect.poll(() => legend.getByRole('listitem').count()).toBe(22);
  await expect
    .poll(async () => Math.abs((await grid.boundingBox())!.height - before))
    .toBeLessThan(1);
  await legend.getByRole('button', { name: 'Show fewer', exact: true }).click();
  await expect
    .poll(async () => Math.abs((await grid.boundingBox())!.height - before))
    .toBeLessThan(1);
});

test('composed inspection closes on scroll and resumes on the next pointer move', async ({
  page,
}) => {
  await openChartExamples(page, ['Query activity over time']);
  const chart = page.getByRole('region', {
    name: 'Query activity over time basic example',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const bounds = (await plot.boundingBox())!;
  const point = { x: bounds.x + bounds.width / 2, y: bounds.y + 40 };
  await page.mouse.move(point.x, point.y);
  const tooltip = chart.getByRole('tooltip');
  await expect.poll(() => tooltip.count()).toBe(1);
  await page.evaluate(() => window.scrollBy(0, 10));
  await expect.poll(() => tooltip.count()).toBe(0);
  await expect
    .poll(() => chart.locator('.recharts-tooltip-cursor').count())
    .toBe(0);
  await page.mouse.move(point.x + 2, point.y);
  await expect.poll(() => tooltip.count()).toBe(1);
});

test('chart tooltips draw above the card and scroll area that contain the chart', async ({
  page,
}) => {
  await page.setViewportSize({ width: 420, height: 900 });
  await openChartExamples(page, ['Funnel — many populations']);
  const chart = page.getByRole('region', {
    name: 'Funnel — many populations basic example',
    exact: true,
  });
  await chart.scrollIntoViewIfNeeded();
  const scroll = (await chart
    .locator('.altertable-funnel-scroll')
    .boundingBox())!;
  // The last visible population sits against the scroll area's right edge.
  await page.mouse.move(scroll.x + scroll.width - 40, scroll.y + 120);
  const tooltip = chart.getByRole('tooltip');
  await expect.poll(() => tooltip.isVisible()).toBe(true);
  const box = (await tooltip.boundingBox())!;
  // The tooltip extends past its scroll area yet stays inside the viewport.
  expect(box.x + box.width).toBeGreaterThan(scroll.x + scroll.width);
  expect(box.x + box.width).toBeLessThanOrEqual(420);
  // Drawn in the top layer, so no card or scroll area clips it.
  expect(
    await tooltip.evaluate(element => element.closest(':popover-open') != null)
  ).toBe(true);
});

test('scatter inspection follows the hovered or tapped point and describes it', async ({
  page,
  mobilePage,
}) => {
  for (const [current, touch] of [
    [page, false],
    [mobilePage, true],
  ] as const) {
    await current.goto('/chart-grids');
    const chart = current.getByRole('figure', {
      name: 'Grid scatter',
      exact: true,
    });
    const tooltip = current.getByRole('tooltip');
    function point(index: number) {
      return chart.getByRole('button', {
        name: `Sample ${index}: Traffic ${index * 50} requests, Latency ${index * 50} ms`,
        exact: true,
      });
    }
    for (const index of [1, 2]) {
      if (touch) await point(index).tap();
      else await point(index).hover();
      await expect
        .poll(() => tooltip.textContent())
        .toBe(
          `Sample ${index}Traffic: ${index * 50} requestsLatency: ${index * 50} ms`
        );
      expect(await tooltip.count()).toBe(1);
      expect(await point(index).getAttribute('aria-describedby')).toBe(
        await tooltip.getAttribute('id')
      );
    }
    expect(await point(1).getAttribute('aria-describedby')).toBeNull();
    if (touch) await point(2).tap();
    else await current.keyboard.press('Escape');
    await expect.poll(() => tooltip.count()).toBe(0);
    expect(await point(2).getAttribute('aria-describedby')).toBeNull();
  }
});
