import type { Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

function chart(page: Page, name: string) {
  return page.getByRole('figure', { name, exact: true });
}

async function firstReading(page: Page, name: string) {
  await chart(page, name).getByRole('application').focus();
  await page.keyboard.press('Home');
  return page.getByRole('tooltip').textContent();
}

test("days follow the chart's time zone, across a clock change", async ({
  page,
}) => {
  await page.goto('/time-zones');
  for (const name of ['Orders by day', 'Orders by calendar date']) {
    expect(await firstReading(page, name)).toContain('Sat, Mar 7, 2026');
    for (const day of ['Mar 7', 'Mar 8', 'Mar 9', 'Mar 10'])
      await expect
        .poll(() =>
          chart(page, name)
            .locator('svg')
            .getByText(day, { exact: true })
            .count()
        )
        .toBe(1);
  }
});

test("hours follow the chart's time zone, without the one its clock skips", async ({
  page,
}) => {
  await page.goto('/time-zones');
  expect(await firstReading(page, 'Orders by hour')).toContain(
    'Mar 8, 2026, 00:00'
  );
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Mar 8, 2026, 03:00');
  await expect
    .poll(() => chart(page, 'Orders by hour').locator('svg').textContent())
    .toMatch(/^.*Mar 8.*03:00.*06:00/);
});

test('a beeswarm reads and labels times in its own time zone', async ({
  page,
}) => {
  await page.goto('/time-zones');
  const swarm = chart(page, 'Orders');
  await expect
    .poll(() => swarm.locator('svg').textContent())
    .toContain('Mar 8');
  await expect
    .poll(() =>
      swarm
        .getByLabel(/^Order 0: Placed: Mar 8, 2026$|Order 0.*Mar 8, 2026/)
        .count()
    )
    .toBeGreaterThan(0);
});

test('a calendar date is the same day in a chart and a table linked in one zone', async ({
  page,
}) => {
  await page.goto('/time-zones');
  await firstReading(page, 'Orders by calendar date');
  await expect
    .poll(() => page.locator('tr[data-linked]').textContent())
    .toContain('Mar 7, 2026');
});

test('an unknown time zone is reported, and the chart reads in UTC', async ({
  page,
}) => {
  await page.goto('/time-zones');
  expect(await firstReading(page, 'Orders in an unknown zone')).toContain(
    'Mar 8, 2026, 05:00'
  );
  await expect
    .poll(() => page.getByLabel('Warnings').textContent())
    .toBe(
      'timeZone "Europe/Pari" is not an IANA time zone, such as "Europe/Paris"; using UTC.'
    );
});

test('a day whose midnight the clock skips still reads as that day', async ({
  page,
}) => {
  await page.goto('/time-zones');
  const name = 'Orders by day in Havana';
  expect(await firstReading(page, name)).toContain('Sat, Mar 7, 2026');
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Sun, Mar 8, 2026');
});

test('calendar dates of a JSON spec start in its time zone', async ({
  page,
}) => {
  await page.goto('/time-zones');
  const chart = page.getByRole('figure', { name: 'Signups' });
  const dot = chart.getByLabel(/Ada/).first();
  await expect
    .poll(() => dot.getAttribute('aria-label'))
    .toContain('Mar 7, 2026');
});
