import type { Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

type Query = { queryId: string; forceRefresh?: boolean };

/** Answers queries like a host: each result counts up, `failing` queries fail, and
 * `unanswered` queries stay pending. */
async function serveQueries(page: Page) {
  const queries: Query[] = [];
  const failing = new Set<string>();
  const unanswered = new Set<string>();
  await page.route('**/api/query', async route => {
    const query = route.request().postDataJSON() as Query;
    queries.push(query);
    if (unanswered.has(query.queryId)) return;
    if (failing.has(query.queryId)) return route.fulfill({ status: 502 });
    return route.fulfill({
      json: { columns: [{ name: 'count' }], rows: [[queries.length]] },
    });
  });
  return {
    failing,
    unanswered,
    /** Queries since the last call, as `id` or `id forced`. */
    take() {
      return queries
        .splice(0)
        .map(query => query.queryId + (query.forceRefresh ? ' forced' : ''))
        .sort();
    },
    count: () => queries.length,
  };
}

const surfaces = [
  { name: 'host page action', path: '/refresh-app-host', embedded: true },
  { name: 'app toolbar', path: '/refresh-app', embedded: false },
];

for (const { name, path, embedded } of surfaces) {
  test(`a refresh from the ${name} forces every view, unlike loads and filter changes`, async ({
    page,
  }) => {
    const host = await serveQueries(page);
    await page.goto(path);
    const app = embedded ? page.frameLocator('iframe') : page.locator('body');
    const refresh = page.getByRole('button', {
      name: 'Refresh data',
      exact: true,
    });
    await expect.poll(host.count).toBe(2);
    await expect.poll(() => refresh.isVisible()).toBe(true);
    expect(host.take()).toEqual(['dated', 'plain']);

    await refresh.click();
    await expect.poll(host.count).toBe(2);
    await expect.poll(() => refresh.isVisible()).toBe(true);
    expect(host.take()).toEqual(['dated forced', 'plain forced']);

    await app
      .getByRole('searchbox', { name: 'Search', exact: true })
      .fill('west');
    await expect.poll(host.count).toBe(2);
    await expect.poll(() => refresh.isVisible()).toBe(true);
    expect(host.take()).toEqual(['dated', 'plain']);
  });
}

test('the refresh shortcut forces every view', async ({ page }) => {
  const host = await serveQueries(page);
  await page.goto('/refresh-app');
  await expect.poll(host.count).toBe(2);
  await page
    .getByRole('button', { name: 'Refresh data', exact: true })
    .waitFor();
  host.take();
  await page.keyboard.press('Alt+KeyR');
  await expect.poll(host.count).toBe(2);
  expect(host.take()).toEqual(['dated forced', 'plain forced']);
});

test('a refresh replaces a running request that may use the cache', async ({
  page,
}) => {
  const host = await serveQueries(page);
  host.unanswered.add('plain');
  await page.goto('/refresh-app');
  await expect.poll(host.count).toBe(2);
  expect(host.take()).toEqual(['dated', 'plain']);

  host.unanswered.clear();
  await page
    .getByRole('button', { name: 'Refresh detail', exact: true })
    .click();
  await expect
    .poll(() =>
      page
        .getByRole('status', { name: 'Plain count', exact: true })
        .textContent()
    )
    .toMatch(/^\d+$/);
  expect(host.take()).toEqual(['plain forced']);
});

test('a retry uses the cache after a failed load and repeats a failed refresh', async ({
  page,
}) => {
  const host = await serveQueries(page);
  host.failing.add('dated');
  await page.goto('/refresh-app');
  const section = page.getByRole('region', {
    name: 'Dated section',
    exact: true,
  });
  const retry = section.getByRole('button', { name: 'Retry', exact: true });
  await retry.waitFor();
  expect(host.take()).toEqual(['dated', 'plain']);

  host.failing.clear();
  await retry.click();
  await section.getByRole('status', { name: 'Dated count' }).waitFor();
  expect(host.take()).toEqual(['dated']);

  host.failing.add('dated');
  await page.getByRole('button', { name: 'Refresh data', exact: true }).click();
  await retry.waitFor();
  expect(host.take()).toEqual(['dated forced', 'plain forced']);

  // A second failure keeps the retry forced.
  await retry.click();
  await expect.poll(host.count).toBe(1);
  expect(host.take()).toEqual(['dated forced']);
  await retry.waitFor();
  host.failing.clear();
  await retry.click();
  await expect.poll(() => retry.count()).toBe(0);
  expect(host.take()).toEqual(['dated forced']);
});

test('a page retry keeps refreshes that are still running forced', async ({
  page,
}) => {
  const host = await serveQueries(page);
  await page.goto('/refresh-app');
  const refresh = page.getByRole('button', {
    name: 'Refresh data',
    exact: true,
  });
  await refresh.waitFor();
  await expect.poll(host.count).toBe(2);
  host.take();

  host.failing.add('plain');
  host.unanswered.add('dated');
  await refresh.click();
  const retry = page
    .getByRole('alert')
    .getByRole('button', { name: 'Try again', exact: true });
  await retry.waitFor();
  expect(host.take()).toEqual(['dated forced', 'plain forced']);

  await retry.click();
  await expect.poll(host.count).toBe(2);
  expect(host.take()).toEqual(['dated forced', 'plain forced']);
});
