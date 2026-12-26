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
