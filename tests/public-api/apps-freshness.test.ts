import type { Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

type Query = {
  queryId: string;
  params: { period_from: string; period_to: string };
  forceRefresh?: boolean;
};

/** Answers like a host that caches by parameters: a repeated request returns the
 * stored result and when it was computed, unless the request forces a refresh. */
async function serveCachedQueries(page: Page, start = '2026-12-02T10:47:00Z') {
  const clock = { now: new Date(start) };
  await page.clock.setFixedTime(clock.now);
  const sent: Query[] = [];
  const cache = new Map<string, { orders: number; cachedAt: string }>();
  let computed = 0;
  await page.route('**/api/query', async route => {
    const query = route.request().postDataJSON() as Query;
    sent.push(query);
    const key = JSON.stringify(query.params);
    const cached = cache.get(key);
    if (cached && !query.forceRefresh)
      return route.fulfill({
        json: {
          columns: [{ name: 'orders' }],
          rows: [[cached.orders]],
          cachedAt: cached.cachedAt,
        },
      });
    const orders = 1_000 + ++computed;
    cache.set(key, { orders, cachedAt: clock.now.toISOString() });
    return route.fulfill({
      json: { columns: [{ name: 'orders' }], rows: [[orders]] },
    });
  });
  return {
    /** Move the page's and the host's clocks. */
    async setTime(time: string) {
      clock.now = new Date(time);
      await page.clock.setFixedTime(clock.now);
    },
    /** The windows sent since the last call, as `from → to`, forced ones marked. */
    take() {
      return sent
        .splice(0)
        .map(
          ({ params, forceRefresh }) =>
            `${params.period_from} → ${params.period_to}${forceRefresh ? ' forced' : ''}`
        );
    },
  };
}

test('page loads within the shortest maxAge share windows, cached results, and their age', async ({
  page,
}) => {
  const host = await serveCachedQueries(page);
  await page.goto('/freshness-app');
  const updated = page.getByRole('group', { name: 'Page actions' });
  await expect.poll(() => updated.textContent()).toContain('As of 10:00');
  // Both periods end on the hour and cover a full day each.
  expect(host.take()).toEqual([
    '2026-12-01T10:00:00.000 → 2026-12-02T10:00:00.000',
    '2026-11-30T10:00:00.000 → 2026-12-01T10:00:00.000',
  ]);
  const orders = page.getByRole('status', { name: 'Orders', exact: true });
  await expect.poll(() => orders.textContent()).toBe('1,001');

  // A later reader in the same hour gets the host's cached results.
  await host.setTime('2026-12-02T10:59:00Z');
  await page.reload();
  await expect.poll(() => updated.textContent()).toContain('As of 10:00');
  await expect.poll(() => orders.textContent()).toBe('1,001');
  expect(host.take()).toEqual([
    '2026-12-01T10:00:00.000 → 2026-12-02T10:00:00.000',
    '2026-11-30T10:00:00.000 → 2026-12-01T10:00:00.000',
  ]);

  // Refresh reads up to now and recomputes.
  await host.setTime('2026-12-02T10:59:30Z');
  await page.getByRole('button', { name: 'Refresh data', exact: true }).click();
  await expect.poll(() => updated.textContent()).toContain('Updated just now');
  await expect.poll(() => orders.textContent()).toBe('1,003');
  expect(host.take()).toEqual([
    '2026-12-01T10:59:30.000 → 2026-12-02T10:59:30.000 forced',
    '2026-11-30T10:59:30.000 → 2026-12-01T10:59:30.000 forced',
  ]);

  // The next hour starts new windows.
  await host.setTime('2026-12-02T11:05:00Z');
  await page.reload();
  await expect.poll(() => updated.textContent()).toContain('As of 11:00');
  expect(host.take()).toEqual([
    '2026-12-01T11:00:00.000 → 2026-12-02T11:00:00.000',
    '2026-11-30T11:00:00.000 → 2026-12-01T11:00:00.000',
  ]);
});

test('an embedded app offers its data time to the host', async ({ page }) => {
  const host = await serveCachedQueries(page);
  await page.goto('/freshness-app-host');
  const updated = page.getByRole('status', {
    name: 'Data updated at',
    exact: true,
  });
  // The rounded window, not the read, sets the time of freshly computed results.
  await expect
    .poll(() => updated.textContent())
    .toBe('As of 2026-12-02T10:00:00.000Z');

  await host.setTime('2026-12-02T10:59:30Z');
  await page.getByRole('button', { name: 'Refresh data', exact: true }).click();
  await expect
    .poll(() => updated.textContent())
    .toBe('2026-12-02T10:59:30.000Z');
});

test('a page that also has a query without maxAge reads up to now', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as { freshnessFixture?: object }).freshnessFixture = {
      liveQuery: true,
    };
  });
  const host = await serveCachedQueries(page);
  await page.goto('/freshness-app');
  await expect
    .poll(() => page.getByRole('group', { name: 'Page actions' }).textContent())
    .toContain('Updated just now');
  expect(host.take()).toEqual([
    '2026-12-01T10:47:00.000 → 2026-12-02T10:47:00.000',
    '2026-11-30T10:47:00.000 → 2026-12-01T10:47:00.000',
  ]);
});

test.for([
  [
    'the first 1:17 of a fall-back night',
    '2026-11-01T05:17:00Z',
    '5m',
    '2026-11-01T05:15:00.000Z',
    '01:15',
  ],
  [
    'the repeated 1:17 of a fall-back night',
    '2026-11-01T06:17:00Z',
    '5m',
    '2026-11-01T06:15:00.000Z',
    '01:15',
  ],
  [
    '3:10 after a spring-forward jump',
    '2026-03-08T07:10:00Z',
    '1h',
    '2026-03-08T07:00:00.000Z',
    '03:00',
  ],
] as const)(
  'rounding keeps the clock offset at %s',
  async ([, time, maxAge, instant, clock], { page }) => {
    await page.addInitScript(
      fixture => {
        (window as { freshnessFixture?: object }).freshnessFixture = fixture;
      },
      { maxAge, timeZone: 'America/New_York' }
    );
    await serveCachedQueries(page, time);
    await page.goto('/freshness-app');
    const asOf = page
      .getByRole('group', { name: 'Page actions' })
      .locator('time');
    await expect.poll(() => asOf.textContent()).toBe(`As of ${clock}`);
    expect(await asOf.getAttribute('datetime')).toBe(instant);
  }
);
