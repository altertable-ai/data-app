import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('funnel flows read each step, its share, and its drop-off', async ({
  page,
}) => {
  await page.goto('/charts');
  const steps = page.getByRole('list', { name: 'Funnel steps' });
  await expect
    .poll(() => steps.getByRole('listitem').allTextContents())
    .toEqual([
      '1/1,000 visitsBiggest drop-off60%600Exits of /',
      '2/pricing400 visits40% continuedDrop-off75%300',
      '3/signup, goal100 visits25% continued · 10% overall',
    ]);
  // The last step is named as the goal.
  await expect
    .poll(() =>
      steps.getByRole('button', { name: /^3 \/signup\s*, goal$/ }).count()
    )
    .toBe(1);
  // The flow repeats the numbers, so assistive technology skips it.
  expect(await page.locator('canvas[aria-hidden]').count()).toBe(1);
  // A step's sole action runs on press.
  await steps.getByRole('button', { name: '2 /pricing' }).click();
  await expect
    .poll(() => page.getByLabel('Opened').textContent())
    .toBe('filter /pricing');
});
