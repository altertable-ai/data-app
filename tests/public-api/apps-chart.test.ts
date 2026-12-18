import type { Locator } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('keyboard inspection reads every series, its comparison, and the change', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', { name: 'Load time', exact: true });
  await chart.getByRole('application').focus();
  const tooltip = page.getByRole('tooltip');
  await expect.poll(() => tooltip.textContent()).toContain('Sat, Dec 5, 2026');
  const latest = await tooltip.textContent();
  expect(latest).toContain('Load time0.87s');
  expect(latest).toContain('Previous period 2.90s');
  expect(latest).toContain('−70%');
  expect(latest).toContain('Errors5');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => tooltip.textContent()).toContain('Fri, Dec 4, 2026');
  expect(await tooltip.textContent()).toContain('+24%');
  await page.keyboard.press('Home');
  await expect.poll(() => tooltip.textContent()).toContain('Tue, Dec 1, 2026');
  await page.keyboard.press('Escape');
  await expect.poll(() => tooltip.count()).toBe(0);
  // Callouts label the highest and the latest value on the plot.
  const svgText = await chart.locator('svg.altertable-chart-svg').textContent();
  expect(svgText).toContain('3.34s');
  expect(svgText).toContain('0.87s');
});

test('linked charts share the inspected time and the zoomed window', async ({
  page,
}) => {
  await page.goto('/charts');
  const source = page.getByRole('figure', { name: 'Load time', exact: true });
  const peer = page.getByRole('figure', { name: 'Errors', exact: true });
  const plot = source.getByRole('application');
  // Taller wide-screen plots can start below the fold.
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  // Without a legend, nothing sits above the plot, even where Reset zoom
  // can appear: the button floats over the plot's corner.
  function plotOffset() {
    return peer.evaluate(
      figure =>
        figure.querySelector('.altertable-chart-frame')!.getBoundingClientRect()
          .top - figure.getBoundingClientRect().top
    );
  }
  expect(await plotOffset()).toBe(0);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => page.getByRole('tooltip').count()).toBe(1);
  await expect
    .poll(() => peer.locator('[data-atbl-internal-linked-cursor]').count())
    .toBe(1);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2, {
    steps: 4,
  });
  await page.mouse.up();
  for (const chart of [source, peer])
    await expect
      .poll(() => chart.getByRole('button', { name: 'Reset zoom' }).count())
      .toBe(1);
  expect(await plotOffset()).toBe(0);
  await peer.getByRole('button', { name: 'Reset zoom' }).click();
  for (const chart of [source, peer])
    await expect
      .poll(() => chart.getByRole('button', { name: 'Reset zoom' }).count())
      .toBe(0);
  await page.mouse.move(0, 0);
  await expect
    .poll(() => peer.locator('[data-atbl-internal-linked-cursor]').count())
    .toBe(0);
});

test('the legend hides series, but never the last one shown', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', { name: 'Load time', exact: true });
  const errors = chart.getByRole('button', { name: 'Errors', exact: true });
  const load = chart.getByRole('button', { name: 'Load time', exact: true });
  await errors.click();
  expect(await errors.getAttribute('aria-pressed')).toBe('false');
  await load.click();
  expect(await load.getAttribute('aria-pressed')).toBe('true');
  await chart.getByRole('application').focus();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Load time');
  expect(await page.getByRole('tooltip').textContent()).not.toContain('Errors');
});

test('category charts skip repeated categories and run the inspected row’s action', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', {
    name: 'Revenue by country',
    exact: true,
  });
  // Each category with an action is a tab stop named with its reading.
  expect(await chart.getByRole('button', { name: /^Japan: \d/ }).count()).toBe(
    1
  );
  await chart.getByRole('button', { name: /^Japan: \d/ }).focus();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Japan');
  await page.keyboard.press('ArrowRight');
  expect(await page.getByRole('tooltip').textContent()).toContain('Japan');
  await page.keyboard.press('ArrowLeft');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('France120');
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.getByLabel('Opened').textContent())
    .toBe('France');
});

test('hosts extend chart menus and tooltips', async ({ page }) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', {
    name: 'Countries with host menus',
    exact: true,
  });
  const japan = chart.getByRole('button', { name: /^Japan: \d/ });
  await japan.focus();
  // The app's tooltip keeps the chart's reading and adds its own line.
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toBe('Japan80Share 40%Filter by Japan');
  // A click runs the primary entry; the context menu lists every entry, then
  // the host's, after the chart's copying.
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.getByLabel('Opened').textContent())
    .toBe('filter Japan');
  await japan.focus();
  await page.keyboard.press('Shift+F10');
  const menu = page.getByRole('menu', { name: 'Japan' });
  await expect
    .poll(() => menu.getByRole('menuitem').allTextContents())
    .toEqual([
      'Filter by Japan',
      'Pin to',
      'Copy “Japan”',
      'Copy summaryEvery series',
      'Copy dataAs a table',
      'Added by the host',
    ]);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await page.getByRole('menuitem', { name: 'Home' }).click();
  await expect
    .poll(() => page.getByLabel('Opened').textContent())
    .toBe('pin Japan');
});

test('sample menus copy a summary and the data in view', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: async (value: string) => {
        (window as typeof window & { copied: string }).copied = value;
      },
    });
  });
  await page.goto('/charts');
  const chart = page.getByRole('figure', { name: 'Load time', exact: true });
  await chart.getByRole('application').focus();
  await page.keyboard.press('Shift+F10');
  const menu = page.getByRole('menu');
  // The menu names its sample, so the tooltip makes way for it.
  await expect.poll(() => page.getByRole('tooltip').count()).toBe(0);
  async function copy(name: string) {
    await page.getByRole('menuitem', { name }).click();
    return page.evaluate(
      () => (window as typeof window & { copied?: string }).copied
    );
  }
  expect(await copy('Copy summary')).toBe(
    [
      'Load time · Sat, Dec 5, 2026',
      'Load time: 0.87s (Previous period 2.90s, −70%)',
      'Errors: 5',
    ].join('\n')
  );
  await chart.getByRole('application').focus();
  await page.keyboard.press('Shift+F10');
  await expect.poll(() => menu.count()).toBe(1);
  const table = (await copy('Copy data'))?.split('\n');
  expect(table?.[0]).toBe(
    'Date\tLoad time\tLoad time (Previous period)\tErrors'
  );
  expect(table?.at(-1)).toBe('Sat, Dec 5, 2026\t0.87\t2.9\t5');
});

test('bars pair with their comparison bar, which stands on their left', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', {
    name: 'Revenue versus last year',
    exact: true,
  });
  const previous = chart.locator('.altertable-chart-previous-bars');
  await expect
    .poll(async () => (await previous.getAttribute('d'))?.match(/M/g)?.length)
    .toBe(2);
  // Each comparison bar ends where its bar begins, with no dashed line left over.
  const [paired, bars] = await Promise.all(
    [previous, chart.locator('.altertable-chart-bars')].map(path =>
      path.evaluate(element => (element as SVGGraphicsElement).getBBox().x)
    )
  );
  expect(paired).toBeLessThan(bars!);
  expect(await chart.locator('.altertable-chart-previous').count()).toBe(0);
});

test('bar ends round by the control radius', async ({ page }) => {
  await page.goto('/charts');
  async function bars(name: string) {
    return page
      .getByRole('figure', { name, exact: true })
      .locator('.altertable-chart-bars')
      .first()
      .getAttribute('d');
  }
  await expect.poll(() => bars('Revenue by country')).toContain('Q');
  // Bars follow the theme when it changes.
  await page.evaluate(() => {
    document.documentElement.dataset.atblRadius = 'none';
  });
  await expect.poll(() => bars('Revenue by country')).not.toContain('Q');
});

/** Axis labels of a chart's plot, with their horizontal extents. */
async function bottomLabels(chart: Locator) {
  return chart
    .locator('svg.altertable-chart-svg')
    .locator('text[text-anchor="middle"]')
    .evaluateAll(texts =>
      texts.map(text => {
        const box = text.getBoundingClientRect();
        return {
          label: text.textContent ?? '',
          left: box.left,
          right: box.right,
        };
      })
    );
}

test('time and category axes fit their labels without overlap at desktop and phone widths', async ({
  page,
}) => {
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/charts');
    for (const name of ['Daily visits', 'Revenue by plan']) {
      const chart = page.getByRole('figure', { name, exact: true });
      await chart.scrollIntoViewIfNeeded();
      // Plan names do not fit under phone-width columns, so the plans read as rows.
      if (name === 'Revenue by plan' && width === 320) {
        await expect
          .poll(() =>
            chart.getByText('Education and nonprofit discount').isVisible()
          )
          .toBe(true);
        continue;
      }
      const labels = await bottomLabels(chart);
      const frame = (await chart.boundingBox())!;
      expect(labels.length).toBeGreaterThan(name === 'Daily visits' ? 2 : 0);
      for (const [index, label] of labels.entries()) {
        expect(label.left).toBeGreaterThanOrEqual(frame.x - 1);
        expect(label.right).toBeLessThanOrEqual(frame.x + frame.width + 1);
        const next = labels[index + 1];
        if (next) expect(next.left).toBeGreaterThan(label.right);
      }
    }
  }
  const visits = await bottomLabels(
    page.getByRole('figure', { name: 'Daily visits', exact: true })
  );
  expect(visits.map(label => label.label).join(' ')).toMatch(/Oct.*Dec/);
});

test('value axes and readings follow the chart format', async ({ page }) => {
  await page.goto('/charts');
  const plans = page.getByRole('figure', {
    name: 'Revenue by plan',
    exact: true,
  });
  expect(
    await plans.locator('svg.altertable-chart-svg').textContent()
  ).toContain('$200k');
  await plans.getByRole('application').focus();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Education and nonprofit discount$12,800.00');

  const legacy = page.getByRole('figure', {
    name: 'Legacy conversion',
    exact: true,
  });
  expect(
    await legacy.locator('svg.altertable-chart-svg').textContent()
  ).toContain('40%');
  await legacy.getByRole('application').focus();
  await page.keyboard.press('ArrowLeft');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toBe('Email0% conversion');
});

test('a chart measures its axes when rows arrive after an empty result', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', {
    name: 'Arriving visits',
    exact: true,
  });
  await expect.poll(() => chart.textContent()).toContain('No data');
  await page.getByRole('button', { name: 'Load visits' }).click();
  await expect
    .poll(async () => (await bottomLabels(chart)).length)
    .toBeGreaterThan(2);
});

test('a tap inspects the touched sample', async ({ mobilePage }) => {
  await mobilePage.goto('/charts');
  const chart = mobilePage.getByRole('figure', {
    name: 'Legacy conversion',
    exact: true,
  });
  await chart.scrollIntoViewIfNeeded();
  const box = (await chart.getByRole('application').boundingBox())!;
  await mobilePage.touchscreen.tap(
    box.x + box.width / 6,
    box.y + box.height / 2
  );
  await expect
    .poll(() => mobilePage.getByRole('tooltip').textContent())
    .toContain('Search');
});

test('visualizations show they are loading, and say why they are empty', async ({
  page,
}) => {
  await page.goto('/charts');
  const loading = page.getByRole('figure', { name: 'Loading visits' });
  await expect.poll(() => loading.getAttribute('aria-busy')).toBe('true');
  await expect
    .poll(() => loading.getByRole('status').textContent())
    .toBe('Loading');
  await expect.poll(() => loading.textContent()).not.toContain('No data');
  const empty = page.getByRole('group', { name: 'Empty referrers' });
  await expect
    .poll(() => empty.textContent())
    .toBe('No referrers yetVisits from other sites show up here.');
});

test('apps read fields by name and keep the legend and zoom', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', { name: 'Controlled visits' });
  const state = page.getByLabel('Controlled state');
  // The app's state decides what shows: errors hidden, ten days zoomed.
  const errors = chart.getByRole('button', { name: 'Errors', exact: true });
  await expect.poll(() => errors.getAttribute('aria-pressed')).toBe('false');
  await expect
    .poll(() => chart.getByRole('button', { name: 'Reset zoom' }).count())
    .toBe(1);
  // The reader's changes go back to the app.
  await errors.click();
  await expect.poll(() => state.textContent()).toBe('none 2026-10-10');
  await expect.poll(() => errors.getAttribute('aria-pressed')).toBe('true');
  function plotTop() {
    return chart
      .locator('.altertable-chart-header + *')
      .evaluate(plot => plot.getBoundingClientRect().top);
  }
  const zoomedTop = await plotTop();
  await chart.getByRole('button', { name: 'Reset zoom' }).click();
  await expect.poll(() => state.textContent()).toBe('none all');
  await expect
    .poll(() => chart.getByRole('button', { name: 'Reset zoom' }).count())
    .toBe(0);
  // The button's row stays, so resetting never moves the plot.
  expect(await plotTop()).toBe(zoomedTop);
});

test('chart toolbar and scatter tooltip slots draw app content in place', async ({
  page,
}) => {
  await page.goto('/charts');
  const toolbar = page
    .getByRole('figure', { name: 'Toolbar slot', exact: true })
    .getByRole('status', { name: 'Zoomed' });
  await expect.poll(() => toolbar.textContent()).toBe('false');
  const chart = page.getByRole('figure', { name: 'Toolbar slot', exact: true });
  const box = (await chart.getByRole('application').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + 20, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => toolbar.textContent()).toBe('true');
  await page
    .getByRole('figure', { name: 'Tooltip slot', exact: true })
    .getByRole('button', { name: /^Workspace 1:/ })
    .hover();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toBe('Workspace 1Requests: 1,000 requestsCost: 20 USD20 USD per 1,000');
});

test('a ComposedChart with parts Chart cannot draw draws its series and reports the rest', async ({
  page,
}) => {
  await page.goto('/charts');
  const chart = page.getByRole('figure', { name: 'Legacy parts', exact: true });
  await expect
    .poll(() =>
      chart
        .getByRole('button')
        .evaluateAll(buttons => buttons.map(button => button.ariaLabel))
    )
    .toEqual(['Jan: 12', 'Feb: 18']);
  await expect.poll(() => chart.textContent()).toContain('Target');
  // A vertical layout reads its categories from the Y axis, as columns.
  const vertical = page.getByRole('figure', {
    name: 'Vertical layout',
    exact: true,
  });
  await expect
    .poll(() =>
      vertical
        .getByRole('button')
        .evaluateAll(buttons => buttons.map(button => button.ariaLabel))
    )
    .toEqual(['Sales: 4', 'Support: -2']);
  await expect.poll(() => vertical.textContent()).toContain('Neutral');
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Legacy warnings' }).textContent()
    )
    .toBe(
      [
        'ComposedChart does not draw Scatter, ReferenceArea, Cell. Use Chart, or ScatterChart for scatter plots. ' +
          'ComposedChart ignores YAxis domain, Tooltip content, so it may read differently than it did. Use Chart. ' +
          'ComposedChart skipped <Returns>: it reads only its own parts, so pass them as direct children, or use Chart.',
        'ComposedChart draws a vertical layout as columns. Use Chart, which draws bars as rows when their names do not fit, or RankedList.',
        'Ranking is deprecated. Use RankedList from @altertable/data-app-react/ui. ' +
          'Ranking ignores id. ' +
          'Ranking shows values as counts when formatValue returns markup; use RankedList with valueFormat.',
      ].join('\n')
    );
});

test('a reference label sits on its line, inside the plot', async ({
  page,
}) => {
  await page.goto('/charts');
  const reference = page
    .getByRole('figure', { name: 'Legacy parts', exact: true })
    .locator('.altertable-chart-reference');
  await expect.poll(() => reference.count()).toBe(1);
  const line = await reference.locator('line').boundingBox();
  const label = await reference.locator('text').boundingBox();
  if (!line || !label) throw new Error('The reference is not drawn.');
  // Inside the plot, clear of the axis labels beyond its end.
  expect(label.x + label.width).toBeLessThanOrEqual(line.x + line.width);
  // Centered on the value it marks, so it never reads as another line's.
  expect(Math.abs(label.y + label.height / 2 - line.y)).toBeLessThan(2);
});

test('plot labels stay inside the plot on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/charts');
  const svgs = page.locator('.altertable-chart-svg');
  await expect.poll(() => svgs.count()).toBeGreaterThan(3);
  const outside = await svgs.evaluateAll(all =>
    all.flatMap(svg => {
      const plot = svg.getBoundingClientRect();
      return [...svg.querySelectorAll('.altertable-plot-label')]
        .filter(label => {
          const box = label.getBoundingClientRect();
          return box.left < plot.left - 1 || box.right > plot.right + 1;
        })
        .map(label => label.textContent);
    })
  );
  expect(outside).toEqual([]);
});

test('every pressable chart control shows the app’s action cursor', async ({
  page,
}) => {
  for (const route of ['/charts', '/chart-legends', '/custom-charts']) {
    await page.goto(route);
    await page.locator('figure').first().waitFor();
    const astray = await page.evaluate(() => {
      document.documentElement.style.setProperty(
        '--atbl-cursor-action',
        'help'
      );
      // A time plot keeps its crosshair, and a plot that only reads keeps
      // the arrow; anything else pressed inside a chart follows the token.
      return [
        ...document.querySelectorAll(
          'figure :is(button, a[href], [role="button"]):not(:disabled)'
        ),
      ]
        .filter(
          element =>
            !element.matches(
              '.altertable-chart-frame:not([data-actionable]) .altertable-chart-sample-column'
            )
        )
        .map(element => ({
          name: `${element.tagName} ${element.getAttribute('class')}`,
          cursor: getComputedStyle(element).cursor,
        }))
        .filter(({ cursor }) => cursor !== 'help' && cursor !== 'crosshair');
    });
    expect(astray, route).toEqual([]);
  }
});

test('only a time plot shows the crosshair that selects a range', async ({
  page,
}) => {
  await page.goto('/charts');
  await page.locator('figure').first().waitFor();
  const cursors = await page.evaluate(() =>
    [...document.querySelectorAll('.altertable-chart-frame')].map(frame => ({
      scale: frame.getAttribute('data-scale'),
      actionable: frame.hasAttribute('data-actionable'),
      cursor: getComputedStyle(
        frame.querySelector('.altertable-chart-surface') ?? frame
      ).cursor,
    }))
  );
  for (const { scale, actionable, cursor } of cursors)
    expect(cursor).toBe(
      scale === 'time' ? 'crosshair' : actionable ? 'pointer' : 'default'
    );
  expect(cursors.some(({ scale }) => scale === 'time')).toBe(true);
  expect(cursors.some(({ scale }) => scale !== 'time')).toBe(true);
});
