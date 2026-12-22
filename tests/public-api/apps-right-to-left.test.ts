import type { Locator, Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('plots keep their axes and labels in place in right-to-left pages', async ({
  page,
}) => {
  for (const [path, name] of [
    ['/charts', 'Revenue by plan'],
    ['/charts', 'Workspaces by cost'],
    ['/custom-charts', 'Goals by region'],
  ] as const) {
    await page.goto(path);
    const chart = page.getByRole('figure', { name, exact: true });
    await expect
      .poll(() => layout(chart).then(parts => parts.length), { message: name })
      .toBeGreaterThan(5);
    const placed = await layout(chart);
    await turn(page);
    await expect.poll(() => layout(chart), { message: name }).toEqual(placed);
  }
});

test('lists, flows, and color keys mirror, and values still read in order', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/charts');
  await turn(page);
  const row = page
    .getByRole('list', { name: 'Top pages' })
    .getByRole('listitem')
    .nth(1);
  await expect.poll(() => row.textContent()).toContain('/pricing');
  // The bar grows from the side the label starts on.
  const list = await bounds(row);
  const fill = await bounds(row.locator('.altertable-ranked-fill'));
  expect(Math.abs(fill.right - list.right)).toBeLessThan(2);
  expect(fill.left).toBeGreaterThan(list.left + 20);
  // "−25%" keeps its sign first, and "/pricing" its slash.
  expect(await readsInOrder(row, '25%')).toBe(true);
  expect(await readsInOrder(row, '/pricing')).toBe(true);

  const steps = page.getByRole('list', { name: 'Funnel steps' });
  const first = await bounds(steps.getByRole('listitem').nth(0));
  const second = await bounds(steps.getByRole('listitem').nth(1));
  expect(first.left).toBeGreaterThanOrEqual(second.right - 1);
  expect(await readsInOrder(steps, '1,000 visits')).toBe(true);
  // The widest part of the flow sits under the first step.
  const flow = page.locator('.altertable-funnel-flow canvas');
  await flow.scrollIntoViewIfNeeded();
  function heavier() {
    return flow.evaluate(element => {
      const canvas = element as HTMLCanvasElement;
      const { width, height } = canvas;
      const { data } = canvas
        .getContext('2d')!
        .getImageData(0, 0, width, height);
      const halves = [0, 0];
      for (let i = 3; i < data.length; i += 4)
        if (data[i]) halves[((i >> 2) % width) * 2 < width ? 0 : 1]! += 1;
      const mirrored = new DOMMatrix(getComputedStyle(element).transform).a < 0;
      const [left, right] = mirrored ? halves.toReversed() : halves;
      return right! > left! ? 'right' : right! < left! ? 'left' : 'empty';
    });
  }
  await expect.poll(heavier).toBe('right');

  await page.goto('/custom-charts');
  await turn(page);
  const ramp = page
    .getByRole('figure', { name: 'Orders by shift' })
    .locator('.altertable-color-legend-ramp');
  await expect
    .poll(() =>
      ramp.evaluate(element => getComputedStyle(element).backgroundImage)
    )
    .toMatch(/^linear-gradient\(to left/);
});

test('a chart in a right-to-left section turns its tooltip and menus', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', {
    name: 'Countries with host menus',
    exact: true,
  });
  // Only the section turns: the page, and React Aria's locale, stay in English.
  await chart.evaluate(element => {
    element.parentElement!.dir = 'rtl';
  });
  const bar = chart.getByRole('button').first();
  await bar.focus();
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => directionOf(tooltip)).toBe('rtl');

  await page.keyboard.press('Shift+F10');
  const pin = page.getByRole('menuitem', { name: 'Pin to' });
  await pin.waitFor();
  expect(await directionOf(pin)).toBe('rtl');
  // The submenu opens on the left, with the arrow key that points there.
  await pin.focus();
  await page.keyboard.press('ArrowRight');
  const home = page.getByRole('menuitem', { name: 'Home', exact: true });
  expect(await home.count()).toBe(0);
  await page.keyboard.press('ArrowLeft');
  await home.waitFor();
  await expect
    .poll(async () => (await bounds(home)).right)
    .toBeLessThanOrEqual((await bounds(pin)).left + 8);
});

async function turn(page: Page) {
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
  });
}

const PLOT_PARTS =
  'svg text, svg rect, [class*="scatter-point"], [class*="scatter-"][class$="-tick"]';

/** Where each part of a plot sits across, in pixels from the leftmost. */
function layout(chart: Locator) {
  return chart.evaluate((element, parts) => {
    const marks = [...element.querySelectorAll(parts)].filter(
      mark => mark.getBoundingClientRect().width > 0
    );
    const origin = Math.min(
      ...marks.map(mark => mark.getBoundingClientRect().left)
    );
    return marks.map(mark => {
      const { left, width } = mark.getBoundingClientRect();
      return [mark.textContent, Math.round(left - origin), Math.round(width)];
    });
  }, PLOT_PARTS);
}

function bounds(target: Locator) {
  return target.evaluate(element => {
    const { left, right } = element.getBoundingClientRect();
    return { left, right };
  });
}

function directionOf(target: Locator) {
  return target.evaluate(element => getComputedStyle(element).direction);
}

/** Whether `text` is drawn from left to right, and any sign before it first. */
function readsInOrder(target: Locator, text: string) {
  return target.evaluate((element, text) => {
    const boxes: number[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    const start = nodes
      .map(node => node.data)
      .join('')
      .indexOf(text);
    if (start < 0) throw new Error(`"${text}" is not drawn`);
    let at = 0;
    for (const node of nodes)
      for (let i = 0; i < node.length; i += 1, at += 1) {
        const signed = at === start - 1 && /[+−-]/.test(node.data[i]!);
        if ((at < start && !signed) || at >= start + text.length) continue;
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        boxes.push(range.getBoundingClientRect().left);
      }
    return boxes.every((left, i) => i === 0 || left >= boxes[i - 1]!);
  }, text);
}
