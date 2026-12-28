import type { FrameLocator, Locator, Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('grid items stretch widgets within a row and keep natural heights when stacked', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/styles');
  await page.getByRole('button', { name: 'Style report', exact: true }).click();
  function short(align: string) {
    return page.getByRole('region', { name: `${align} short`, exact: true });
  }
  function tall(align: string) {
    return page.getByRole('region', { name: `${align} tall`, exact: true });
  }
  async function box(card: ReturnType<typeof short>) {
    return (await card.boundingBox())!;
  }
  await expect
    .poll(
      async () =>
        (await box(short('stretch'))).height -
        (await box(tall('stretch'))).height
    )
    .toBe(0);
  expect((await box(short('stretch'))).y).toBe((await box(tall('stretch'))).y);
  expect((await box(short('start'))).height).toBeLessThan(
    (await box(tall('start'))).height
  );
  await page.setViewportSize({ width: 375, height: 900 });
  await expect
    .poll(
      async () =>
        (await box(short('stretch'))).height <
        (await box(tall('stretch'))).height
    )
    .toBe(true);
  expect((await box(tall('stretch'))).y).toBeGreaterThan(
    (await box(short('stretch'))).y + (await box(short('stretch'))).height
  );
});

for (const width of [375, 1280]) {
  test(`a report remains readable at ${width}px while loading, empty, failed, ready and stale`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    let respond: ((data: number[] | null) => void) | undefined;
    await page.route('**/layout-data/activity', async route => {
      const data = await new Promise<number[] | null>(resolve => {
        respond = resolve;
      });
      if (data === null)
        await route.fulfill({
          status: 503,
          json: {
            error: { code: 'unavailable', message: 'Activity unavailable' },
          },
        });
      else
        await route.fulfill({
          json: {
            data,
            requestId: 'activity',
            queriedAt: '2026-10-07T00:00:00Z',
            queryIds: [],
            queries: [],
          },
        });
    });
    const main = page.getByRole('main');
    async function readable(content?: Locator) {
      const heading = main.getByRole('heading', { name: 'Activity overview' });
      await expect.poll(() => heading.isVisible()).toBe(true);
      const bounds = (await main.boundingBox())!;
      const viewport = await page.evaluate(() => ({
        width: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(bounds.x).toBeGreaterThan(0);
      expect(bounds.x + bounds.width).toBeLessThan(viewport.width);
      // Dashboards fill the page up to its cap, then stay centered. Measure
      // the page column, which excludes any classic scrollbar beside it.
      const column = await main.evaluate(element => {
        const parent = element.parentElement!;
        return {
          left: parent.getBoundingClientRect().left + parent.clientLeft,
          width: parent.clientWidth,
        };
      });
      expect(bounds.width).toBeGreaterThanOrEqual(
        Math.min(column.width - 48, 2560)
      );
      expect(bounds.width).toBeLessThanOrEqual(2560);
      expect(
        Math.abs(
          bounds.x -
            column.left -
            (column.left + column.width - bounds.x - bounds.width)
        )
      ).toBeLessThanOrEqual(1);
      expect(viewport.scrollWidth).toBeLessThanOrEqual(viewport.width);
      const sections = [
        heading,
        main.getByText('Activity at every screen size.', { exact: true }),
        ...(content ? [content] : []),
        main.getByText('Following section', { exact: true }),
      ];
      const boxes = [];
      for (const section of sections)
        boxes.push((await section.boundingBox())!);
      for (let index = 1; index < boxes.length; index++)
        expect(boxes[index]!.y).toBeGreaterThan(
          boxes[index - 1]!.y + boxes[index - 1]!.height
        );
    }
    await page.goto('/layout');
    await expect
      .poll(() =>
        page
          .getByRole('group', { name: 'Page actions', exact: true })
          .filter({ hasText: 'Loading data' })
          .isVisible()
      )
      .toBe(true);
    await readable();
    await expect.poll(() => Boolean(respond)).toBe(true);
    respond!(null);
    const failure = page
      .getByRole('alert')
      .filter({ hasText: 'The data couldn’t be loaded' });
    await expect.poll(() => failure.isVisible()).toBe(true);
    await readable(failure);
    respond = undefined;
    await page.getByRole('button', { name: 'Retry', exact: true }).click();
    await expect.poll(() => Boolean(respond)).toBe(true);
    respond!([]);
    const empty = main.getByText('No activity', { exact: true });
    await expect.poll(() => empty.isVisible()).toBe(true);
    await readable(empty);
    respond = undefined;
    await page
      .getByRole('button', { name: 'Refresh data', exact: true })
      .click();
    await expect.poll(() => Boolean(respond)).toBe(true);
    const cards = page.getByLabel('Activity cards');
    const loadingCards = await cards.elementHandle();
    respond!([42]);
    await expect.poll(() => cards.getByText('42').count()).toBe(2);
    // The same cards fill in, so what a reader focused or opened stays put.
    expect(await loadingCards!.evaluate(card => card.isConnected)).toBe(true);
    await readable(cards);
    const metrics = cards.getByRole('region', { name: /[Ee]vents \d+$/ });
    const first = (await metrics.nth(0).boundingBox())!;
    const second = (await metrics.nth(1).boundingBox())!;
    expect(second.y).toBeGreaterThan(first.y + first.height);
    expect(Math.abs(first.x - second.x)).toBeLessThan(1);
    if (width === 375)
      expect(Math.abs(first.width - second.width)).toBeLessThan(1);
    else expect(first.width).toBeGreaterThan(second.width);
    respond = undefined;
    await page
      .getByRole('button', { name: 'Refresh data', exact: true })
      .click();
    await expect.poll(() => Boolean(respond)).toBe(true);
    await readable(cards);
    expect(
      await cards
        .getByRole('region', { name: /[Ee]vents \d+$/ })
        .filter({ hasText: '42' })
        .count()
    ).toBe(2);
    respond!(null);
    await expect
      .poll(() =>
        page
          .getByRole('alert')
          .filter({ hasText: /Couldn’t refresh/ })
          .isVisible()
      )
      .toBe(true);
    await readable(cards);
    expect(
      await cards
        .getByRole('region', { name: /[Ee]vents \d+$/ })
        .filter({ hasText: '42' })
        .count()
    ).toBe(2);
    // Six tracks fit only on a wide screen: the span keeps four and its peers
    // share the row; narrower screens wrap them below.
    const wide = page
      .getByLabel('Wide cards')
      .getByRole('region', { name: /[Ee]vents \d+$/ });
    async function wideBoxes() {
      const boxes = [];
      for (let index = 0; index < 3; index++)
        boxes.push((await wide.nth(index).boundingBox())!);
      return boxes;
    }
    const [span, , last] = await wideBoxes();
    expect(last!.y).toBeGreaterThan(span!.y + span!.height);
    if (width === 1280) {
      // When two tracks fit, a wider grid's unpaired last card fills the row.
      await page.setViewportSize({ width: 700, height: 900 });
      const odd = page
        .getByLabel('Odd cards')
        .getByRole('region', { name: /[Ee]vents \d+$/ });
      await expect
        .poll(async () => {
          const [first, second, last] = await Promise.all(
            [0, 1, 2].map(async index => (await odd.nth(index).boundingBox())!)
          );
          return (
            first!.y === second!.y &&
            last!.y > first!.y + first!.height &&
            Math.round(last!.width) ===
              Math.round(second!.x + second!.width - first!.x)
          );
        })
        .toBe(true);
      await page.setViewportSize({ width: 2560, height: 900 });
      await readable(cards);
      await expect
        .poll(async () => {
          const [span, peer, last] = await wideBoxes();
          return (
            span!.y === peer!.y &&
            peer!.y === last!.y &&
            Math.round(span!.width / peer!.width)
          );
        })
        .toBe(4);
      await page.setViewportSize({ width: 3840, height: 900 });
      await readable(cards);
    }
  });
}

test('a report formats values, searches all loaded rows and paginates the visible table', async ({
  page,
}) => {
  await page.goto('/static');
  await expect
    .poll(() =>
      page
        .getByRole('region', { name: 'Total events', exact: true })
        .textContent()
    )
    .toContain('12,345');
  await expect
    .poll(() =>
      page
        .getByRole('region', { name: 'Conversion', exact: true })
        .textContent()
    )
    .toContain('11.6%');
  await expect
    .poll(() =>
      page
        .getByRole('region', { name: 'Unavailable', exact: true })
        .textContent()
    )
    .toContain('—');
  await expect
    .poll(() =>
      page
        .getByRole('row', { name: 'Measured zero 0', exact: true })
        .isVisible()
    )
    .toBe(true);
  const search = page.getByRole('searchbox', { name: 'Search groups' });
  await search.fill('Group 9');
  await expect
    .poll(() =>
      page.getByRole('row', { name: 'Group 9 9', exact: true }).isVisible()
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.getByRole('row', { name: 'Measured zero 0', exact: true }).count()
    )
    .toBe(0);
  await search.fill('missing');
  await expect
    .poll(() =>
      page
        .getByRole('main')
        .getByText('No matching results', { exact: true })
        .isVisible()
    )
    .toBe(true);
  await search.fill('cafe');
  await expect
    .poll(() =>
      page
        .getByRole('row', { name: 'Café <table> 1234', exact: true })
        .isVisible()
    )
    .toBe(true);
  await search.fill('');
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect
    .poll(() =>
      page.getByRole('row', { name: 'Group 9 9', exact: true }).isVisible()
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.getByRole('row', { name: 'Café <table> 1234', exact: true }).count()
    )
    .toBe(0);
  await page
    .getByRole('button', { name: 'Previous page', exact: true })
    .click();
  await expect
    .poll(() =>
      page
        .getByRole('row', { name: 'Café <table> 1234', exact: true })
        .isVisible()
    )
    .toBe(true);
});

test('a report explicitly installs styles under CSP and can style another document independently', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/styles');
  // Installed styles draw a visible card border; an unstyled document has none.
  function styled(report: Page | FrameLocator) {
    return report
      .getByRole('region', { name: 'start short', exact: true })
      .evaluate(element => getComputedStyle(element).outlineStyle !== 'none');
  }
  expect(await styled(page)).toBe(false);
  await page
    .getByRole('button', { name: 'Style other report', exact: true })
    .click();
  await expect.poll(() => styled(page.frameLocator('iframe'))).toBe(true);
  expect(await styled(page)).toBe(false);
  await page.getByRole('button', { name: 'Style report', exact: true }).click();
  await expect.poll(() => styled(page)).toBe(true);
  await page.getByRole('button', { name: 'Style report', exact: true }).click();
  expect(
    await page
      .getByRole('status', { name: 'Stylesheet installation', exact: true })
      .textContent()
  ).toBe('Reused stylesheet');
  expect(errors).toEqual([]);
});

test('a report formats missing values, precise ratios, localized numbers and calendar ranges without ambiguity', async ({
  page,
}) => {
  await page.goto('/static');
  for (const row of [
    'Omitted optional field No value',
    'Rounded number 12.35',
    'Negative zero 0',
    'Compact count 12.3K',
    'Fractional count 12.5',
    'Negative count —',
    'Nonfinite value —',
    'Custom missing label Unknown',
    'Small ratio 0.12%',
    'Tiny positive ratio <0.01%',
    'Tiny negative ratio >−0.01%',
    'Measured zero ratio 0%',
    'Currency $12.50',
    'Localized number 1.234,5',
    'Same month Sep 25–27, 2026',
    'Cross month Aug 30–Sep 28, 2026',
    'Cross year Dec 30, 2025–Jan 2, 2026',
    'Single day Sep 28, 2026',
    'Singular label 1 event',
    'Plural label 0 events',
  ]) {
    await expect
      .poll(() => page.getByRole('row', { name: row, exact: true }).isVisible())
      .toBe(true);
  }
});

test('an author can override public control tokens and apply and restore appearance', async ({
  page,
}) => {
  await page.goto('/appearance');
  const action = page.getByRole('button', {
    name: 'Custom action',
    exact: true,
  });
  await expect.poll(async () => (await action.boundingBox())?.height).toBe(60);
  const originalColor = await action.evaluate(
    element => getComputedStyle(element).color
  );
  await page
    .getByRole('button', { name: 'Apply appearance', exact: true })
    .click();
  await expect
    .poll(() => action.evaluate(element => getComputedStyle(element).color))
    .toBe('rgb(51, 102, 153)');
  await page
    .getByRole('button', { name: 'Restore appearance', exact: true })
    .click();
  await expect
    .poll(() => action.evaluate(element => getComputedStyle(element).color))
    .toBe(originalColor);
});

test('option lists use the base palette and honor inherited selection overrides', async ({
  page,
}) => {
  await page.goto('/appearance');
  await page
    .getByRole('button', { name: 'Apply appearance', exact: true })
    .click();
  const triggers = ['Sort by Name', 'Segment Enterprise'];
  for (const customized of [false, true]) {
    if (customized)
      await page
        .getByRole('button', { name: 'Customize selection', exact: true })
        .click();
    for (const name of triggers) {
      await page.getByRole('button', { name, exact: true }).click();
      await page.mouse.move(0, 0);
      const option = page.getByRole('option', { selected: true });
      await expect
        .poll(() =>
          option.evaluate(element => {
            const style = getComputedStyle(element);
            return [style.backgroundColor, style.color];
          })
        )
        .toEqual(
          customized
            ? ['rgb(51, 102, 153)', 'rgb(255, 255, 255)']
            : ['rgb(41, 45, 49)', 'rgb(242, 243, 244)']
        );
      await page.keyboard.press('Escape');
      await expect.poll(() => page.getByRole('option').count()).toBe(0);
    }
  }
});

test('neutral defaults agree before and after theme application and open triggers have a steady state', async ({
  page,
}) => {
  await page.goto('/appearance');
  const accent = page.getByRole('button', {
    name: 'Custom action',
    exact: true,
  });
  const original = await accent.evaluate(
    element => getComputedStyle(element).color
  );
  for (const theme of ['light', 'dark']) {
    await page
      .getByRole('button', { name: `Apply neutral ${theme}`, exact: true })
      .click();
    await expect
      .poll(() => accent.evaluate(element => getComputedStyle(element).color))
      .toBe(theme === 'light' ? original : 'rgb(242, 243, 244)');
    for (const name of ['Sort by Name', 'Segment Enterprise', 'Orders Any']) {
      const trigger = page.getByRole('button', { name, exact: true });
      await trigger.click();
      await page.mouse.move(0, 0);
      await expect
        .poll(() =>
          trigger.evaluate(element => {
            const s = getComputedStyle(element);
            return [s.backgroundColor, s.borderColor];
          })
        )
        .toEqual(
          theme === 'dark'
            ? ['rgb(32, 35, 38)', 'rgb(174, 181, 188)']
            : ['rgb(255, 255, 255)', 'rgb(104, 112, 120)']
        );
      await page.keyboard.press('Escape');
      await expect
        .poll(() => trigger.getAttribute('aria-expanded'))
        .toBe('false');
    }
  }
  await page
    .getByRole('button', { name: 'Apply appearance', exact: true })
    .click();
  const outcome = page
    .getByRole('figure', { name: 'Revenue comparison' })
    .getByText(/100\.0% vs previous period/);
  await expect
    .poll(() => outcome.evaluate(element => getComputedStyle(element).color))
    .toBe('rgb(107, 195, 154)');
  await page
    .getByRole('button', { name: 'Customize status', exact: true })
    .click();
  await expect
    .poll(() => outcome.evaluate(element => getComputedStyle(element).color))
    .toBe('rgb(128, 64, 192)');
});

test('active live updates keep their semantic foreground, dot and border across themes', async ({
  page,
}) => {
  await page.goto('/appearance');
  const live = page.getByRole('button', {
    name: 'Pause live updates',
    exact: true,
  });
  for (const customized of [false, true]) {
    if (customized)
      await page
        .getByRole('button', { name: 'Customize status', exact: true })
        .click();
    for (const theme of ['light', 'dark']) {
      await page
        .getByRole('button', { name: `Apply neutral ${theme}`, exact: true })
        .click();
      await page.mouse.move(0, 0);
      const positive = customized
        ? 'rgb(128, 64, 192)'
        : theme === 'light'
          ? 'rgb(20, 120, 98)'
          : 'rgb(107, 195, 154)';
      await expect
        .poll(() =>
          live.evaluate(element => [
            getComputedStyle(element).color,
            getComputedStyle(element.querySelector('svg')!).color,
            getComputedStyle(element, '::after').backgroundColor,
            getComputedStyle(element.closest('.altertable-live-control')!)
              .borderColor,
          ])
        )
        .toEqual([positive, positive, positive, positive]);
    }
  }
});

test('local derived defaults compose and explicit tokens retain precedence', async ({
  page,
}) => {
  await page.goto('/appearance');
  const local = page.getByRole('region', {
    name: 'Local appearance',
    exact: true,
  });
  const input = local.getByRole('searchbox', { name: 'Local search' });
  const outcome = local
    .getByRole('figure', { name: 'Local revenue comparison' })
    .getByText(/50\.0% vs previous period/);
  for (const overridden of [false, true]) {
    if (overridden)
      await page
        .getByRole('button', { name: 'Override local defaults', exact: true })
        .click();
    expect(await input.evaluate(el => getComputedStyle(el).fontSize)).toBe(
      overridden ? '24px' : '20px'
    );
    expect(await outcome.evaluate(el => getComputedStyle(el).color)).toBe(
      overridden ? 'rgb(128, 64, 192)' : 'rgb(0, 0, 255)'
    );
  }
  await local
    .getByRole('button', { name: 'Local ordering Name', exact: true })
    .click();
  const menu = page.getByRole('listbox', { name: 'Local ordering values' });
  expect(await menu.evaluate(el => getComputedStyle(el).fontSize)).toBe('13px');
});

test('layout spacing is independent of widget padding', async ({ page }) => {
  await page.goto('/appearance');
  const layout = page.getByLabel('Spacing layout', { exact: true });
  const example = (await layout
    .getByRole('region', { name: 'Padding example', exact: true })
    .boundingBox())!;
  const peer = (await layout
    .getByRole('region', { name: 'Padding peer', exact: true })
    .boundingBox())!;
  expect(peer.x - (example.x + example.width)).toBe(40);
  const heading = (await layout
    .getByRole('heading', { name: 'Padding example', exact: true })
    .boundingBox())!;
  // The widget's line sits outside its box, so only its 12px padding remains.
  expect(heading.x - example.x).toBe(12);
});

test('a grid joins its widgets with shared lines, and a gap keeps them apart', async ({
  page,
}) => {
  await page.route('**/layout-data/activity', route =>
    route.fulfill({
      json: {
        data: [42],
        requestId: 'activity',
        queriedAt: '2026-10-07T00:00:00Z',
        queryIds: [],
        queries: [],
      },
    })
  );
  await page.goto('/layout');
  async function boxes(grid: string) {
    const widgets = page
      .getByLabel(grid)
      .getByRole('region', { name: /[Ee]vents \d+$/ });
    await expect
      .poll(() => widgets.filter({ hasText: '42' }).count())
      .toBe({ 'Joined rows': 3, 'Four cards': 4 }[grid] ?? 2);
    return Promise.all(
      (await widgets.all()).map(async widget => (await widget.boundingBox())!)
    );
  }
  const [first, second, below] = await boxes('Joined rows');
  expect(first!.height).toBeCloseTo(second!.height, 1);
  // One 1px line separates neighbors, in a row and across nested rows.
  expect(second!.x - first!.x - first!.width).toBeCloseTo(1, 1);
  expect(below!.y - second!.y - second!.height).toBeCloseTo(1, 1);
  expect(below!.x).toBeCloseTo(first!.x, 1);
  expect(below!.width).toBeCloseTo(second!.x + second!.width - first!.x, 1);
  // Cells that hold more than a widget keep their spacing.
  const [captioned, plain] = await boxes('Captioned cards');
  expect(plain!.x - captioned!.x - captioned!.width).toBeGreaterThan(15);
  const [left, right] = await boxes('Separate cards');
  expect(right!.x - left!.x - left!.width).toBeCloseTo(16, 1);
  const [short, tall] = await boxes('Natural heights');
  expect(tall!.x - short!.x - short!.width).toBeGreaterThan(15);
  const [above, nested] = await boxes('Nested caption');
  expect(nested!.y - above!.y - above!.height).toBeGreaterThan(15);

  // Four peers never leave an incomplete row.
  for (const [width, rows] of [
    [360, 4],
    [600, 2],
    [800, 2],
    [1200, 1],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(async () => new Set((await boxes('Four cards')).map(b => b.y)).size)
      .toBe(rows);
  }

  // A joined grid rounds its outer corners; separate widgets round their own.
  async function corners(grid: string) {
    const outer = page.getByLabel(grid);
    function radius(locator: Locator) {
      return locator.evaluate(
        element => getComputedStyle(element).borderRadius
      );
    }
    return {
      grid: await radius(outer),
      widget: await radius(outer.getByRole('region').first()),
    };
  }
  expect(await corners('Joined rows')).toEqual({ grid: '8px', widget: '0px' });
  expect(await corners('Separate cards')).toEqual({
    grid: '0px',
    widget: '8px',
  });
});

test('compact controls and selected-control elevation follow appearance presets', async ({
  page,
}) => {
  await page.goto('/appearance');
  const compact = page.getByRole('button', {
    name: 'Compact action',
    exact: true,
  });
  const regular = page.getByRole('button', {
    name: 'Custom action',
    exact: true,
  });
  const defaultControl = page.getByRole('button', {
    name: 'Override local defaults',
    exact: true,
  });
  for (const [density, height] of [
    ['compact', 26],
    ['comfortable', 30],
    ['spacious', 34],
  ] as const) {
    await page
      .getByRole('button', { name: `Apply density ${density}`, exact: true })
      .click();
    expect((await compact.boundingBox())!.height).toBe(height);
    expect((await regular.boundingBox())!.height).toBe(60);
    expect((await defaultControl.boundingBox())!.height).toBe(height + 8);
  }
  const shadows: string[] = [];
  for (const elevation of ['flat', 'subtle', 'raised']) {
    await page
      .getByRole('button', {
        name: `Apply elevation ${elevation}`,
        exact: true,
      })
      .click();
    shadows.push(await compact.evaluate(el => getComputedStyle(el).boxShadow));
  }
  expect(shadows[0]).toBe('none');
  expect(shadows[1]).not.toBe('none');
  expect(shadows[2]).not.toBe(shadows[1]);
  await page
    .getByRole('button', { name: 'Open appearance sheet', exact: true })
    .click();
  expect(
    await page
      .getByRole('heading', { name: 'Appearance sheet', exact: true })
      .evaluate(el => getComputedStyle(el).fontSize)
  ).toBe('20px');
});

for (const width of [320, 1280]) {
  test(`app content keeps bottom breathing room with and without its footer at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const embedded of [true, false]) {
      await page.goto(embedded ? '/bundle-host' : '/static');
      const app = embedded ? page.frameLocator('iframe') : page;
      await expect.poll(() => app.getByRole('main').isVisible()).toBe(true);
      // Measure the space below the lowest visible content inside the main region.
      const gap = await app.getByRole('main').evaluate(main => {
        const bottoms = [...main.querySelectorAll('*')]
          .map(element => element.getBoundingClientRect())
          .filter(rect => rect.width > 1 && rect.height > 1)
          .map(rect => rect.bottom);
        return main.getBoundingClientRect().bottom - Math.max(...bottoms);
      });
      expect(await app.getByRole('contentinfo').count()).toBe(embedded ? 0 : 1);
      expect(gap).toBeGreaterThanOrEqual(63);
    }
  });
}

test('table counts follow search before pagination and empty search recovers focus', async ({
  page,
}) => {
  await page.goto('/static');
  const table = page.getByRole('region', {
    name: 'Events by group',
    exact: true,
  });
  const heading = table.getByRole('heading', {
    name: 'Events by group',
    exact: true,
  });
  await expect.poll(() => heading.textContent()).toContain('12');
  await table.getByRole('button', { name: 'Next page', exact: true }).click();
  expect(await heading.textContent()).toContain('12');
  const search = table.getByRole('searchbox', { name: 'Search groups' });
  await search.fill('Group 9');
  await expect.poll(() => heading.textContent()).toContain('1');
  await search.fill('missing');
  await expect.poll(() => heading.textContent()).toContain('0');
  await table
    .getByRole('button', { name: 'Clear search', exact: true })
    .click();
  await expect.poll(() => heading.textContent()).toContain('12');
  await expect
    .poll(() => search.evaluate(element => element === document.activeElement))
    .toBe(true);
  expect(
    await table
      .getByRole('row', { name: 'Café <table> 1234', exact: true })
      .isVisible()
  ).toBe(true);
  expect(
    await table
      .getByRole('button', { name: 'Clear filters', exact: true })
      .count()
  ).toBe(0);
});

test('table counts support explicit totals, hiding, previews, and unfiltered empty data', async ({
  page,
}) => {
  const heading = page.getByRole('heading', {
    name: 'Events by group',
    exact: true,
  });
  await page.goto('/static?server-total');
  await expect.poll(() => heading.textContent()).toContain('123');
  await page.getByRole('searchbox', { name: 'Search groups' }).fill('Group 9');
  expect(await heading.textContent()).toContain('123');
  await page.goto('/static?server-total&hide-count');
  await expect
    .poll(() => heading.textContent())
    .toBe('Explore Events by group');
  await page.goto('/static?preview-table');
  await expect.poll(() => heading.textContent()).toContain('12');
  expect(
    await page
      .getByRole('region', { name: 'Events by group', exact: true })
      .getByRole('row')
      .count()
  ).toBe(3);
  await page.goto('/static?empty-table');
  await expect.poll(() => heading.textContent()).toContain('0');
  const empty = page.getByRole('region', {
    name: 'Events by group',
    exact: true,
  });
  expect(
    await empty.getByText('No events yet', { exact: true }).isVisible()
  ).toBe(true);
  expect(await empty.getByRole('button', { name: /^Clear/ }).count()).toBe(0);
});

test('tables skip rows with repeated keys and keep the rest', async ({
  page,
}) => {
  await page.goto('/static?duplicate-row');
  const table = page.getByRole('region', {
    name: 'Events by group',
    exact: true,
  });
  await expect
    .poll(() => table.getByText('Measured zero', { exact: true }).count())
    .toBe(1);
  expect(await table.getByText('Café <table>', { exact: true }).count()).toBe(
    1
  );
  expect(await table.getByText('Repeated key').count()).toBe(0);
  expect(await page.getByText('This widget is broken').count()).toBe(0);
});

test('table loading omits counts and search recovery preserves authored actions and reset values', async ({
  page,
}) => {
  await page.goto('/static?loading-table&server-total');
  const region = page.getByRole('region', {
    name: 'Events by group',
    exact: true,
  });
  expect(await region.getByRole('heading').textContent()).toBe(
    'Events by group'
  );
  expect(await region.getByRole('button', { name: /^Clear/ }).count()).toBe(0);
  await page.goto('/static?custom-empty-action&search-default');
  const search = region.getByRole('searchbox', { name: 'Search groups' });
  await search.fill('missing');
  expect(
    await region
      .getByRole('button', { name: 'Clear search', exact: true })
      .count()
  ).toBe(0);
  expect(
    await region.getByText('No groups match', { exact: true }).isVisible()
  ).toBe(true);
  expect(
    await region
      .getByText('Choose another group name.', { exact: true })
      .isVisible()
  ).toBe(true);
  expect(
    await region
      .getByRole('link', { name: 'Read help', exact: true })
      .isVisible()
  ).toBe(true);
  await search.fill('also missing');
  await region
    .getByRole('button', { name: 'Clear search', exact: true })
    .click();
  await expect.poll(() => search.inputValue()).toBe('missing');
  expect(
    await region
      .getByRole('button', { name: 'Clear search', exact: true })
      .count()
  ).toBe(0);
});

test('table recovery focuses the active mount and falls back when the search input disappears', async ({
  page,
}) => {
  await page.goto('/static?inspectable-table');
  const region = page.getByRole('region', {
    name: 'Events by group',
    exact: true,
  });
  const search = region.getByRole('searchbox', { name: 'Search groups' });
  await search.fill('missing');
  await region
    .getByRole('button', { name: /^Explore Events by group( [\d,.]+[KMB]?)?$/ })
    .click();
  const inspection = page.getByRole('dialog', {
    name: 'Events by group',
    exact: true,
  });
  await inspection
    .getByRole('button', { name: 'Clear search', exact: true })
    .click();
  await expect
    .poll(() =>
      inspection
        .getByRole('searchbox')
        .evaluate(element => element === document.activeElement)
    )
    .toBe(true);
  await inspection
    .getByRole('button', { name: 'Close panel', exact: true })
    .click();
  await expect.poll(() => inspection.count()).toBe(0);
  await search.fill('missing');
  await region
    .getByRole('button', { name: 'Clear search', exact: true })
    .click();
  await expect
    .poll(() => search.evaluate(element => element === document.activeElement))
    .toBe(true);
  await page.goto('/static?few-rows&initial-search=missing');
  await region
    .getByRole('button', { name: 'Clear search', exact: true })
    .click();
  await expect.poll(() => region.getByRole('searchbox').count()).toBe(0);
  await expect
    .poll(() =>
      region
        .getByRole('grid')
        .evaluate(element => element.contains(document.activeElement))
    )
    .toBe(true);
});

test('table pagination reuses search results and later searches match accented text', async ({
  page,
}) => {
  await page.goto('/static');
  const table = page.getByRole('region', {
    name: 'Events by group',
    exact: true,
  });
  const reads = page.getByLabel('Search reads');
  await table.getByRole('button', { name: 'Next page', exact: true }).waitFor();
  const before = await reads.textContent();
  await table.getByRole('button', { name: 'Next page', exact: true }).click();
  expect(await table.getByText('Page 2 of 2').isVisible()).toBe(true);
  expect(await reads.textContent()).toBe(before);
  const search = table.getByRole('searchbox', { name: 'Search groups' });
  await search.fill('cafe');
  await expect
    .poll(() => table.getByRole('row').allTextContents())
    .toEqual(['NameCount', 'Café <table>1234']);
  await search.fill('table');
  await expect
    .poll(() => table.getByRole('row').allTextContents())
    .toEqual(['NameCount', 'Café <table>1234']);
  await search.fill('Group');
  await expect.poll(() => table.getByRole('row').count()).toBe(11);
});

test('table search invalidates normalized fields when the searchable text changes', async ({
  page,
}) => {
  await page.goto('/static?search-fields');
  const table = page.getByRole('region', {
    name: 'Events by group',
    exact: true,
  });
  const search = table.getByRole('searchbox', { name: 'Search groups' });
  await search.fill('1234');
  await table.getByText('No matching results', { exact: true }).waitFor();
  await page.getByLabel('Search field').selectOption('count');
  await expect
    .poll(() => table.getByRole('row').allTextContents())
    .toEqual(['NameCount', 'Café <table>1234']);
  await page.getByLabel('Search field').selectOption('name');
  await table.getByText('No matching results', { exact: true }).waitFor();
  await search.fill('cafe');
  await expect
    .poll(() => table.getByRole('row').allTextContents())
    .toEqual(['NameCount', 'Café <table>1234']);
});

test('metric values line up across a row at every width', async ({ page }) => {
  await page.goto('/layout');
  await expect.poll(() => page.getByText(/[Ee]vents \d+$/).count()).toBe(23);
  for (let width = 320; width <= 1400; width += 40) {
    await page.setViewportSize({ width, height: 800 });
    const offsets = await page
      .locator('.altertable-metric-widget:not(:has(header p))')
      .evaluateAll(widgets =>
        widgets.map(widget => {
          const value = widget.querySelector('.altertable-metric-value')!;
          return Math.round(
            value.getBoundingClientRect().top -
              widget.getBoundingClientRect().top
          );
        })
      );
    expect(new Set(offsets).size, `at ${width}px: ${offsets.join()}`).toBe(1);
    // An empty status leaves the value one line below its title.
    expect(offsets[0]).toBeLessThan(80);
  }
});
