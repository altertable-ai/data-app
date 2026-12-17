import type { Locator, Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

/** The drawing of the chart named `name`: its axes, marks, and labels. */
function plotOf(page: Page, name: string) {
  return page
    .getByRole('figure', { name, exact: true })
    .locator('svg.altertable-chart-svg');
}

/** The keyboard and pointer inspection surface beside a chart's drawing. */
function surfaceOf(plot: Locator) {
  return plot.locator('xpath=ancestor::figure[1]').getByRole('application');
}

test('time axes adapt date and time labels, retain context, and leave categories intact', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/date-axes');
  function axis(name: string) {
    return plotOf(page, name);
  }
  await expect
    .poll(() => axis('A year · monthly points').textContent())
    .toContain('2026');
  expect(await axis('A year · monthly points').textContent()).toMatch(
    /Jan|Apr|Jul|Oct/
  );
  expect(await axis('A year · monthly points').textContent()).not.toMatch(
    /\d{4}-\d{2}/
  );
  expect(await axis('Six weeks · daily points').textContent()).toContain(
    '2025'
  );
  expect(await axis('Six weeks · daily points').textContent()).toContain(
    '2026'
  );
  expect(await axis('Two days · hourly points').textContent()).toMatch(
    /\d{2}:00/
  );
  expect(await axis('Two days · hourly points').textContent()).toContain('Oct');
  expect(await axis('Two days · hourly points').textContent()).not.toContain(
    '2026'
  );
  expect(await axis('90 minutes · minute points').textContent()).not.toMatch(
    /Oct|2026/
  );
  expect(await axis('90 minutes · minute points').textContent()).toMatch(
    /\d{2}:\d{2}/
  );
  expect(await axis('Plan tiers · categorical axis').textContent()).toContain(
    'Free'
  );
  expect(await axis('Plan tiers · categorical axis').textContent()).toContain(
    'Custom'
  );
  const plot = plotOf(page, '90 minutes · minute points');
  await surfaceOf(plot).focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => tooltip.textContent()).toContain('Oct 14, 2026');
  expect(await tooltip.textContent()).not.toContain('UTC');
  expect(await tooltip.textContent()).not.toContain('000Z');
  expect(errors).toEqual([]);
});

test('time ticks fit narrow cards and stay readable in both themes', async ({
  page,
}) => {
  await page.goto('/date-axes');
  for (const width of [1280, 640, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const plot of await page.locator('svg.altertable-chart-svg').all()) {
      await expect
        .poll(async () => {
          // Match displayed category/date text, excluding numeric Y-axis readings.
          const labels = await plot.getByText(/\D|^\d{4}$/).all();
          const boxes = await Promise.all(
            labels.map(label => label.boundingBox())
          );
          return (
            boxes.length > 0 &&
            boxes.every(
              (box, index) =>
                box &&
                boxes
                  .slice(index + 1)
                  .every(
                    other =>
                      other &&
                      (box.y + box.height <= other.y ||
                        other.y + other.height <= box.y ||
                        box.x + box.width + 3 <= other.x ||
                        other.x + other.width + 3 <= box.x)
                  )
            )
          );
        })
        .toBe(true);
    }
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
      )
      .toBe(true);
  }
  await page.getByRole('button', { name: 'Dark theme', exact: true }).click();
  expect(await page.locator('svg.altertable-chart-svg').count()).toBe(5);
});

test('time axes preserve irregular spacing, fine precision, numeric opt-in and category overrides', async ({
  page,
}) => {
  await page.goto('/date-axes?edge-cases');
  const yearly = plotOf(page, 'Twelve years · annual points');
  await expect.poll(() => yearly.textContent()).toMatch(/20\d{2}/);
  expect(await yearly.textContent()).not.toMatch(/Jan|Feb|Mar/);
  const uneven = plotOf(page, 'Uneven observations · leap year');
  expect(await uneven.textContent()).not.toContain('2024');
  expect(await uneven.textContent()).toMatch(/Feb|Mar|Apr/);
  await uneven.scrollIntoViewIfNeeded();
  // Lines span the plot from the first sample to the last.
  const bounds = await surfaceOf(uneven).boundingBox();
  const left = bounds!.x;
  const right = bounds!.x + bounds!.width;
  // Three daily gaps precede a month-long gap: quarter/late plot positions inspect
  // Mar 1 / Apr 1, rather than the Feb 28 / Mar 1 readings of equal category spacing.
  for (const [fraction, date] of [
    [0.25, 'Mar 1, 2024'],
    [0.8, 'Apr 1, 2024'],
  ] as const) {
    await page.mouse.move(
      left + (right - left) * fraction,
      bounds!.y + bounds!.height / 2
    );
    await expect
      .poll(() => page.getByRole('tooltip').textContent())
      .toContain(date);
  }
  await page.mouse.move(0, 0);
  const fine = plotOf(page, 'One second · milliseconds');
  await surfaceOf(fine).focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toMatch(/09:30:00\.\d{3}/);
  expect(await page.getByRole('tooltip').textContent()).not.toContain('UTC');
  expect(
    await plotOf(page, 'Epoch milliseconds · explicit UTC').textContent()
  ).toContain(':00');
  expect(
    await plotOf(page, 'Date-like categories · explicit category').textContent()
  ).toContain('2024-01-01');
});

test('temporal input preserves single and repeated instants and falls back for mixed categories', async ({
  page,
}) => {
  await page.goto('/date-axes?edge-cases');
  for (const [name, date] of [
    ['One observed date', 'Feb 29, 2024'],
    ['Repeated instants', '09:30:00.125'],
    ['Date observations', 'Mar 1, 2024'],
  ] as const) {
    const plot = plotOf(page, name);
    await surfaceOf(plot).focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(() => page.getByRole('tooltip').textContent())
      .toContain(date);
  }
  const categories = plotOf(page, 'Mixed date and category');
  expect(await categories.textContent()).toContain('2024-02-29');
  expect(await categories.textContent()).toContain('Unknown');
});

test('authored category accessors and UTC tick overrides retain their public contracts', async ({
  page,
}) => {
  await page.goto('/date-axes?edge-cases');
  const categories = plotOf(page, 'Authored category accessor');
  await expect
    .poll(() => categories.textContent())
    .toContain('[Tier: Starter]');
  expect(await categories.textContent()).toContain('[Tier: Team]');
  const formatted = plotOf(page, 'UTC ticks with authored formatter');
  await expect.poll(() => formatted.textContent()).toContain('Hour 0');
  expect(await formatted.textContent()).toContain('Hour 12');
  await surfaceOf(formatted).focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Oct 14, 2026');
  const explicit = plotOf(page, 'UTC ticks with authored positions');
  // Tick positions are the chart's: authored ones are ignored.
  expect(await explicit.textContent()).toContain('06:00');
});

test('authored hourly ticks keep readable date titles in tooltips', async ({
  page,
}) => {
  await page.goto('/date-axes?edge-cases');
  const chart = plotOf(page, 'Hourly categories · authored labels');
  await expect.poll(() => chart.textContent()).toContain('Hour 1');
  await surfaceOf(chart).focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  const tooltip = page.getByRole('tooltip');
  await expect
    .poll(() => tooltip.textContent())
    .toContain('Oct 14, 2026, 01:00');
  expect(await tooltip.textContent()).not.toContain('2026-10-14T');
});
