import type { Locator, Page } from 'playwright';
import { expect } from 'vitest';

import { test, withoutWebGl } from '@/tests/public-api/browser';

/** Where a place draws on the flat map, as fractions of its width and height. */
const places = {
  brazil: { x: 0.345, y: 0.646 },
  westernEurope: { x: 0.505, y: 0.26 },
};

async function point(map: Locator, place: keyof typeof places) {
  const box = (await map.boundingBox())!;
  return {
    x: box.x + box.width * places[place].x,
    y: box.y + box.height * places[place].y,
  };
}

/** Bubbles grow and gather as the map opens, so pointing waits for its tooltip. */
async function pointAt(page: Page, map: Locator, place: keyof typeof places) {
  const { x, y } = await point(map, place);
  await expect
    .poll(async () => {
      await page.mouse.move(x + 1, y);
      await page.mouse.move(x, y);
      return page.getByRole('tooltip').count();
    })
    .toBe(1);
}

function opened(page: Page) {
  return page.getByRole('status', { name: 'Opened' }).textContent();
}

test('a world map reads its countries by keyboard, largest first', async ({
  page,
}) => {
  await page.goto('/world-map');
  const map = page.getByRole('figure', { name: 'Visitors by country' });
  await expect
    .poll(() =>
      map
        .getByRole('button', { name: /visitors/ })
        .evaluateAll(all => all.map(country => country.ariaLabel))
    )
    .toEqual([
      'United States: 500 visitors · 49.2%',
      'Brazil: 300 visitors · 29.5%',
      'France: 120 visitors · 11.8%',
      'Belgium: 50 visitors · 4.9%',
      'Netherlands: 30 visitors · 3%',
    ]);
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  const tooltip = page.getByRole('tooltip');
  await expect
    .poll(() => tooltip.textContent())
    .toBe('Brazil300 visitors · 29.5%');
  await page.keyboard.press('Escape');
  await expect.poll(() => tooltip.count()).toBe(0);
  await page.keyboard.press('End');
  await expect
    .poll(() => tooltip.textContent())
    .toBe('Netherlands30 visitors · 3%');
  await page.keyboard.press('Enter');
  await expect.poll(() => opened(page)).toBe('nl');
});

test('a world map reports the rows it cannot place', async ({ page }) => {
  await page.goto('/world-map');
  await expect
    .poll(() => page.getByRole('status', { name: 'Warnings' }).textContent())
    .toMatch(/2 without a known ISO 3166-1 alpha-2 country code/);
});

test('pressing a country runs its action, and its menu returns focus to it', async ({
  page,
}) => {
  await page.goto('/world-map');
  const map = page.getByRole('figure', { name: 'Visitors by country' });
  await pointAt(page, map, 'brazil');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toBe('Brazil300 visitors · 29.5%');
  const { x, y } = await point(map, 'brazil');
  await page.mouse.click(x, y);
  await expect.poll(() => opened(page)).toBe('BR');
  await page.mouse.click(x, y, { button: 'right' });
  await page
    .getByRole('menuitem', { name: 'Copy “Brazil”' })
    .waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.ariaLabel))
    .toBe('Brazil: 300 visitors · 29.5%');
});

test('crowded countries share a bubble that opens when pressed', async ({
  page,
}) => {
  await page.goto('/world-map');
  const map = page.getByRole('figure', { name: 'Visitors by country' });
  await pointAt(page, map, 'westernEurope');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toBe(
      '3 countries200 visitors · 19.7%France: 120 visitorsBelgium: 50 visitorsNetherlands: 30 visitorsPress to zoom in'
    );
  const zoomOut = map.getByRole('button', { name: 'Zoom out' });
  expect(await zoomOut.getAttribute('aria-disabled')).toBe('true');
  const { x, y } = await point(map, 'westernEurope');
  await page.mouse.click(x, y);
  await expect.poll(() => zoomOut.getAttribute('aria-disabled')).toBe(null);
  expect(await opened(page)).toBe('');
  await map.getByRole('button', { name: 'Show the whole world' }).click();
  await expect.poll(() => zoomOut.getAttribute('aria-disabled')).toBe('true');
});

test('a globe turns to its selected country, and a press opens its menu', async ({
  page,
}) => {
  await page.goto('/world-map');
  const globe = page.getByRole('figure', { name: 'Orders by country' });
  await globe.scrollIntoViewIfNeeded();
  const box = (await globe.boundingBox())!;
  // The country in view sits where the globe faces the reader.
  await expect
    .poll(async () => {
      await page.mouse.move(box.x + 5, box.y + 5);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      return page.getByRole('tooltip').allTextContents();
    })
    .toEqual(['Bharat40 orders · 80%']);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.getByRole('menuitem', { name: 'Hide Bharat' }).click();
  await expect.poll(() => opened(page)).toBe('not Bharat');
});

test('a tap names a country without leaving the page stuck on the map', async ({
  mobilePage,
}) => {
  await mobilePage.goto('/world-map');
  const map = mobilePage.getByRole('figure', { name: 'Orders by country' });
  await map.scrollIntoViewIfNeeded();
  const canvas = map.locator('canvas').last();
  expect(
    await canvas.evaluate(element => getComputedStyle(element).touchAction)
  ).toBe('pan-y');
  const box = (await map.boundingBox())!;
  await expect
    .poll(async () => {
      await mobilePage.touchscreen.tap(
        box.x + box.width / 2,
        box.y + box.height / 2
      );
      return mobilePage.getByRole('menuitem', { name: 'Open Bharat' }).count();
    })
    .toBe(1);
});

test('without WebGL, a world map lists its countries', async ({ page }) => {
  await withoutWebGl(page);
  await page.goto('/world-map');
  const map = page.getByRole('figure', { name: 'Visitors by country' }).first();
  await expect.poll(() => map.getByRole('listitem').count()).toBe(5);
  await expect
    .poll(() => map.getByRole('listitem').first().textContent())
    .toContain('United States');
  expect(await map.locator('canvas').count()).toBe(0);
});

test('without WebGL, an app can keep its overlay and leave out the list', async ({
  page,
}) => {
  await withoutWebGl(page);
  await page.goto('/world-map');
  const map = page.getByRole('figure', { name: 'Signups by country' });
  await map.getByText('Over the map').waitFor({ state: 'visible' });
  await expect.poll(() => map.locator('canvas').count()).toBe(0);
  expect(await map.getByRole('listitem').count()).toBe(0);
});

test('without WebGL, an app still draws the menu of a country itself', async ({
  page,
}) => {
  await withoutWebGl(page);
  await page.goto('/world-map?list');
  const map = page.getByRole('figure', { name: 'Signups by country' });
  await map.getByText('Bharat').click({ button: 'right' });
  await page.getByRole('button', { name: 'Close the menu of Bharat' }).click();
  expect(await page.getByRole('menu').count()).toBe(0);
});

test('an app draws the menu and the tooltip of a country itself', async ({
  page,
}) => {
  await page.goto('/world-map');
  const map = page.getByRole('figure', { name: 'Signups by country' });
  const country = map.getByRole('button', { name: /^Bharat/ });
  await page.getByRole('button', { name: 'Toggle rows' }).focus();
  await page.keyboard.press('Tab');
  const tooltip = page.getByRole('tooltip');
  await expect
    .poll(() => tooltip.getAttribute('class'))
    .toContain('dressed-tooltip');
  await page.keyboard.press('Shift+F10');
  const close = page.getByRole('button', { name: 'Close the menu of Bharat' });
  await close.waitFor({ state: 'visible' });
  await expect.poll(() => tooltip.count()).toBe(0);
  await close.click();
  await expect
    .poll(() => country.evaluate(node => node === document.activeElement))
    .toBe(true);
});

test('a menu opened by pointer leaves no ring or tooltip behind', async ({
  page,
}) => {
  await page.goto('/world-map');
  const map = page.getByRole('figure', { name: 'Signups by country' });
  const country = map.getByRole('button', { name: /^Bharat/ });
  await country.dispatchEvent('contextmenu', { clientX: 300, clientY: 300 });
  await page
    .getByRole('button', { name: 'Close the menu of Bharat' })
    .press('Enter');
  await expect
    .poll(() => country.evaluate(node => node === document.activeElement))
    .toBe(true);
  expect(await country.evaluate(node => node.matches(':focus-visible'))).toBe(
    false
  );
  expect(await page.getByRole('tooltip').count()).toBe(0);
});

test('a map told to say nothing shows the plain world', async ({ page }) => {
  await page.goto('/world-map');
  const map = page.getByRole('figure', { name: 'Signups by country' });
  await page.getByRole('button', { name: 'Toggle rows' }).click();
  await expect.poll(() => map.getByRole('button').count()).toBe(0);
  expect(await map.getByText('No data').count()).toBe(0);
  expect(await map.locator('canvas').count()).toBe(2);
});

test('without WebGL, a capture shows every country at once', async ({
  page,
}) => {
  await withoutWebGl(page);
  await page.goto('/charts?all');
  await page.locator('body[data-ready]').waitFor({ state: 'attached' });
  const map = page.getByRole('figure', { name: 'World', exact: true });
  await expect.poll(() => map.getByRole('listitem').count()).toBe(3);
  const list = (await map.getByRole('list').boundingBox())!;
  const frame = (await map.boundingBox())!;
  // The map's own height would leave a gap here, and cut a longer list.
  expect(Math.round(frame.y + frame.height)).toBe(
    Math.round(list.y + list.height)
  );
});

test('a chart, a map, and a list point at the same moment and place', async ({
  page,
}) => {
  await page.goto('/world-map');
  const chart = page.getByRole('figure', { name: 'Traffic by hour' });
  const map = page.getByRole('figure', { name: 'Traffic by country' });
  const list = page.getByRole('list', { name: 'Traffic ranking' });
  await chart.scrollIntoViewIfNeeded();
  await expect.poll(() => list.getByRole('listitem').count()).toBe(3);

  // An hour the reader points at wins over the one the app replays.
  await page.getByRole('button', { name: 'Replay' }).click();
  await expect.poll(() => list.textContent()).toBe('JP, 10');
  await chart.getByRole('application').focus();
  await page.keyboard.press('Home');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Dec 20, 2026, 23:00');
  await expect.poll(() => list.textContent()).toBe('BR, 10');
  await page.getByRole('button', { name: 'Replay' }).focus();
  await expect.poll(() => list.textContent()).toBe('JP, 10');
  await page.keyboard.press('Enter');
  await expect.poll(() => list.getByRole('listitem').count()).toBe(3);

  // Resting on a row turns the globe until its country faces the reader.
  await list.getByText('JP').hover();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toBe('Japan10 visitors · 33.3%');
  const globe = (await map.boundingBox())!;
  expect(Math.round(globe.height)).toBe(300);
  await expect
    .poll(
      async () => {
        const tooltip = await page.getByRole('tooltip').boundingBox();
        return tooltip
          ? Math.abs(
              tooltip.x + tooltip.width / 2 - globe.x - globe.width / 2
            ) < 20
          : false;
      },
      { timeout: 5000 }
    )
    .toBe(true);

  // Pointing at the map marks the row.
  await map.scrollIntoViewIfNeeded();
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect
    .poll(() => list.locator('[data-linked]').textContent())
    .toContain('JP');
});

test('a row that leaves the list under the pointer lets go of its country', async ({
  page,
}) => {
  await page.goto('/world-map');
  const list = page.getByRole('list', { name: 'Traffic ranking' });
  await list.getByText('BR').hover();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Brazil');
  // The replayed hour has no visitors from Brazil, and no pointer moves.
  await page.getByRole('button', { name: 'Replay' }).dispatchEvent('click');
  await expect.poll(() => list.textContent()).toBe('JP, 10');
  await page.getByRole('button', { name: 'Replay' }).dispatchEvent('click');
  await expect.poll(() => list.getByRole('listitem').count()).toBe(3);
  await expect.poll(() => page.getByRole('tooltip').count()).toBe(0);
});

test('an hour that leaves the chart under the reader lets go of the link', async ({
  page,
}) => {
  await page.goto('/world-map');
  const chart = page.getByRole('figure', { name: 'Traffic by hour' });
  const list = page.getByRole('list', { name: 'Traffic ranking' });
  await chart.scrollIntoViewIfNeeded();
  await chart.getByRole('application').focus();
  await page.keyboard.press('Home');
  await expect.poll(() => list.textContent()).toBe('BR, 10');
  await page
    .getByRole('button', { name: 'Drop the first hour' })
    .dispatchEvent('click');
  await expect.poll(() => list.textContent()).not.toBe('BR, 10');
});

test('a reader keeps the country the app was already resting on', async ({
  page,
}) => {
  await page.goto('/world-map');
  const map = page.getByRole('figure', { name: 'Traffic by country' });
  const list = page.getByRole('list', { name: 'Traffic ranking' });
  const rest = page.getByRole('button', { name: 'Rest on Japan' });
  await map.scrollIntoViewIfNeeded();
  await rest.dispatchEvent('click');
  const globe = (await map.boundingBox())!;
  const middle = globe.x + globe.width / 2;
  // The globe turns until Japan faces the reader.
  await expect
    .poll(async () => {
      const tooltip = await page.getByRole('tooltip').boundingBox();
      return tooltip
        ? Math.abs(tooltip.x + tooltip.width / 2 - middle) < 5
        : false;
    })
    .toBe(true);
  await page.mouse.move(middle, globe.y + globe.height / 2);
  await rest.dispatchEvent('click');
  await expect
    .poll(() => list.locator('[data-linked]').textContent())
    .toContain('JP');
  await page.mouse.move(1, 1);
  await expect.poll(() => list.locator('[data-linked]').count()).toBe(0);
});

test('a map in a right-to-left page reads right to left', async ({ page }) => {
  await page.goto('/world-map');
  await page.evaluate(() => (document.documentElement.dir = 'rtl'));
  const map = page.getByRole('figure', { name: 'Visitors by country' });
  const zoom = map.getByRole('button', { name: 'Zoom in' });
  const frame = (await map.boundingBox())!;
  const button = (await zoom.boundingBox())!;
  expect(button.x - frame.x).toBeLessThan(frame.width / 2);
  await page
    .getByRole('list', { name: 'Traffic ranking' })
    .getByText('BR')
    .hover();
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => tooltip.textContent()).toContain('Brazil');
  expect(
    await tooltip.evaluate(element => getComputedStyle(element).direction)
  ).toBe('rtl');
});

test("an app's own controls zoom the map until it is as close as it gets", async ({
  page,
}) => {
  await page.goto('/world-map');
  const closer = page.getByRole('button', { name: 'Closer' });
  for (let step = 0; step < 3; step++) await closer.click();
  await expect.poll(() => closer.isDisabled()).toBe(true);
});

test('a capture of the whole page includes a map below the viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 480 });
  await page.addInitScript(() => {
    // Read as the signal comes, before anything could draw later.
    new MutationObserver((_records, observer) => {
      if (!document.body?.dataset.ready) return;
      observer.disconnect();
      const labels = [
        ...document.querySelectorAll<HTMLCanvasElement>(
          'figure[aria-label="World"] canvas'
        ),
      ].at(-1)!;
      const pixels = labels
        .getContext('2d')!
        .getImageData(0, 0, labels.width, labels.height).data;
      document.body.dataset.labelInk = String(
        pixels.filter((value, index) => index % 4 === 3 && value > 0).length
      );
    }).observe(document, { subtree: true, attributes: true });
  });
  await page.goto('/charts?all');
  const body = page.locator('body[data-label-ink]');
  await body.waitFor({ state: 'attached' });
  expect(Number(await body.getAttribute('data-label-ink'))).toBeGreaterThan(0);
  const map = page.getByRole('figure', { name: 'World' });
  expect(await map.getByRole('button', { name: 'Zoom in' }).count()).toBe(0);
});
