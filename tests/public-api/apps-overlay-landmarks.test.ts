import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

for (const width of [320, 1200]) {
  for (const theme of ['light', 'dark']) {
    test(`calendar popup preserves page landmarks at ${width}px in ${theme}`, async ({
      page,
      mobilePage,
    }) => {
      const target = width === 320 ? mobilePage : page;
      await target.setViewportSize({ width, height: 900 });
      await target.emulateMedia({ reducedMotion: 'reduce' });
      await target.goto('/datetime');
      if (theme === 'dark')
        await target
          .getByRole('button', { name: 'Switch to dark theme', exact: true })
          .click();
      const input = target.getByRole('combobox', {
        name: 'Date range',
        exact: true,
      });
      const footers = target.getByRole('contentinfo');
      expect(await footers.count()).toBe(1);
      await input.click();
      await target
        .getByRole('option', { name: 'Select from calendar…' })
        .click();
      const calendar = target.getByRole('dialog', {
        name: 'Date range calendar',
      });
      await expect.poll(() => calendar.isVisible()).toBe(true);
      // Month navigation and range actions belong to this dialog, not the page.
      expect(await calendar.getByRole('banner').count()).toBe(0);
      expect(await calendar.getByRole('contentinfo').count()).toBe(0);
      expect(await footers.count()).toBe(1);
      expect(
        await calendar
          .getByRole('button', { name: 'Previous month' })
          .isVisible()
      ).toBe(true);
      expect(
        await calendar
          .getByRole('button', { name: 'Apply', exact: true })
          .isVisible()
      ).toBe(true);
      await target.keyboard.press('Escape');
      await input.press('Escape');
      expect(
        await input.evaluate(element => document.activeElement === element)
      ).toBe(true);
    });
  }
}

test('date range syntax help adds no page landmark', async ({ page }) => {
  await page.goto('/datetime');
  await page.getByRole('combobox', { name: 'Date range', exact: true }).click();
  await page.getByRole('option', { name: /^Type a range/ }).hover();
  await expect
    .poll(() =>
      page.getByRole('group', { name: 'Date range syntax help' }).isVisible()
    )
    .toBe(true);
  expect(await page.getByRole('complementary').count()).toBe(0);
});

test('annotation review and its sheets add no page landmarks', async ({
  page,
}) => {
  await page.goto(
    '/annotations-host?annotations&annotation-existing&annotation-send'
  );
  await page.getByRole('button', { name: 'Annotate', exact: true }).click();
  await page.getByRole('button', { name: /review annotations$/ }).click();
  await expect
    .poll(() =>
      page.getByRole('dialog', { name: 'Review annotations' }).isVisible()
    )
    .toBe(true);
  expect(await page.getByRole('banner').count()).toBe(0);

  await page.getByRole('button', { name: 'Discard all annotations' }).click();
  const sheet = page.getByRole('dialog', {
    name: 'Discard all pending annotations?',
  });
  await expect
    .poll(() => sheet.getByRole('button', { name: 'Cancel' }).isVisible())
    .toBe(true);
  // This sheet renders outside `<main>`, where a header or footer is a page landmark.
  expect(await page.getByRole('banner').count()).toBe(0);
  expect(await page.getByRole('contentinfo').count()).toBe(0);
});
