import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('single and multiple searchable values preserve their selection behavior', async ({
  page,
}) => {
  await page.goto('/controls');
  await page
    .getByRole('button', { name: 'Country United Kingdom', exact: true })
    .click();
  const list = page.getByRole('listbox', {
    name: 'Country values',
    exact: true,
  });
  const triggerWidth = await page
    .getByRole('button', { name: 'Country United Kingdom', exact: true })
    .evaluate(element => element.getBoundingClientRect().width);
  const panelWidth = await page
    .getByRole('dialog')
    .evaluate(element => element.getBoundingClientRect().width);
  expect(Math.abs(panelWidth - triggerWidth)).toBeGreaterThan(20);
  const rows = await list.getByRole('option').evaluateAll(elements =>
    elements.map(element => ({
      top: element.getBoundingClientRect().top,
      bottom: element.getBoundingClientRect().bottom,
    }))
  );
  expect(rows[1]!.top - rows[0]!.bottom).toBeGreaterThanOrEqual(1);
  expect(await list.getAttribute('aria-multiselectable')).not.toBe('true');
  expect(await list.getByRole('option', { selected: true }).count()).toBe(1);
  await page.getByRole('searchbox').fill('France');
  await page.getByRole('searchbox').press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.getByRole('dialog').count()).toBe(0);
  await page
    .getByRole('button', { name: 'Country France', exact: true })
    .click();
  await list.getByRole('option', { name: 'All', exact: true }).click();
  expect(
    await page.getByRole('button', { name: 'Country All', exact: true }).count()
  ).toBe(1);
  await page
    .getByRole('button', { name: 'Countries France', exact: true })
    .click();
  const multiple = page.getByRole('listbox', {
    name: 'Countries values',
    exact: true,
  });
  expect(await multiple.getAttribute('aria-multiselectable')).toBe('true');
  await multiple
    .getByRole('option', { name: 'United Kingdom', exact: true })
    .click();
  expect(await multiple.getByRole('option', { selected: true }).count()).toBe(
    2
  );
  await multiple.getByRole('option', { name: 'France', exact: true }).click();
  expect(await multiple.getByRole('option', { selected: true }).count()).toBe(
    1
  );
  await page.getByRole('searchbox').focus();
  await page.keyboard.press('Escape');
  await expect.poll(() => page.getByRole('dialog').count()).toBe(0);
  expect(
    await page
      .getByRole('button', { name: 'Countries United Kingdom', exact: true })
      .count()
  ).toBe(1);
});

test('a selection past its limit shrinks one value at a time', async ({
  page,
}) => {
  await page.goto('/controls?over-limit');
  await page.getByRole('button', { name: /^Countries / }).click();
  await page
    .getByRole('listbox', { name: 'Countries values' })
    .getByRole('option', { name: 'France' })
    .click();
  await page.getByRole('searchbox').press('Escape');
  await page
    .getByRole('button', { name: 'Countries United Kingdom, de, es' })
    .waitFor();
});

test('menus distinguish exclusive choices, toggles, and commands with keyboard focus return', async ({
  page,
}) => {
  await page.goto('/controls');
  const trigger = page.getByRole('button', {
    name: 'Display options',
    exact: true,
  });
  await trigger.focus();
  await trigger.press('ArrowDown');
  const menu = page.getByRole('menu', { name: 'Display options', exact: true });
  expect(
    await menu.getByRole('menuitemradio', { checked: true }).textContent()
  ).toBe('Highest first');
  expect(await menu.getByRole('menuitemcheckbox').count()).toBe(0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => menu.count()).toBe(0);
  await expect
    .poll(() => trigger.evaluate(element => element === document.activeElement))
    .toBe(true);
  await trigger.click();
  expect(
    await menu
      .getByRole('menuitemradio', { name: 'Lowest first' })
      .getAttribute('aria-checked')
  ).toBe('true');
  expect(
    await menu
      .getByRole('menuitem', { name: 'Unavailable' })
      .getAttribute('aria-disabled')
  ).toBe('true');
  await menu.getByRole('menuitem', { name: 'Refresh', exact: true }).click();
  expect(
    await page.getByRole('status', { name: 'Refresh count' }).textContent()
  ).toBe('1');
  await trigger.click();
  await page.keyboard.press('Escape');
  await expect.poll(() => menu.count()).toBe(0);
  await expect
    .poll(() => trigger.evaluate(element => element === document.activeElement))
    .toBe(true);
  await page
    .getByRole('button', { name: 'Visible columns', exact: true })
    .click();
  await page
    .getByRole('menuitemcheckbox', { name: 'Count', exact: true })
    .click();
  expect(
    await page.getByRole('menuitemcheckbox', { checked: true }).count()
  ).toBe(2);
});

test('mobile text controls retain a 16px floor and picker search keeps a stable divider', async ({
  mobilePage: page,
}) => {
  await page.goto('/controls');
  await page
    .getByRole('button', { name: 'Country United Kingdom', exact: true })
    .click();
  const search = page.getByRole('searchbox');
  expect(
    await search.evaluate(element =>
      parseFloat(getComputedStyle(element).fontSize)
    )
  ).toBeGreaterThanOrEqual(16);
  // The divider is the search field's decorative container border, which has no
  // accessible handle of its own.
  function divider() {
    return search.evaluate(
      element => getComputedStyle(element.parentElement!).borderBottomColor
    );
  }
  const focused = await divider();
  await page.keyboard.press('Tab');
  expect(
    await search.evaluate(element => element === document.activeElement)
  ).toBe(false);
  await search.hover();
  expect(await divider()).toBe(focused);
  await search.click();
  expect(await divider()).toBe(focused);
  await page.setViewportSize({ width: 820, height: 900 });
  expect(
    await search.evaluate(element =>
      parseFloat(getComputedStyle(element).fontSize)
    )
  ).toBeGreaterThanOrEqual(16);
});

test('right-to-left tabs fade only the edge they continue past', async ({
  page,
}) => {
  await page.goto('/focus-rings');
  const tabs = page.getByRole('tablist', { name: 'Sections', exact: true });
  await tabs.evaluate(element => {
    element.style.width = '60px';
    element.setAttribute('dir', 'rtl');
  });
  function mask() {
    return tabs.evaluate(element => getComputedStyle(element).maskImage);
  }
  // The first tab sits at the right, so the left edge fades into the rest.
  await expect
    .poll(mask)
    .toMatch(
      /^linear-gradient\(to left, rgb\(0, 0, 0\).*rgba\(0, 0, 0, 0\)\)$/
    );
  await tabs.evaluate(element =>
    element.scrollTo({ left: -element.scrollWidth })
  );
  await expect
    .poll(mask)
    .toMatch(
      /^linear-gradient\(to left, rgba\(0, 0, 0, 0\).*rgb\(0, 0, 0\)\)$/
    );
});

test('long tab lists and pickers show their selection without moving the page', async ({
  mobilePage: page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/controls?long');
  async function isShown(role: 'tab' | 'option', scroller: string) {
    return page
      .getByRole(role, { selected: true })
      .evaluate((item, selector) => {
        const box = item.getBoundingClientRect();
        const view = item.closest(selector)!.getBoundingClientRect();
        return (
          box.left >= view.left &&
          box.right <= view.right &&
          box.top >= view.top &&
          box.bottom <= view.bottom
        );
      }, scroller);
  }
  await expect.poll(() => isShown('tab', '[role="tablist"]')).toBe(true);
  await page.getByRole('button', { name: 'First day' }).click();
  await expect.poll(() => isShown('tab', '[role="tablist"]')).toBe(true);

  // An update keeps the place a reader scrolled to.
  const tabs = page.getByRole('tablist');
  await tabs.evaluate(list => list.scrollTo({ left: 200 }));
  await page.getByRole('button', { name: 'Refresh 0' }).click();
  await page.getByRole('button', { name: 'Refresh 1' }).waitFor();
  expect(await tabs.evaluate(list => list.scrollLeft)).toBe(200);

  await page.getByRole('button', { name: 'Day Day 50' }).click();
  await expect
    .poll(() => isShown('option', '.altertable-choice-picker-options'))
    .toBe(true);
  const option = page.getByRole('option', { selected: true });
  expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('labels above controls share a style that options do not take', async ({
  page,
}) => {
  await page.goto('/controls');
  function colorOf(text: string) {
    return page
      .getByRole('region', { name: 'Filter primitives' })
      .getByText(text, { exact: true })
      .first()
      .evaluate(element => getComputedStyle(element).color);
  }
  const label = await colorOf('States');
  expect(await colorOf('Currency')).toBe(label);
  expect(await colorOf('Threshold')).toBe(label);
  expect(await colorOf('Paid')).not.toBe(label);
});
