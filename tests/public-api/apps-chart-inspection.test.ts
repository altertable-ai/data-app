import type { ComponentRef } from 'react';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';
import { openChartExamples } from '@/tests/public-api/chart-examples';

test('a composed chart names its parts and reads every measure with the keyboard', async ({
  page,
}) => {
  await openChartExamples(page, ['ComposedChart']);
  const name = 'Monthly revenue, forecast, and conversion';
  const chart = page.getByRole('figure', { name, exact: true });
  const legend = chart.getByRole('list', { name: `${name} series` });
  expect(await legend.getByRole('listitem').allTextContents()).toEqual([
    'Forecast (€k)',
    'Revenue (€k)',
    'Conversion (%)',
  ]);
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
  await page.keyboard.press('Home');
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => tooltip.textContent()).toContain('Jan');
  const january = await tooltip.textContent();
  expect(january).toContain('Revenue (€k)42');
  expect(january).toContain('Forecast (€k)40');
  expect(january).toContain('Conversion (%)2.4');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => tooltip.textContent()).toContain('Feb');
  expect(await tooltip.textContent()).toContain('Revenue (€k)48');
});

test('funnel readings give each population’s conversion and drop-off by step', async ({
  page,
  mobilePage,
}) => {
  for (const [current, touch] of [
    [page, false],
    [mobilePage, true],
  ] as const) {
    await openChartExamples(current, ['FunnelChart']);
    const chart = current.getByRole('figure', {
      name: 'Activation funnel',
      exact: true,
    });
    const step = chart.getByRole('button', { name: /^Signed up: / });
    const name = await step.getAttribute('aria-label');
    expect(name).toContain('Free plan 60% (600 of 1,000 users)');
    expect(name).toContain('Free plan drop-off 40% (400 of 1,000 users left)');
    expect(name).toContain('Paid plan 80% (400 of 500 users)');
    await step.scrollIntoViewIfNeeded();
    const box = (await step.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (touch) await current.touchscreen.tap(x, y);
    else await current.mouse.move(x, y);
    const tooltip = current.getByRole('tooltip');
    await expect.poll(() => tooltip.textContent()).toContain('Signed up');
    expect(await tooltip.textContent()).toContain('400 of 1,000 users left');
  }
});

test('a touch reading closes on a second tap or a tap outside the chart', async ({
  mobilePage: page,
}) => {
  await openChartExamples(page, ['FunnelChart']);
  const chart = page.getByRole('figure', {
    name: 'Activation funnel',
    exact: true,
  });
  const step = chart.getByRole('button', { name: /^Signed up: / });
  await step.scrollIntoViewIfNeeded();
  const box = (await step.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const tooltip = page.getByRole('tooltip');
  await page.touchscreen.tap(x, y);
  await expect.poll(() => tooltip.count()).toBe(1);
  await page.touchscreen.tap(x, y);
  await expect.poll(() => tooltip.count()).toBe(0);
  await page.touchscreen.tap(x, y);
  await expect.poll(() => tooltip.count()).toBe(1);
  const outside = (await chart.boundingBox())!;
  await page.touchscreen.tap(outside.x + outside.width / 2, outside.y - 8);
  await expect.poll(() => tooltip.count()).toBe(0);
});

test('funnel steps that share a name each keep their column', async ({
  page,
}) => {
  await openChartExamples(page, ['Funnel — repeated step names']);
  const funnel = page.getByRole('figure', {
    name: 'Repeated steps funnel',
    exact: true,
  });
  const labels = await funnel
    .locator('.altertable-chart-axis[data-side="bottom"] text')
    .allTextContents();
  expect(labels).toEqual(['Viewed pricing', 'Started trial', 'Viewed pricing']);
  expect(await funnel.locator('.altertable-chart-sample-column').count()).toBe(
    3
  );
  await funnel.getByRole('application').focus();
  await page.keyboard.press('End');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('40%40 of 100 users');
});

test('nested data keys inspect stacked bars and follow refreshed rows', async ({
  page,
}) => {
  await openChartExamples(page, ['Stacked bar inspection regressions']);
  const example = page.getByRole('region', {
    name: 'Stacked bar inspection regressions basic example',
    exact: true,
  });
  const chart = example.getByRole('figure', {
    name: 'Stacked bar inspection regressions',
    exact: true,
  });
  await chart.getByRole('application').focus();
  await page.keyboard.press('Home');
  for (let step = 0; step < 2; step++) await page.keyboard.press('ArrowRight');
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => tooltip.textContent()).toContain('H2');
  expect(await tooltip.textContent()).toContain('Organization B7');
  await example
    .getByRole('button', { name: 'Update bars' })
    .evaluate(button => (button as ComponentRef<'button'>).click());
  await expect.poll(() => tooltip.textContent()).toContain('Organization B9');
});

test('a time axis reads every series at the hovered time, wherever the pointer is', async ({
  page,
}) => {
  // Short enough that reaching the plot scrolls the page, leaving room to scroll back.
  await page.setViewportSize({ width: 1280, height: 400 });
  await openChartExamples(page, ['Query activity over time']);
  const chart = page.getByRole('figure', {
    name: 'Query activity over time',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  const tooltip = page.getByRole('tooltip');
  const readings: string[] = [];
  for (const y of [box.y + box.height - 30, box.y + 10]) {
    await page.mouse.move(box.x + box.width / 2, y);
    await expect.poll(() => tooltip.count()).toBe(1);
    readings.push((await tooltip.textContent())!);
  }
  expect(readings[0]).toContain('Queries');
  expect(readings[0]).toContain('Avg duration (ms)');
  expect(readings[1]).toBe(readings[0]);
  // Bars mark the inspected time with a band.
  expect(await chart.locator('.altertable-chart-band').count()).toBe(1);
  // Scrolling moves the plot from under the pointer, so inspection ends until the next move.
  await page.evaluate(() => window.scrollBy(0, -10));
  await expect.poll(() => tooltip.count()).toBe(0);
  await page.mouse.move(box.x + box.width / 2 + 4, box.y + 40);
  await expect.poll(() => tooltip.count()).toBe(1);
  await page.mouse.move(0, 0);
  await expect.poll(() => tooltip.count()).toBe(0);
});

test('chart menus show the focus ring only when the keyboard opens them', async ({
  page,
}) => {
  await openChartExamples(page, ['Query activity over time']);
  const plot = page
    .getByRole('figure', { name: 'Query activity over time', exact: true })
    .getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  const item = page.getByRole('menuitem').first();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, {
    button: 'right',
  });
  await expect.poll(() => item.isVisible()).toBe(true);
  expect(await item.getAttribute('data-focus-visible')).toBeNull();
  // Named for the inspected sample, once.
  expect(await page.getByRole('menu').getAttribute('aria-label')).toMatch(
    /^[^]+\d{4}[^]*\d$/
  );
  expect(await page.getByRole('menu').getAttribute('aria-label')).not.toMatch(
    /actions actions/
  );
  await page.keyboard.press('Escape');
  await expect.poll(() => item.count()).toBe(0);
  // Closing returns focus to the sample that asked for the menu.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.activeElement?.getAttribute('class') ===
          'altertable-chart-sample-column'
      )
    )
    .toBe(true);
  await page.mouse.move(0, 0);
  await plot.focus();
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+F10');
  await expect.poll(() => item.isVisible()).toBe(true);
  expect(await item.getAttribute('data-focus-visible')).toBe('true');
  await expect
    .poll(() =>
      page.evaluate(() => !!document.activeElement?.closest('[role=menu]'))
    )
    .toBe(true);
  await page.keyboard.press('Escape');
  await expect
    .poll(() => plot.evaluate(element => element === document.activeElement))
    .toBe(true);
});

test('readings for many series keep the largest values and count the rest', async ({
  page,
}) => {
  await openChartExamples(page, ['Pool usage across pods']);
  const chart = page.getByRole('figure', {
    name: 'Pool usage across pods',
    exact: true,
  });
  await chart.getByRole('application').focus();
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => tooltip.textContent()).toContain('+13 more');
  const values = await tooltip
    .locator('.altertable-chart-tooltip-value')
    .allTextContents();
  expect(values).toHaveLength(8);
  const numbers = values.map(Number);
  expect(numbers).toEqual(numbers.toSorted((a, b) => b - a));
});

test('chart tooltips draw in the top layer, inside the viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 420, height: 900 });
  await openChartExamples(page, ['Funnel — many populations']);
  // The last step's column sits against the chart's right edge.
  const step = page
    .getByRole('figure', { name: 'Many populations funnel', exact: true })
    .getByRole('button', { name: /^Completed onboarding: / });
  await step.hover();
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => tooltip.isVisible()).toBe(true);
  const tip = (await tooltip.boundingBox())!;
  expect(tip.x).toBeGreaterThanOrEqual(0);
  expect(tip.x + tip.width).toBeLessThanOrEqual(420);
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

test('a press released outside a chart ends its reading', async ({ page }) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', {
    name: 'Legacy conversion',
    exact: true,
  });
  const plot = chart.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  await page.mouse.move(box.x + box.width / 6, box.y + box.height / 2);
  await expect.poll(() => page.getByRole('tooltip').count()).toBe(1);
  await page.mouse.down();
  await page.mouse.move(1, 1, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => page.getByRole('tooltip').count()).toBe(0);
});

test('pointing anywhere along a horizontal bar marks its category on linked charts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/charts');
  const revenue = page.getByRole('figure', {
    name: 'Revenue by plan',
    exact: true,
  });
  const cursor = page
    .getByRole('figure', { name: 'Plan trend', exact: true })
    .locator('[data-atbl-internal-linked-cursor]');
  async function cursorAt(plan: string, offset: number) {
    const name = revenue.getByText(plan).first();
    await name.scrollIntoViewIfNeeded();
    const box = (await name.boundingBox())!;
    await page.mouse.move(box.x + offset, box.y + box.height / 2, { steps: 3 });
    await expect.poll(() => cursor.count()).toBe(1);
    return cursor.evaluate(element => element.getBoundingClientRect().x);
  }
  const starter = await cursorAt('Starter monthly self-serve', 4);
  expect(await cursorAt('Starter monthly self-serve', 200)).toBe(starter);
  expect(await cursorAt('Business monthly self-serve', 4)).not.toBe(starter);
});

test('Escape closes a hovered reading while focus is elsewhere', async ({
  page,
}) => {
  await openChartExamples(page, ['ComposedChart']);
  const sample = page
    .getByRole('figure', { name: 'Monthly revenue, forecast, and conversion' })
    .getByRole('button', { name: /^Apr: / });
  await sample.hover();
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => tooltip.count()).toBe(1);
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe(
    'BODY'
  );
  await page.keyboard.press('Escape');
  await expect.poll(() => tooltip.count()).toBe(0);
});
