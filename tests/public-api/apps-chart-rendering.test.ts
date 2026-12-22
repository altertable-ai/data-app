import type { Locator } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';
import { openChartExamples } from '@/tests/public-api/chart-examples';
import {
  barLengths,
  paints,
  readChartImage,
} from '@/tests/public-api/chart-image';

test('ten named series and Other resolve to distinct colors in both themes', async ({
  page,
}) => {
  await openChartExamples(page, ['Standalone line']);
  for (const theme of ['light', 'dark']) {
    const colors = await page.evaluate(theme => {
      const root = document.documentElement;
      root.dataset.atblTheme = theme;
      const style = getComputedStyle(root);
      return Array.from({ length: 10 }, (_, i) => String(i + 1))
        .concat('other')
        .map(slot => style.getPropertyValue(`--atbl-chart-${slot}`).trim());
    }, theme);
    expect(colors.every(Boolean)).toBe(true);
    expect(new Set(colors).size).toBe(11);
    expect(colors.at(-1)).toBe(theme === 'light' ? '#b6bbc3' : '#737b85');
  }
});

test('standalone series use the configured chart palette independently of brand accent', async ({
  page,
}) => {
  await openChartExamples(page, ['Standalone line', 'Standalone area'], {
    palette: true,
  });
  for (const name of ['Standalone line', 'Standalone area']) {
    const chart = page.getByRole('region', {
      name: `${name} basic example`,
      exact: true,
    });
    const image = await readChartImage(chart);
    expect(
      image.pixels.filter(color => color === 0x8040c0).length
    ).toBeGreaterThan(50);
    expect(image.pixels.filter(color => color === 0xcc5500).length).toBe(0);
  }
});

test('product analytics charts preserve frontend funnel stacks, numeric retention offsets, and branch exploration', async ({
  page,
  mobilePage,
}) => {
  for (const current of [page, mobilePage]) {
    await current.emulateMedia({ reducedMotion: 'reduce' });
    await current.setViewportSize({ width: 320, height: 900 });
    await openChartExamples(current, [
      'FunnelChart',
      'RetentionChart',
      'JourneyChart',
    ]);
    const tooltip = current.getByRole('tooltip');
    const funnel = current.getByRole('figure', {
      name: 'Activation funnel',
      exact: true,
    });
    await funnel.getByRole('application').focus();
    await current.keyboard.press('Home');
    await current.keyboard.press('ArrowRight');
    await expect.poll(() => tooltip.textContent()).toContain('Signed up');
    expect(await tooltip.textContent()).toContain('600 of 1,000 users');
    const retention = current.getByRole('figure', {
      name: 'Weekly retention',
      exact: true,
    });
    await retention.getByRole('application').focus();
    await current.keyboard.press('Home');
    await current.keyboard.press('ArrowRight');
    await expect
      .poll(() => tooltip.textContent())
      .toContain('Sep 860%48 / 80 users · Incomplete');
    await current.keyboard.press('ArrowRight');
    await expect
      .poll(() => tooltip.textContent())
      .toContain('Sep 10%0 / 100 users');
    expect(await tooltip.textContent()).toContain('Sep 8—Not observed');
    await current.keyboard.press('ArrowRight');
    await expect.poll(() => tooltip.textContent()).toContain('Week 7');
    const journey = current.getByRole('figure', {
      name: 'Onboarding journey',
      exact: true,
    });
    async function activateBranch(name: string) {
      const button = journey.getByRole('button', { name, exact: true });
      if (current === mobilePage) await button.tap();
      else await button.click();
    }
    await expect
      .poll(() =>
        journey
          .locator('.altertable-journey-label', {
            hasText: /^Step 1: Signed up\s*1,060 users /,
          })
          .count()
      )
      .toBe(1);
    expect(
      await journey.getByRole('region', { name: /Report created/ }).count()
    ).toBe(0);
    // A phone-width journey lists its steps instead of scrolling sideways.
    await expect
      .poll(() =>
        journey
          .locator('.altertable-journey-scroll')
          .evaluate(element => element.scrollWidth <= element.clientWidth)
      )
      .toBe(true);
    await activateBranch('More after Workspace created, step 2');
    await expect
      .poll(() =>
        journey
          .getByRole('button', {
            name: 'Less after Workspace created, step 2',
            exact: true,
          })
          .getAttribute('aria-expanded')
      )
      .toBe('true');
    await expect
      .poll(() =>
        journey
          .locator('.altertable-journey-label', {
            hasText: /^Step 3: Report created\s*460 users /,
          })
          .count()
      )
      .toBe(1);
    await expect
      .poll(() =>
        journey
          .locator('.altertable-journey-label', {
            hasText: /^Step 3: Drop-off\s*180 users /,
          })
          .count()
      )
      .toBe(1);
    await activateBranch('More after Report created, step 3');
    await activateBranch('More after Subscribed, step 4');
    await expect
      .poll(() =>
        journey
          .locator('.altertable-journey-label', {
            hasText: /^Step 5: Converted\s*460 users /,
          })
          .count()
      )
      .toBe(1);
    await activateBranch('Less after Workspace created, step 2');
    await expect
      .poll(() =>
        journey.getByRole('region', { name: /Report created/ }).count()
      )
      .toBe(0);
    await activateBranch('Show more events at step 2');
    await expect
      .poll(() =>
        journey
          .locator('.altertable-journey-label', {
            hasText: /^Step 2: Settings\s*20 users /,
          })
          .count()
      )
      .toBe(1);
    expect(
      await journey
        .getByRole('button', {
          name: 'More after Settings, step 2',
          exact: true,
        })
        .count()
    ).toBe(0);
    await activateBranch('More after Search, step 2');
    await expect
      .poll(() =>
        journey
          .locator('.altertable-journey-label', {
            hasText: /^Step 3: Signed up\s*30 users /,
          })
          .count()
      )
      .toBe(1);
    await current
      .getByRole('button', { name: 'Switch to dark theme', exact: true })
      .click();
    await expect
      .poll(() =>
        current.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth
        )
      )
      .toBe(true);
    await current.evaluate(() => {
      document.documentElement.style.fontSize = '24px';
    });
    await expect
      .poll(() =>
        current.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth
        )
      )
      .toBe(true);
  }
});

test('chart frames suppress pointer focus outlines and restore keyboard focus', async ({
  page,
}) => {
  await openChartExamples(page, ['FunnelChart', 'RetentionChart']);
  for (const name of ['Activation funnel', 'Weekly retention']) {
    const plot = page
      .getByRole('figure', { name, exact: true })
      .getByRole('application');
    await plot.focus();
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(() =>
        plot.evaluate(element => getComputedStyle(element).outlineStyle)
      )
      .toBe('solid');
    const box = (await plot.boundingBox())!;
    await page.mouse.click(box.x + 10, box.y + 10);
    await plot.focus();
    await expect
      .poll(() =>
        plot.evaluate(element => getComputedStyle(element).outlineStyle)
      )
      .toBe('none');
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(() =>
        plot.evaluate(element => getComputedStyle(element).outlineStyle)
      )
      .toBe('solid');
  }
});

test('stacked bars have square joins while unstacked bars stay rounded', async ({
  page,
}) => {
  await openChartExamples(page, ['Default stack', 'Unstacked bars'], {
    palette: true,
  });
  for (const name of ['Default stack', 'Unstacked bars']) {
    const image = await readChartImage(
      page
        .getByRole('figure', { name, exact: true })
        .locator('svg.altertable-chart-svg')
    );
    // Compare the painted top edge with the full width of the first purple bar.
    const columns = new Set<number>();
    image.pixels.forEach((color, index) => {
      if (paints(color, 0x8040c0)) columns.add(index % image.width);
    });
    const ordered = [...columns].sort((a, b) => a - b);
    expect(ordered.length).toBeGreaterThan(0);
    const left = ordered[0]!;
    const right =
      ordered.find((x, index) => index > 0 && x > ordered[index - 1]! + 1) ??
      image.width;
    const rowWidths: number[] = [];
    for (let y = 0; y < image.height; y++) {
      let width = 0;
      for (let x = left; x < right; x++) {
        if (paints(image.pixels[y * image.width + x]!, 0x8040c0)) width++;
      }
      if (width) rowWidths.push(width);
    }
    const cornerInset = Math.max(...rowWidths) - rowWidths[0]!;
    if (name === 'Default stack') expect(cornerInset).toBeLessThanOrEqual(1);
    else expect(cornerInset).toBeGreaterThanOrEqual(2);
  }
});

test('funnel and composed bars render the configured palette independently of the brand accent', async ({
  page,
}) => {
  await openChartExamples(page, ['Hover defaults', 'FunnelChart'], {
    palette: true,
  });
  for (const name of ['Activation funnel', 'Hover bars']) {
    const image = await readChartImage(
      page
        .getByRole('figure', { name, exact: true })
        .locator('svg.altertable-chart-svg')
    );
    expect(
      image.pixels.filter(color => paints(color, 0x8040c0)).length
    ).toBeGreaterThan(50);
    expect(image.pixels.filter(color => color === 0xcc5500).length).toBe(0);
  }
});

test('a funnel with many populations summarizes their conversion range above the plot', async ({
  page,
  mobilePage,
}) => {
  for (const current of [page, mobilePage]) {
    await openChartExamples(current, ['Funnel — many populations']);
    const region = current.getByRole('region', {
      name: 'Funnel — many populations basic example',
      exact: true,
    });
    const path = region.locator('.altertable-funnel-path');
    expect(await path.textContent()).toBe(
      'Started onboarding → Completed onboarding20.2%–25% converted across 9 populations'
    );
    const plot = region.getByRole('figure', {
      name: 'Many populations funnel',
      exact: true,
    });
    const pathBox = (await path.boundingBox())!;
    const plotBox = (await plot.boundingBox())!;
    expect(plotBox.y).toBeGreaterThanOrEqual(pathBox.y + pathBox.height);
    expect(
      await current.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth
      )
    ).toBe(true);
  }
});

test('filled areas suppress internal pointer outlines while preserving keyboard focus', async ({
  page,
}) => {
  await openChartExamples(page, ['Inspection areas']);
  const example = page.getByRole('region', {
    name: 'Inspection areas basic example',
    exact: true,
  });
  const plot = example.getByRole('application');
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  // Pointer focus may land on an inner control; none of it shows an outline.
  await expect
    .poll(() =>
      example.evaluate(element => element.contains(document.activeElement))
    )
    .toBe(true);
  expect(
    await example.evaluate(
      () => getComputedStyle(document.activeElement!).outlineStyle
    )
  ).toBe('none');
  await plot.focus();
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() =>
      plot.evaluate(element => getComputedStyle(element).outlineStyle)
    )
    .toBe('solid');
});

test('a phone-width funnel stacks its steps instead of scrolling sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/charts');
  const funnel = page.getByRole('list', { name: 'Funnel steps', exact: true });
  await funnel.scrollIntoViewIfNeeded();
  const steps = await funnel
    .getByRole('listitem')
    .filter({ has: page.locator('.altertable-funnel-step-header') })
    .evaluateAll(items => items.map(item => item.getBoundingClientRect()));
  expect(steps.length).toBeGreaterThan(1);
  for (const [index, step] of steps.entries()) {
    expect(step.right).toBeLessThanOrEqual(320);
    const next = steps[index + 1];
    if (next) expect(next.top).toBeGreaterThanOrEqual(step.bottom - 1);
  }
});

test('a still funnel redraws its flow when the host switches theme', async ({
  page,
}) => {
  await page.goto('/charts');
  const canvas = page.locator('.altertable-funnel-flow-canvas').first();
  await canvas.scrollIntoViewIfNeeded();
  function image() {
    return canvas.evaluate(element =>
      (element as HTMLCanvasElement).toDataURL()
    );
  }
  await page.evaluate(() =>
    document.documentElement.setAttribute('data-atbl-theme', 'light')
  );
  await expect.poll(image).not.toBe('data:,');
  const light = await image();
  await page.evaluate(() =>
    document.documentElement.setAttribute('data-atbl-theme', 'dark')
  );
  await expect.poll(image).not.toBe(light);
});

test('a journey wider than its card fades only the edges it continues past', async ({
  page,
}) => {
  // Opening a step scrolls to it. Without animation it has arrived before the
  // test scrolls elsewhere; interrupted midway, it can rest a few pixels off.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 760, height: 900 });
  // Revealing a step scrolls to it; without motion that scroll lands at once.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openChartExamples(page, ['JourneyChart']);
  const journey = page.getByRole('figure', {
    name: 'Onboarding journey',
    exact: true,
  });
  for (const name of [
    'More after Workspace created, step 2',
    'More after Report created, step 3',
    'More after Subscribed, step 4',
  ])
    await journey.getByRole('button', { name, exact: true }).click();
  const scroll = journey.locator('.altertable-journey-scroll');
  async function fadedEdges() {
    return scroll.evaluate(element => ({
      overflows: element.scrollWidth > element.clientWidth,
      mask: getComputedStyle(element).maskImage,
    }));
  }
  // Wait for the last reveal to scroll past the start, so it cannot land
  // after the scroll back.
  await expect
    .poll(() => scroll.evaluate(element => element.scrollLeft))
    .toBeGreaterThan(0);
  await scroll.evaluate(element => element.scrollTo({ left: 0 }));
  await expect.poll(fadedEdges).toMatchObject({ overflows: true });
  // At the start only the end fades into the steps still to come.
  await expect
    .poll(async () => (await fadedEdges()).mask)
    .toMatch(/^linear-gradient\(to right, rgb\(0, 0, 0\)/);
  await scroll.evaluate(element =>
    element.scrollTo({ left: element.scrollWidth })
  );
  // At the end only the start fades.
  await expect
    .poll(async () => (await fadedEdges()).mask)
    .toMatch(/^linear-gradient\(to right, rgba\(0, 0, 0, 0\)/);
});

test('a right-to-left journey runs from the right, with its bands, scrolling, and fades', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 760, height: 900 });
  await openChartExamples(page, ['JourneyChart']);
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
  });
  const journey = page.getByRole('figure', {
    name: 'Onboarding journey',
    exact: true,
  });
  const scroll = journey.locator('.altertable-journey-scroll');
  async function box(name: RegExp) {
    const bounds = await journey.getByRole('button', { name }).boundingBox();
    return bounds ?? { x: NaN, width: NaN };
  }
  const first = await box(/^Step 1: Signed up/);
  const second = await box(/^Step 2: Workspace created/);
  expect(first.x).toBeGreaterThan(second.x + second.width);
  // Bands run between the two steps' bars, not past the first one.
  const bands = await journey
    .locator('.altertable-journey-flow')
    .evaluateAll(paths =>
      paths.map(path => {
        const { left, right } = path.getBoundingClientRect();
        return { left, right };
      })
    );
  expect(bands.length).toBeGreaterThan(0);
  const firstEdge = first.x + first.width;
  const secondEdge = second.x + second.width;
  for (const band of bands) {
    expect(band.right).toBeLessThan(firstEdge);
    expect(band.right).toBeGreaterThan(first.x);
    expect(Math.abs(band.left - secondEdge)).toBeLessThan(10);
  }

  for (const name of [
    'More after Workspace created, step 2',
    'More after Report created, step 3',
    'More after Subscribed, step 4',
  ])
    await journey.getByRole('button', { name, exact: true }).click();
  // Opening a step past the left edge scrolls to it.
  await expect
    .poll(() => scroll.evaluate(element => element.scrollLeft))
    .toBeLessThan(0);
  const card = (await scroll.boundingBox())!;
  const last = await box(/^Step 5: Converted/);
  expect(last.x).toBeGreaterThanOrEqual(card.x);
  expect(last.x + last.width).toBeLessThanOrEqual(card.x + card.width);
  function mask() {
    return scroll.evaluate(element => getComputedStyle(element).maskImage);
  }
  // At the end only the right side, where the journey starts, fades.
  await scroll.evaluate(element =>
    element.scrollTo({ left: -element.scrollWidth })
  );
  await expect
    .poll(mask)
    .toMatch(/^linear-gradient\(to left, rgba\(0, 0, 0, 0\)/);
  // Back at the start only the left side fades.
  await scroll.evaluate(element => element.scrollTo({ left: 0 }));
  await expect.poll(mask).toMatch(/^linear-gradient\(to left, rgb\(0, 0, 0\)/);
});

test('a chart with no room yet draws nothing inside out', async ({ page }) => {
  await openChartExamples(page, ['Standalone line']);
  const chart = page.getByRole('region', {
    name: 'Standalone line basic example',
    exact: true,
  });
  // Hidden panels and charts measured before layout report no width.
  await chart.evaluate(element => {
    element.style.width = '0px';
    element.style.overflow = 'hidden';
  });
  await expect
    .poll(() => chart.locator('svg.altertable-chart-svg').getAttribute('width'))
    .toBe('0');
  const negative = await chart.evaluate(element =>
    Array.from(element.querySelectorAll('svg *')).flatMap(shape =>
      ['width', 'height']
        .map(name => shape.getAttribute(name) ?? '')
        .filter(value => value.startsWith('-'))
    )
  );
  expect(negative).toEqual([]);
});

test('the first capture signal includes the current plot and offscreen still flow', async ({
  page,
}) => {
  const font = Promise.withResolvers<void>();
  await page.route('**/capture.woff2', async route => {
    await font.promise;
    await route.abort();
  });
  await page.addInitScript(() => {
    const face = new FontFace('Capture', 'url(/capture.woff2)');
    document.fonts.add(face);
    void face.load().catch(() => undefined);
    window.addEventListener('capture', () => {
      const canvas = document.querySelector('canvas');
      const plot = Array.from(
        document.querySelectorAll<SVGPathElement>('svg path[d]')
      ).find(
        path => path instanceof SVGPathElement && path.getBBox().width > 100
      )?.ownerSVGElement;
      const pixels = canvas
        ?.getContext('2d')
        ?.getImageData(0, 0, canvas.width, canvas.height).data;
      const snapshot = document.createElement('output');
      snapshot.textContent = JSON.stringify({
        width: plot?.getAttribute('width'),
        canvas: canvas?.width,
        ink: pixels?.filter((value, i) => i % 4 === 3 && value > 0).length,
        fonts: document.fonts.status,
      });
      document.body.append(snapshot);
    });
  });
  await page.goto('/charts?capture', { waitUntil: 'domcontentloaded' });
  await page.locator('canvas').waitFor();
  expect(await page.evaluate(() => document.fonts.status)).toBe('loading');
  font.resolve();
  const results = page.locator('output');
  const first = JSON.parse(await results.first().innerText());
  expect(first).toMatchObject({ width: '720', canvas: 720, fonts: 'loaded' });
  expect(first.ink).toBeGreaterThan(0);
  await page.evaluate(() =>
    document.querySelectorAll('output').forEach(node => node.remove())
  );
  await page.getByRole('button', { name: 'Update visits' }).click();
  const next = JSON.parse(await results.first().innerText());
  expect(next).toMatchObject({ width: '900', canvas: 900, fonts: 'loaded' });
  expect(next.ink / next.canvas).toBeGreaterThan(first.ink / first.canvas);
});

test('nested capture waits for a hidden plot to appear and resize', async ({
  page,
}) => {
  await page.addInitScript(() => {
    for (const name of ['inner', 'outer']) {
      window.addEventListener(name, () => {
        const plot = document.querySelector('svg[width]');
        const output = document.createElement('output');
        output.textContent = name + ' ' + plot?.getAttribute('width');
        document.body.append(output);
      });
    }
  });
  await page.goto('/charts?nested');
  await page.locator('main').evaluate(node => node.removeAttribute('hidden'));
  const signals = page.locator('output');
  await signals.nth(1).waitFor();
  expect(
    await page
      .getByRole('list', { name: 'Pages' })
      .getByRole('listitem')
      .count()
  ).toBe(3);
  expect(
    await page.getByRole('figure', { name: 'Visits' }).innerText()
  ).toContain('Total');
  expect(await signals.allTextContents()).toEqual(['inner 720', 'outer 720']);
  await page.getByRole('button', { name: 'Widen container' }).click();
  await signals.nth(3).waitFor();
  expect((await signals.allTextContents()).slice(2)).toEqual([
    'inner 900',
    'outer 900',
  ]);
});

test('static visualizations expose the full layout even without a readiness listener', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 1 });
  await page.goto('/charts?static');
  await page.locator('canvas').waitFor({ state: 'attached' });
  await page.locator('main').evaluate(node => node.removeAttribute('hidden'));
  for (const name of ['Channels', 'Ranking']) {
    const list = page.getByRole('list', { name });
    await expect.poll(() => list.getByRole('listitem').count()).toBe(12);
    expect(
      await list.evaluate(node => node.scrollHeight <= node.clientHeight)
    ).toBe(true);
  }
  const container = page.getByRole('main');
  const journey = page.getByRole('figure', { name: 'Paths' });
  expect(await journey.innerText()).toContain('Renewal');
  expect(
    await journey.getByRole('button', { name: /More after|Show more/ }).count()
  ).toBe(0);
  expect(await journey.evaluate(node => node.clientHeight)).toBeGreaterThan(
    900
  );
  const width = await container.evaluate(node => node.scrollWidth);
  expect(width).toBeGreaterThan(960);
  await expectStaticLayout(container);
  expect(
    await journey.evaluate(node =>
      [...node.querySelectorAll('*')].some(
        element => getComputedStyle(element).maskImage !== 'none'
      )
    )
  ).toBe(false);
  const canvas = page.locator('canvas');
  await expect
    .poll(() =>
      canvas.evaluate(node => {
        if (!(node instanceof HTMLCanvasElement)) return 0;
        const context = node.getContext('2d');
        return context?.getImageData(node.width / 2, node.height * 0.42, 1, 1)
          .data[3];
      })
    )
    .toBeGreaterThan(0);
  expect(await canvas.evaluate(node => node.clientWidth)).toBeGreaterThan(960);
});

test('changing visualization mode preserves child state', async ({ page }) => {
  await page.goto('/charts?provider');
  const caption = page.getByRole('textbox', { name: 'Caption' });
  await caption.fill('Monthly visits');
  await page.getByRole('button', { name: 'Use static mode' }).click();
  expect(await caption.inputValue()).toBe('Monthly visits');
  expect(await page.getByRole('listitem').count()).toBe(3);
});

test('recording readiness in the parent only counts distinct renders', async ({
  page,
}) => {
  await page.goto('/charts?provider');
  const signals = page.getByLabel('Signals');
  await expect.poll(() => signals.innerText()).toBe('1');
  await page.getByRole('button', { name: 'Remove first page' }).click();
  await expect.poll(() => signals.innerText()).toBe('2');
  await page.getByRole('button', { name: 'Use static mode' }).click();
  await expect.poll(() => signals.innerText()).toBe('3');
  await page.getByRole('button', { name: 'Widen container' }).click();
  await expect.poll(() => signals.innerText()).toBe('4');
});

test('static charts fit the final width whether mounted or resized', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 480 });
  await page.goto('/charts?all');
  await page.locator('body[data-ready="320"]').waitFor({ state: 'attached' });
  const main = page.getByRole('main');
  await expectStaticLayout(main);
  await page.getByRole('button', { name: 'Widen' }).click();
  await page.locator('body[data-ready="896"]').waitFor({ state: 'attached' });
  await expectStaticLayout(main);
  const empty = await main
    .getByRole('region')
    .evaluateAll(sections =>
      sections
        .filter(section => !section.clientHeight)
        .map(section => section.getAttribute('aria-label'))
    );
  expect(empty).toEqual([]);
  const resized = await main.screenshot();
  await page.goto('/charts?wide');
  await page.locator('body[data-ready="896"]').waitFor({ state: 'attached' });
  expect(resized.equals(await main.screenshot())).toBe(true);
});

async function expectStaticLayout(container: Locator) {
  const issues = await container.evaluate(node =>
    [...node.querySelectorAll('*')]
      .filter(element => {
        const style = getComputedStyle(element);
        return (
          style.transitionDuration !== '0s' ||
          style.animationName !== 'none' ||
          (/auto|scroll/.test(style.overflowX) &&
            element.scrollWidth > element.clientWidth) ||
          (/auto|scroll/.test(style.overflowY) &&
            element.scrollHeight > element.clientHeight)
        );
      })
      .map(element => element.outerHTML.slice(0, 120))
  );
  expect(issues).toEqual([]);
}

test('static JSON visualizations draw together below the viewport before capture', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 1 });
  await page.addInitScript(() => {
    window.addEventListener(
      'capture',
      () => {
        const canvas = document.querySelector('canvas');
        const pixels = canvas
          ?.getContext('2d')
          ?.getImageData(0, 0, canvas.width, canvas.height).data;
        const result = document.createElement('output');
        result.textContent = JSON.stringify({
          dots: Array.from(
            document.querySelectorAll<SVGCircleElement>(
              'figure[aria-label="beeswarm"] circle[aria-label]'
            )
          )
            .filter(dot => dot.getBBox().width > 0)
            .map(dot => dot.cx.baseVal.value),
          curves: Array.from(
            document.querySelectorAll<SVGPathElement>(
              'figure[aria-label="retention"] svg path[d]'
            )
          ).filter(
            path => path.getBBox().width > 100 && path.getBBox().height > 10
          ).length,
          canvas: pixels?.some(byte => byte !== 0),
          labels: Array.from(
            document.querySelectorAll('figure[aria-label]'),
            figure => figure.getAttribute('aria-label')
          ),
          text: document.body.innerText,
        });
        document.body.append(result);
      },
      { once: true }
    );
  });
  await page.goto('/charts?specs');
  const snapshot = JSON.parse(await page.locator('output').innerText());
  expect(snapshot.canvas).toBe(true);
  expect(new Set(snapshot.dots).size).toBe(2);
  expect(snapshot.curves).toBeGreaterThanOrEqual(2);
  expect(snapshot.labels).toEqual(
    expect.arrayContaining([
      'pie',
      'beeswarm',
      'scatter',
      'breakdown',
      'heatmap',
      'funnel',
      'retention',
      'journey',
    ])
  );
  for (const label of [
    'Pricing',
    'Sales',
    'Other pages',
    'Tue',
    'Checkout',
    'Pro',
    'Buy',
    // Every row of a paginated table, and its instants in their time zone.
    'Owner 250',
    'Jan 5, 2026, 11:00',
  ])
    expect(snapshot.text).toContain(label);
});

test('Vega-Lite specs draw proportional bars, honest gaps and no invented units', async ({
  page,
}) => {
  for (const query of ['?vega-lite', '?vega-lite-static']) {
    await page.goto(`/charts${query}`);
    await page.addStyleTag({
      content: ':root { --atbl-input-chart-1: #8040c0 }',
    });
    if (query.endsWith('static'))
      await page.getByText('Ready', { exact: true }).waitFor();
    // Bar lengths as percentages of the longest, in the first chart color below.
    async function lengths(name: string) {
      const bars = await barLengths(
        page.getByRole('figure', { name, exact: true }),
        0x8040c0
      );
      return bars.map(bar => Math.round((bar / Math.max(...bars)) * 100));
    }
    await expect.poll(() => lengths('Horizontal bars')).toEqual([100, 25, 10]);
    await expect
      .poll(() =>
        page.getByRole('figure', { name: 'Stacked rows' }).innerText()
      )
      .toMatch(
        /2026 Q1[\s\S]*2026 Q4[\s\S]*Plan[\s\S]*Free[\s\S]*Pro[\s\S]*Team[\s\S]*Revenue/
      );
    await expect
      .poll(() =>
        page.getByRole('figure', { name: 'Grouped points' }).innerText()
      )
      .toMatch(/APAC[\s\S]*EMEA/);
    // Columns too narrow for their names become rows of the same proportions.
    await page.setViewportSize({ width: 360, height: 800 });
    await expect.poll(() => lengths('Missing total')).toEqual([100, 25]);
    // Free skips a month, so its line has two pieces and its area has one.
    function pieces(name: string) {
      return page
        .getByRole('group', { name, exact: true })
        .or(page.getByRole('figure', { name, exact: true }))
        .locator('path')
        .evaluateAll(paths =>
          Math.max(
            ...paths.map(
              path => path.getAttribute('d')?.match(/M/g)?.length ?? 0
            )
          )
        );
    }
    await expect.poll(() => pieces('Lines')).toBe(2);
    await expect
      .poll(() => page.getByRole('figure', { name: 'Lines' }).innerText())
      .toMatch(/Orders placed[\s\S]*Order month/);
    // Bins run along x at any width, because their order means something.
    await expect
      .poll(() => page.getByRole('figure', { name: 'Histogram' }).innerText())
      .toMatch(/Requests[\s\S]*50–100[\s\S]*Duration/);
    await expect.poll(() => pieces('Stacked areas')).toBe(1);
    const scatter = page.getByRole('figure', { name: 'Scatter' });
    await expect.poll(() => scatter.innerText()).toMatch(/Duration[^(]*Size$/);
    await expect
      .poll(() =>
        scatter
          .getByRole('button', { name: /^Request 1:/ })
          .getAttribute('aria-label')
      )
      .toBe('Request 1: Size 200, Duration 480');
    const donut = page.getByRole('figure', { name: 'Donut' });
    await expect
      .poll(() => donut.getByRole('button').first().textContent())
      .toMatch(/^Free[\d,]+,\d/);
  }
});

test('every chart styles its axis titles alike', async ({ page }) => {
  await page.goto('/charts?vega-lite');
  function styleOf(title: string) {
    return page.getByText(title, { exact: true }).evaluate(element => {
      const { color, fontFamily, fontSize } = getComputedStyle(element);
      return { color, fontFamily, fontSize };
    });
  }
  const expected = await styleOf('Visits');
  for (const title of ['Weekday', 'Hour'])
    expect(await styleOf(title), title).toEqual(expected);
});

test('Vega-Lite box plots, timelines and small multiples can be read by pointer and keyboard', async ({
  page,
}) => {
  await page.goto('/charts?vega-lite');
  function figure(name: string) {
    return page.getByRole('figure', { name, exact: true });
  }
  const tooltip = page.getByRole('tooltip');
  // The median line covers the middle of the box, and must not hide it.
  const box = figure('Box plot').getByRole('button', {
    name: /^Tier 1:.*Median/,
  });
  await box.hover();
  await expect.poll(() => tooltip.innerText()).toContain('Upper quartile');

  const tasks = figure('Timeline').getByRole('button');
  await expect.poll(() => tasks.count()).toBe(2);
  const [design, build] = [
    await tasks.nth(0).boundingBox(),
    await tasks.nth(1).boundingBox(),
  ];
  expect(build!.width / design!.width).toBeCloseTo(2, 1);
  // Touching bars give up half a pixel each, so they stay apart.
  const gap = build!.x - (design!.x + design!.width);
  expect(Math.abs(gap)).toBeLessThanOrEqual(1.5);
  await tasks.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  const focused = page.locator(':focus');
  await expect
    .poll(() => focused.getAttribute('aria-label'))
    .toMatch(/^Build: .*Jan 11, 2026.*End: Jan 31, 2026/);

  // Each view keeps its title and fits, wrapping on a narrow page.
  const views = figure('Small multiples').locator('.altertable-plot-title');
  await expect
    .poll(() => views.allTextContents())
    .toEqual(['Free', 'Pro', 'Team']);
  function tops() {
    return views.evaluateAll(
      titles =>
        new Set(
          titles.map(title => Math.round(title.getBoundingClientRect().y))
        ).size
    );
  }
  await expect.poll(tops).toBe(1);
  await page.setViewportSize({ width: 360, height: 800 });
  await expect.poll(tops).toBeGreaterThan(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
  ).toBeLessThanOrEqual(0);
});

test('stacked areas share one edge, without slivers or overlaps', async ({
  page,
}) => {
  await page.goto('/charts?stacked');
  /** The worst error in pixels between each pair of samples: background showing
   * between the lowest and highest fill, or fills that cover each other. */
  function seams(name: string, intervals: number) {
    return page
      .getByRole('figure', { name, exact: true })
      .locator('.altertable-chart-area')
      .evaluateAll((elements, intervals) => {
        const areas = elements as SVGPathElement[];
        const box = areas[0]!.getBBox();
        const height = areas[0]!.ownerSVGElement!.clientHeight;
        const step = 0.25;
        return Array.from({ length: intervals }, (_, interval) => {
          let worst = 0;
          for (let part = 1; part < 6; part++) {
            const x = box.x + ((interval + part / 6) * box.width) / intervals;
            const covered: number[] = [];
            for (let y = 0; y < height; y += step)
              covered.push(
                areas.filter(area => area.isPointInFill(new DOMPoint(x, y)))
                  .length
              );
            const drawn = covered.slice(
              covered.findIndex(count => count > 0),
              covered.findLastIndex(count => count > 0) + 1
            );
            worst = Math.max(
              worst,
              drawn.filter(count => count !== 1).length * step
            );
          }
          return worst;
        });
      }, intervals);
  }
  await page
    .getByRole('figure', { name: 'Mixed signs' })
    .locator('.altertable-chart-area')
    .nth(2)
    .waitFor();
  // A scan line can land on each of the two shared edges.
  const edges = 0.5;
  for (const [name, intervals, open] of [
    ['Sharp changes', 7, []],
    // The middle area ends before its gap, which leaves these two open.
    ['Middle gap', 7, [2, 4]],
    // Neighbors keep different samples of each pixel, so look closely.
    ['Dense', 30, []],
    // The lowest area crosses zero here, away from the ones above.
    ['Mixed signs', 7, [1, 3]],
    ['Negative middle', 7, []],
  ] as const) {
    const errors = await seams(name, intervals);
    const closed = errors.filter(
      (_, interval) => !(open as readonly number[]).includes(interval)
    );
    expect(
      Math.max(...closed),
      `${name}: ${errors.join(' ')}`
    ).toBeLessThanOrEqual(edges);
  }
});
