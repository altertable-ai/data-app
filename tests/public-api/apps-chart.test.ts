import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('keyboard inspection reads every series, its comparison, and the change', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', { name: 'Load time', exact: true });
  await chart.getByRole('application').focus();
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => tooltip.textContent()).toContain('Sat, Dec 5, 2026');
  const latest = await tooltip.textContent();
  expect(latest).toContain('Load time0.87s');
  expect(latest).toContain('Previous period 2.90s');
  expect(latest).toContain('−70%');
  expect(latest).toContain('Errors5');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => tooltip.textContent()).toContain('Fri, Dec 4, 2026');
  expect(await tooltip.textContent()).toContain('+24%');
  await page.keyboard.press('Home');
  await expect.poll(() => tooltip.textContent()).toContain('Tue, Dec 1, 2026');
  await page.keyboard.press('Escape');
  await expect.poll(() => tooltip.count()).toBe(0);
  // Callouts label the highest and the latest value on the plot.
  const svgText = await chart.textContent();
  expect(svgText).toContain('3.34s');
  expect(svgText).toContain('0.87s');
});

test('linked charts share the inspected time and the zoomed window', async ({
  page,
}) => {
  await page.goto('/charts');
  const source = page.getByRole('figure', { name: 'Load time', exact: true });
  const peer = page.getByRole('figure', { name: 'Errors', exact: true });
  const plot = source.getByRole('application');
  const box = (await plot.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => page.getByRole('tooltip').count()).toBe(1);
  await expect
    .poll(() => peer.locator('[data-atbl-internal-linked-cursor]').count())
    .toBe(1);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, {
    steps: 4,
  });
  await page.mouse.up();
  for (const chart of [source, peer])
    await expect
      .poll(() => chart.getByRole('button', { name: 'Reset zoom' }).count())
      .toBe(1);
  await peer.getByRole('button', { name: 'Reset zoom' }).click();
  for (const chart of [source, peer])
    await expect
      .poll(() => chart.getByRole('button', { name: 'Reset zoom' }).count())
      .toBe(0);
  await page.mouse.move(0, 0);
  await expect
    .poll(() => peer.locator('[data-atbl-internal-linked-cursor]').count())
    .toBe(0);
});

test('a range selection reports the dragged window instead of zooming', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', {
    name: 'Range selection',
    exact: true,
  });
  const box = (await chart.getByRole('application').boundingBox())!;
  await page.mouse.move(box.x + 2, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 20, box.y + 20, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(() => page.getByLabel('Selected range').textContent())
    .toMatch(/^2026-12-01T.*–2026-12-05T/);
  expect(await chart.getByRole('button', { name: 'Reset zoom' }).count()).toBe(
    0
  );
});

test('the legend hides series, but never the last one shown', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', { name: 'Load time', exact: true });
  const errors = chart.getByRole('button', { name: 'Errors', exact: true });
  const load = chart.getByRole('button', { name: 'Load time', exact: true });
  await errors.click();
  expect(await errors.getAttribute('aria-pressed')).toBe('false');
  await load.click();
  expect(await load.getAttribute('aria-pressed')).toBe('true');
  await chart.getByRole('application').focus();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Load time');
  expect(await page.getByRole('tooltip').textContent()).not.toContain('Errors');
});

test('category charts skip repeated categories and run the inspected row’s action', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', {
    name: 'Revenue by country',
    exact: true,
  });
  await chart.getByRole('application').focus();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Japan');
  await page.keyboard.press('ArrowRight');
  expect(await page.getByRole('tooltip').textContent()).toContain('Japan');
  await page.keyboard.press('ArrowLeft');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('FranceRevenue120');
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.getByLabel('Opened').textContent())
    .toBe('France');
});
