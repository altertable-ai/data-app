import type { Locator } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

/** The page's period and its comparison, as the destination's operation reads them. */
async function expectPeriod(scope: Locator) {
  for (const bound of ['2026-03-01', '2026-03-04', '2026-02-26'])
    await scope
      .getByRole('gridcell', { name: `${bound}T00:00:00.000Z` })
      .waitFor();
}

test('a detail destination keeps the displayed period, also from its link', async ({
  page,
}) => {
  await page.goto('/detail-dates');
  await page.getByRole('row').nth(1).getByRole('button').click();
  const detail = page.getByRole('dialog', { name: 'Matching sales' });
  await expectPeriod(detail);
  await page.reload();
  await expectPeriod(detail);
});

test('metric records keep the displayed period', async ({ page }) => {
  await page.goto('/detail-dates');
  await page
    .getByRole('button', { name: 'Explore Sales', exact: true })
    .click();
  const panel = page.getByRole('dialog', { name: 'Sales', exact: true });
  await panel.getByRole('tab', { name: 'Records' }).click();
  await expectPeriod(panel);
  expect(await page.getByText('This widget is broken').count()).toBe(0);
});
