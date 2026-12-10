import type { FrameLocator, Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

type Query = {
  queryId: string;
  params?: Record<string, unknown>;
  forceRefresh?: boolean;
};

/** Queries that answer with options instead of a count. */
const optionQueries = new Set(['teams', 'regions']);

/** Answers queries like a host: each result counts up, `failing` queries fail, and
 * `unanswered` queries stay pending. */
async function serveQueries(page: Page) {
  const queries: Query[] = [];
  let answers = 0;
  const failing = new Set<string>();
  const unanswered = new Set<string>();
  await page.route('**/api/query', async route => {
    const query = route.request().postDataJSON() as Query;
    queries.push(query);
    if (unanswered.has(query.queryId)) return;
    if (failing.has(query.queryId)) return route.fulfill({ status: 502 });
    if (optionQueries.has(query.queryId))
      return route.fulfill({
        json: {
          columns: [{ name: 'value' }, { name: 'label' }],
          rows: [['a', `Option ${++answers}`]],
        },
      });
    return route.fulfill({
      json: { columns: [{ name: 'count' }], rows: [[++answers]] },
    });
  });
  return {
    failing,
    unanswered,
    /** Queries since the last call, as `id` or `id forced`. */
    take() {
      return queries
        .splice(0)
        .map(query =>
          [
            query.queryId,
            query.params?.member ?? query.params?.id,
            query.forceRefresh && 'forced',
          ]
            .filter(Boolean)
            .join(' ')
        )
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
    await app
      .getByRole('searchbox', { name: 'Search', exact: true })
      .press('Enter');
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
  await expect.poll(host.count).toBe(1);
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
  await expect.poll(host.count).toBe(1);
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
  // The running refresh answers for its view, so only the failed one repeats.
  await expect.poll(host.count).toBe(1);
  await settle(page);
  expect(host.take()).toEqual(['plain forced']);
});

/** Opens the sections page and takes its first loads: the main view, the near
 * section, and both filters' options. */
async function openSections(page: Page, path = '/refresh-sections') {
  const host = await serveQueries(page);
  await page.goto(path);
  await expect.poll(host.count).toBe(4);
  const refresh = page.getByRole('button', {
    name: 'Refresh data',
    exact: true,
  });
  await refresh.waitFor();
  expect(host.take()).toEqual(['main', 'near', 'regions', 'teams']);
  return { host, refresh };
}

function readCount(page: Page | FrameLocator, name: string) {
  return page.getByRole('status', { name, exact: true }).first().textContent();
}

/** Give work that should not start time to reach the host. */
async function settle(page: Page) {
  await page.waitForTimeout(300);
}

function scrollTo(page: Page, name: string) {
  return page
    .getByRole('region', { name, exact: true })
    .scrollIntoViewIfNeeded();
}

test('a section not loaded before a refresh waits, then forces its first load once', async ({
  page,
}) => {
  const { host, refresh } = await openSections(page);
  await refresh.click();
  await expect.poll(host.count).toBe(2);
  await settle(page);
  expect(host.take()).toEqual(['main forced', 'near forced']);

  // Both far sections show one view.
  host.unanswered.add('far');
  await scrollTo(page, 'Far copy');
  await expect.poll(host.count).toBe(1);
  await settle(page);
  expect(host.take()).toEqual(['far forced']);
  expect(await refresh.isVisible()).toBe(true);
});

test('a loaded section out of view keeps its data until it nears the viewport', async ({
  page,
}) => {
  const { host, refresh } = await openSections(page);
  await scrollTo(page, 'Far section');
  await expect.poll(() => readCount(page, 'Far count')).toMatch(/^\d+$/);
  const shown = await readCount(page, 'Far count');
  expect(new Set(host.take())).toEqual(new Set(['far']));

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.keyboard.press('Alt+KeyR');
  await expect.poll(host.count).toBe(2);
  await settle(page);
  expect(host.take()).toEqual(['main forced', 'near forced']);
  expect(await readCount(page, 'Far count')).toBe(shown);

  // A filter change leaves the waiting section marked.
  await page
    .getByRole('combobox', { name: 'Search', exact: true })
    .fill('west');
  await page
    .getByRole('combobox', { name: 'Search', exact: true })
    .press('Enter');
  await expect.poll(host.count).toBe(3);
  await settle(page);
  expect(host.take()).toEqual(['main', 'near', 'teams forced']);

  await scrollTo(page, 'Far copy');
  await expect.poll(() => readCount(page, 'Far count')).not.toBe(shown);
  await settle(page);
  const farLoads = host.take();
  expect(new Set(farLoads)).toEqual(new Set(['far forced']));

  // Once refreshed, the section's filter changes are ordinary loads again.
  await page.getByRole('combobox', { name: 'Search', exact: true }).fill('');
  await settle(page);
  expect(host.take()).not.toContain('far forced');
  expect(await refresh.isVisible()).toBe(true);
});

test('a refresh replaces a section request that may use the cache, and can be cancelled', async ({
  page,
}) => {
  const host = await serveQueries(page);
  host.unanswered.add('near');
  await page.goto('/refresh-sections');
  await expect.poll(host.count).toBe(4);
  const refresh = page.getByRole('button', {
    name: 'Refresh data',
    exact: true,
  });
  await refresh.waitFor();
  host.take();

  await refresh.click();
  await expect.poll(host.count).toBe(2);
  expect(host.take()).toEqual(['main forced', 'near forced']);
  const cancel = page.getByRole('button', {
    name: 'Cancel refresh',
    exact: true,
  });
  await expect.poll(() => readCount(page, 'Main count')).toMatch(/^\d+$/);
  await settle(page);
  expect(await cancel.isVisible()).toBe(true);

  await cancel.click();
  await refresh.waitFor();
  host.unanswered.clear();
  await refresh.click();
  await expect.poll(() => readCount(page, 'Near count')).toMatch(/^\d+$/);
  expect(host.take()).toEqual(['main forced', 'near forced']);
});

test('a filter change during a refresh keeps the new load forced', async ({
  page,
}) => {
  const { host, refresh } = await openSections(page);
  host.unanswered.add('near');
  await refresh.click();
  await expect.poll(host.count).toBe(2);
  host.take();
  await page
    .getByRole('combobox', { name: 'Search', exact: true })
    .fill('west');
  await page
    .getByRole('combobox', { name: 'Search', exact: true })
    .press('Enter');
  await expect.poll(host.count).toBe(3);
  expect(host.take()).toEqual(['main', 'near forced', 'teams forced']);
});

test('details force their first load after a refresh and report a failed one', async ({
  page,
}) => {
  const { host, refresh } = await openSections(page, '/refresh-sections-host');
  const app = page.frameLocator('iframe');
  const sheet = app.getByRole('dialog', { name: 'Record', exact: true });
  async function openRecord(id: string) {
    await app
      .getByRole('button', { name: `Open record ${id}`, exact: true })
      .click();
    await sheet.waitFor();
    await settle(page);
  }
  async function closeRecord() {
    await page.keyboard.press('Escape');
    await expect.poll(() => sheet.isVisible()).toBe(false);
  }
  await openRecord('a');
  await expect.poll(host.count).toBe(1);
  expect(host.take()).toEqual(['record a']);
  await closeRecord();

  await refresh.click();
  await expect.poll(host.count).toBe(2);
  await settle(page);
  expect(host.take()).toEqual(['main forced', 'near forced']);

  // One was loaded before the refresh, and the other opens from inside it.
  await openRecord('a');
  await expect.poll(host.count).toBe(1);
  expect(host.take()).toEqual(['record a forced']);
  await sheet
    .getByRole('button', { name: 'Open record b', exact: true })
    .click();
  await expect.poll(host.count).toBe(1);
  expect(host.take()).toEqual(['record b forced']);
  await closeRecord();
  await openRecord('a');
  expect(host.take()).toEqual([]);

  // An open detail refreshes with the page.
  host.failing.add('record');
  await refresh.click();
  const retry = sheet.getByRole('button', { name: 'Retry', exact: true });
  await retry.waitFor();
  // The failed detail can report before the page's other refreshes reach the host.
  await expect.poll(host.count).toBe(3);
  expect(host.take()).toEqual([
    'main forced',
    'near forced',
    'record a forced',
  ]);
  expect(await readCount(app, 'Record count')).toMatch(/^\d+$/);

  host.failing.clear();
  await retry.click();
  await expect.poll(host.count).toBe(1);
  await expect.poll(() => retry.count()).toBe(0);
  expect(host.take()).toEqual(['record a forced']);
});

test('filter options and selected labels refresh when their filter opens', async ({
  page,
}) => {
  const { host, refresh } = await openSections(page);
  const region = page.getByRole('button', { name: /^Region / });
  await region.click();
  await page.getByRole('option', { name: /^Option/ }).click();
  await page.keyboard.press('Escape');
  await expect.poll(host.count).toBeGreaterThan(0);
  await settle(page);
  expect(host.take()).toContain('regions a');

  await refresh.click();
  await expect.poll(host.count).toBe(2);
  await settle(page);
  expect(host.take()).toEqual(['main forced', 'near forced']);

  await region.click();
  await expect.poll(host.count).toBe(2);
  await settle(page);
  expect(host.take()).toEqual(['regions a forced', 'regions forced']);
  await page.keyboard.press('Escape');
  await region.click();
  await settle(page);
  expect(host.take()).toEqual([]);
});

test('a failed options refresh stays in its filter and its retry stays forced', async ({
  page,
}) => {
  const { host, refresh } = await openSections(page);
  await refresh.click();
  await settle(page);
  host.take();

  host.failing.add('teams');
  await page.getByRole('button', { name: /^Team / }).click();
  const retry = page
    .getByRole('dialog', { name: 'Team options', exact: true })
    .getByRole('button', { name: 'Try again', exact: true });
  await retry.waitFor();
  expect(host.take()).toEqual(['teams forced']);

  host.failing.clear();
  await retry.click();
  await expect.poll(() => retry.count()).toBe(0);
  expect(host.take()).toEqual(['teams forced']);
});
