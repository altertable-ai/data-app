import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('a pie without its legend still reads and acts on every part by keyboard', async ({
  page,
}) => {
  await page.goto('/charts');
  const pie = page.getByRole('figure', {
    name: 'Plans without a legend',
    exact: true,
  });
  const free = pie.getByRole('button', { name: /^Free/ });
  await expect.poll(() => pie.getByRole('button').count()).toBe(2);
  await free.focus();
  // Focus highlights the part, and its share takes the center.
  await expect
    .poll(() => pie.locator('.altertable-pie-slice[data-active]').count())
    .toBe(1);
  await expect
    .poll(() => pie.locator('.altertable-pie-center').textContent())
    .toContain('Free');
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.getByLabel('Opened').textContent())
    .toBe('plan free');
});

test('scatter points take one tab stop and arrow keys move between them', async ({
  page,
}) => {
  await page.goto('/charts');
  const scatter = page.getByRole('figure', {
    name: 'Workspaces by cost',
    exact: true,
  });
  const points = scatter.locator('.altertable-scatter-point');
  await expect.poll(() => points.count()).toBe(2);
  // The leftmost point is the tab stop, whatever the items' order.
  await expect
    .poll(() => scatter.locator('[tabindex="0"]').getAttribute('aria-label'))
    .toMatch(/^Workspace A/);
  await scatter.locator('[tabindex="0"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() =>
      page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
    )
    .toMatch(/^Workspace B/);
  await page.keyboard.press('Shift+F10');
  const menu = page.getByRole('menu', { name: 'Workspace B' });
  await expect
    .poll(() => menu.getByRole('menuitem').first().textContent())
    .toBe('Open workspace');
});

test('scatter tick labels fit their gutter in full', async ({ page }) => {
  await page.goto('/charts');
  const ticks = page
    .getByRole('figure', { name: 'Workspaces by cost', exact: true })
    .getByText(/^[\d,]+$/);
  await expect.poll(() => ticks.count()).toBeGreaterThan(1);
  await expect
    .poll(() =>
      ticks.evaluateAll(labels =>
        labels.every(label => label.scrollWidth <= label.clientWidth)
      )
    )
    .toBe(true);
  expect(await ticks.allTextContents()).toContain('1,000,000');
});

test('Escape ends a reading on a chart whose samples have actions', async ({
  page,
}) => {
  await page.goto('/charts');
  const sample = page
    .getByRole('figure', { name: 'Revenue by country', exact: true })
    .locator('.altertable-chart-sample-column')
    .first();
  await sample.focus();
  await expect.poll(() => page.getByRole('tooltip').count()).toBe(1);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.getByRole('tooltip').count()).toBe(0);
});
