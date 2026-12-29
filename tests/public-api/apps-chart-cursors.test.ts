import type { Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

function chart(page: Page, name: string) {
  return page.getByRole('figure', { name, exact: true });
}
function cursor(page: Page, name: string) {
  return chart(page, name).locator('[data-atbl-internal-linked-cursor="true"]');
}
async function pointAtMiddle(page: Page, name: string) {
  const plot = chart(page, name).getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const bounds = (await plot.boundingBox())!;
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2
  );
}
const linked = [
  'Linked bar',
  'Linked line',
  'Linked area',
  'Linked composed',
  'Numeric composed',
  'Missing timestamp',
];
const unlinked = [
  'Opted out',
  'Independent group',
  'Independent peer',
  'Outside group',
];

test('cursor groups link item charts and composed charts at the hovered time', async ({
  page,
}) => {
  await page.goto('/chart-cursors');
  for (const source of ['Linked bar', 'Linked composed']) {
    await pointAtMiddle(page, source);
    for (const name of linked.filter(name => name !== source))
      await expect.poll(() => cursor(page, name).count()).toBe(1);
    for (const name of unlinked)
      expect(await cursor(page, name).count()).toBe(0);
    expect(await page.getByRole('tooltip').count()).toBe(1);
    await page.mouse.move(950, 10);
    await expect
      .poll(() =>
        page.locator('[data-atbl-internal-linked-cursor="true"]').count()
      )
      .toBe(0);
  }

  await pointAtMiddle(page, 'Linked bar');
  await expect.poll(() => cursor(page, 'Linked line').count()).toBe(1);
  await page
    .getByRole('button', { name: 'Remove source' })
    .evaluate(element => {
      if (element instanceof HTMLElement) element.click();
    });
  await expect
    .poll(() =>
      page.locator('[data-atbl-internal-linked-cursor="true"]').count()
    )
    .toBe(0);
});

test('keyboard inspection marks the same time in linked charts', async ({
  page,
}) => {
  await page.goto('/chart-cursors');
  await chart(page, 'Linked line').getByRole('application').focus();
  await page.keyboard.press('ArrowLeft');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('11');
  await expect.poll(() => cursor(page, 'Linked bar').count()).toBe(1);
  expect(await cursor(page, 'Outside group').count()).toBe(0);
  await page.keyboard.press('Escape');
  await expect.poll(() => cursor(page, 'Linked bar').count()).toBe(0);
});

test('a daily chart with actions keeps its date axis while days are narrower than their dates', async ({
  page,
}) => {
  await page.goto('/chart-cursors?daily=1');
  const daily = chart(page, 'Daily line');
  await daily.getByText('Jan 1', { exact: true }).waitFor();
  await daily
    .getByRole('button', { name: /^Fri, Jan 2, 2026: 1 requests/ })
    .waitFor();
  // A menu button per day would cut every date to its first letter.
  expect(await daily.locator('[title^="Fri, Jan 2"]').count()).toBe(0);
});
