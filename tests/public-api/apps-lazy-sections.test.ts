import type { Download, Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

function requestedOperations(page: Page) {
  return page.evaluate(() =>
    (document.body.dataset.requests ?? '').split(' ').filter(Boolean).sort()
  );
}

function sectionResult(page: Page, title: string) {
  return page
    .getByRole('status', { name: `${title} result`, exact: true })
    .filter({ visible: true })
    .textContent();
}

test('a section requests its operation only once it scrolls near the viewport', async ({
  page,
}) => {
  await page.goto('/lazy-sections');
  await expect
    .poll(() => sectionResult(page, 'Trend'))
    .toBe('Trend for all regions');
  await expect
    .poll(() => requestedOperations(page))
    .toEqual(['summary:', 'trend:']);

  await page
    .getByRole('region', { name: 'Breakdown section', exact: true })
    .scrollIntoViewIfNeeded();

  await expect
    .poll(() => sectionResult(page, 'Breakdown'))
    .toBe('Breakdown for all regions');
  expect(await requestedOperations(page)).toEqual([
    'breakdown:',
    'summary:',
    'trend:',
  ]);
});

test('loaded sections follow shared filters while unseen sections stay idle', async ({
  page,
}) => {
  await page.goto('/lazy-sections');
  await expect
    .poll(() => sectionResult(page, 'Trend'))
    .toBe('Trend for all regions');

  await page
    .getByRole('searchbox', { name: 'Region', exact: true })
    .fill('west');
  await page
    .getByRole('searchbox', { name: 'Region', exact: true })
    .press('Enter');

  await expect.poll(() => sectionResult(page, 'Trend')).toBe('Trend for west');
  expect(await requestedOperations(page)).toEqual([
    'summary:',
    'summary:west',
    'trend:',
    'trend:west',
  ]);

  await page
    .getByRole('region', { name: 'Breakdown section', exact: true })
    .scrollIntoViewIfNeeded();

  await expect
    .poll(() => sectionResult(page, 'Breakdown'))
    .toBe('Breakdown for west');
  expect(await requestedOperations(page)).not.toContain('breakdown:');
});

async function downloadedText(download: Download) {
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream())
    chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

test('summary views load with the app and feed its export', async ({
  page,
}) => {
  await page.goto('/lazy-sections?summary');
  await expect
    .poll(() => requestedOperations(page))
    .toEqual(['breakdown:', 'summary:', 'trend:']);

  await page
    .getByRole('searchbox', { name: 'Region', exact: true })
    .fill('west');
  await page
    .getByRole('searchbox', { name: 'Region', exact: true })
    .press('Enter');
  await expect
    .poll(() => sectionResult(page, 'Breakdown'))
    .toBe('Breakdown for west');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toBe('breakdown-west.csv');
  expect(await downloadedText(download)).toBe('\uFEFFCount\r\n4\r\n');
});

test('a failed summary view blocks export until a refresh recovers it', async ({
  page,
}) => {
  await page.goto('/lazy-sections?summary&failing=breakdown');
  const breakdown = page.getByRole('region', {
    name: 'Breakdown section',
    exact: true,
  });
  await breakdown.scrollIntoViewIfNeeded();
  await expect.poll(() => breakdown.getByRole('alert').isVisible()).toBe(true);
  const exportButton = page.getByRole('button', {
    name: 'Export CSV',
    exact: true,
  });
  expect(await exportButton.isDisabled()).toBe(true);

  await page.evaluate(() => (document.body.dataset.failing = ''));
  await page.getByRole('button', { name: 'Refresh data', exact: true }).click();

  await expect
    .poll(() => sectionResult(page, 'Breakdown'))
    .toBe('Breakdown for all regions');
  await expect.poll(() => exportButton.isEnabled()).toBe(true);
});

test('a summary view must come from the client whose filter controls <DataApp> renders', async ({
  page,
}) => {
  await page.goto('/lazy-sections?summary&other-client');
  await expect
    .poll(() => page.getByRole('alert').textContent())
    .toContain(
      'Views inside <DataApp> must come from the same createDataHooks() client, which owns their filter controls.'
    );
});

test('a section view must come from the client whose filter controls <DataApp> renders', async ({
  page,
}) => {
  await page.goto('/lazy-sections?other-client');
  await expect
    .poll(() => page.getByRole('alert').textContent())
    .toContain(
      'Views inside <DataApp> must come from the same createDataHooks() client, which owns their filter controls.'
    );
});

test('a widget that failed stays put through a refresh and tries again with new data', async ({
  page,
}) => {
  await page.goto('/lazy-sections?region=west');
  const widget = page.getByRole('region', {
    name: 'Region letters',
    exact: true,
  });
  const failure = widget.getByRole('alert');
  await expect.poll(() => failure.count()).toBe(1);
  const shown = await failure.elementHandle();
  // The same data would fail again, so the message keeps its place and focus.
  await page.getByRole('button', { name: 'Refresh data' }).click();
  await expect
    .poll(async () =>
      (await requestedOperations(page)).filter(name => name === 'summary:west')
    )
    .toHaveLength(2);
  await expect
    .poll(() => page.getByRole('button', { name: 'Refresh data' }).count())
    .toBe(1);
  expect(await shown!.evaluate(element => element.isConnected)).toBe(true);

  const region = page.getByRole('searchbox', { name: 'Region', exact: true });
  await region.fill('north');
  await region.press('Enter');
  await expect.poll(() => widget.getByText('5 letters').count()).toBe(1);
  expect(await failure.count()).toBe(0);
});
