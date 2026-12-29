import type { Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

/** Records copies, since only Chromium lets automation read the clipboard. */
async function recordCopies(page: Page) {
  const copies: string[] = [];
  await page.exposeFunction('recordCopy', (text: string) => {
    copies.push(text);
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: (text: string) =>
        (
          window as typeof window & {
            recordCopy: (text: string) => Promise<void>;
          }
        ).recordCopy(text),
    });
  });
  return copies;
}

test('a widget menu explains the widget and copies SQL that runs on its own', async ({
  page,
}) => {
  const copies = await recordCopies(page);
  await page.goto('/inspection-app');
  const widget = page.getByRole('region', { name: 'Summary', exact: true });
  const trigger = widget.getByRole('button', { name: 'Summary options' });
  await trigger.focus();
  expect(await page.getByText('The bound count.').count()).toBe(0);

  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Summary options' });
  await menu.waitFor();
  await page.getByText('The bound count.').waitFor();
  // A standalone app has no host to open the query in.
  const items = menu.getByRole('menuitem');
  expect(await items.allTextContents()).toEqual(['Explore', 'Copy SQL']);
  await expect
    .poll(() => items.first().evaluate(item => item === document.activeElement))
    .toBe(true);

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => copies).toEqual(['SELECT 1 AS count']);
  await widget.getByText('SQL copied').waitFor();
  await expect
    .poll(() => trigger.evaluate(element => element === document.activeElement))
    .toBe(true);
});

test('a widget menu copies SQL where the browser denies the Clipboard API', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: () => Promise.reject(new Error('Write permission denied.')),
    });
    // WebKit copies but reports a failure when nothing is selected.
    const execCommand = document.execCommand.bind(document);
    document.execCommand = command => {
      execCommand(command);
      return false;
    };
  });
  await page.goto('/inspection-app');
  const widget = page.getByRole('region', { name: 'Summary', exact: true });
  await widget.getByRole('button', { name: 'Summary options' }).click();
  await page.getByRole('menuitem', { name: 'Copy SQL' }).click();
  await widget.getByText('SQL copied').waitFor();

  await page.evaluate(() => {
    const input = document.createElement('textarea');
    input.setAttribute('aria-label', 'Paste');
    document.body.append(input);
  });
  const paste = page.getByRole('textbox', { name: 'Paste' });
  await paste.press('ControlOrMeta+V');
  await expect.poll(() => paste.inputValue()).toBe('SELECT 1 AS count');
});

test('a widget menu opens the widget details, as its title does', async ({
  page,
}) => {
  await page.goto('/inspection-app');
  const widget = page.getByRole('region', { name: 'Summary', exact: true });
  await widget.getByRole('button', { name: 'Summary options' }).focus();
  await page.keyboard.press('Enter');
  const explore = page.getByRole('menuitem', { name: 'Explore' });
  await expect
    .poll(() => explore.evaluate(item => item === document.activeElement))
    .toBe(true);
  await page.keyboard.press('Enter');
  const details = page.getByRole('dialog', { name: 'Summary' });
  await details.getByRole('tab', { name: 'Queries' }).waitFor();
  // The widget keeps clear of its border, unlike the tabs below it.
  const content = (await details
    .getByText('1', { exact: true })
    .boundingBox())!;
  const tabs = (await details.getByRole('tablist').boundingBox())!;
  expect(content.x - tabs.x).toBeGreaterThanOrEqual(12);
  await expect.poll(() => page.getByRole('menu').count()).toBe(0);
  await expect
    .poll(() =>
      details.evaluate(element => element.contains(document.activeElement))
    )
    .toBe(true);

  await page.keyboard.press('Escape');
  await expect.poll(() => details.count()).toBe(0);
  await expect
    .poll(() => widget.evaluate(e => e.contains(document.activeElement)))
    .toBe(true);
});

test('a widget menu opens its query in a host that supports it', async ({
  page,
}) => {
  await page.goto('/bundle-host?bundle=inspection-app&open-query');
  const app = page.frameLocator('iframe');
  await app.getByRole('button', { name: 'Summary options' }).click();
  await app.getByRole('menuitem', { name: 'Open in Query' }).click();
  await expect
    .poll(async () =>
      JSON.parse(
        (await page
          .getByRole('status', { name: 'Opened query' })
          .textContent()) || 'null'
      )
    )
    .toEqual({
      queryId: 'counts',
      params: { count: 1, label: "a'\n$label", enabled: false, nullable: null },
    });
});

test('a widget menu reports a query the host could not open, and hides the action without one', async ({
  page,
}) => {
  await page.goto('/bundle-host?bundle=inspection-app&open-query=fails');
  const app = page.frameLocator('iframe');
  const trigger = app.getByRole('button', { name: 'Summary options' });
  await trigger.click();
  await app.getByRole('menuitem', { name: 'Open in Query' }).click();
  await app.getByRole('alert').getByText('Couldn’t open the query').waitFor();

  await page.goto('/bundle-host?bundle=inspection-app');
  await trigger.click();
  await app.getByRole('menuitem', { name: 'Copy SQL' }).waitFor();
  expect(
    await app.getByRole('menuitem', { name: 'Open in Query' }).count()
  ).toBe(0);
});

test('a widget menu button shows on hover, on focus, while open, and always on touch', async ({
  page,
  mobilePage,
}) => {
  function opacity(target: Page) {
    return target
      .getByRole('button', { name: 'Summary options' })
      .evaluate(element => getComputedStyle(element).opacity);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/inspection-app');
  const widget = page.getByRole('region', { name: 'Summary', exact: true });
  const trigger = widget.getByRole('button', { name: 'Summary options' });
  await trigger.waitFor();
  await page.mouse.move(0, 0);
  await expect.poll(() => opacity(page)).toBe('0');

  await widget.hover();
  await expect.poll(() => opacity(page)).toBe('1');
  await page.mouse.move(0, 0);
  await expect.poll(() => opacity(page)).toBe('0');

  await trigger.focus();
  await expect.poll(() => opacity(page)).toBe('1');
  await page.keyboard.press('Enter');
  await page.getByRole('menu', { name: 'Summary options' }).waitFor();
  expect(await opacity(page)).toBe('1');

  await mobilePage.goto('/inspection-app');
  expect(await opacity(mobilePage)).toBe('1');
});
