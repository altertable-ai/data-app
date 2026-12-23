import type { Locator } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('a heatmap moves by row and column, and keeps missing cells apart from zero', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const heatmap = page.getByRole('figure', { name: 'Orders by shift' });
  const cells = heatmap.getByRole('button');
  await expect
    .poll(() => cells.evaluateAll(all => all.map(cell => cell.ariaLabel)))
    .toEqual([
      'Morning · Mon.: Orders: 12',
      'Morning · Tue.: Orders: 30',
      'Morning · Wed.: Orders: 0',
      'Evening · Mon.: Orders: 8',
      'Evening · Tue.: Orders: No data',
      'Evening · Wed.: Orders: 21',
    ]);
  const tooltip = page.getByRole('tooltip');
  await cells.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => tooltip.textContent())
    .toBe('Morning · Tue.Orders: 30');
  await page.keyboard.press('ArrowDown');
  await expect
    .poll(() => tooltip.textContent())
    .toBe('Evening · Tue.Orders: No dataClosed that shift');
  // A missing cell has no row to act on.
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.getByRole('status', { name: 'Opened' }).textContent())
    .toBe('');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.getByRole('status', { name: 'Opened' }).textContent())
    .toBe('Morning Wed');
});

test('a chart drawn with ChartFrame gets tooltips and asks for PlotLabel over raw text', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Goals by region' });
  const north = chart.getByRole('button', {
    name: 'North: Won: 80, Target: 100',
  });
  const south = chart.getByRole('button', { name: /^South/ });
  function opacity(target: Locator) {
    return target.evaluate(mark => getComputedStyle(mark).opacity);
  }
  await expect.poll(() => opacity(north)).toBe('0.7');
  await expect.poll(() => opacity(south)).toBe('0.8');
  await north.hover();
  await expect.poll(() => opacity(south)).toBe('0.45');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toBe('NorthWon: 80Target: 100');
  expect(await north.getAttribute('aria-describedby')).toBe(
    await page.getByRole('tooltip').getAttribute('id')
  );
  await page.mouse.move(0, 0);
  await expect.poll(() => opacity(south)).toBe('0.8');
  expect(await north.getAttribute('aria-describedby')).toBeNull();
  await expect
    .poll(() => page.getByRole('status', { name: 'Warnings' }).textContent())
    .toContain(
      'ChartFrame draws text with <PlotLabel> and <ChartAxis>, so labels stay readable over marks and match other charts.'
    );
});

test('ChartFrame draws ongoing marks and reference lines, and asks for legends in its slot', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Open work' });
  await expect
    .poll(() => chart.locator('.altertable-chart-reference').textContent())
    .toBe('Now');
  // The legend asks for the end edge, where its last entry stops.
  const legendGap = await chart
    .getByRole('list')
    .evaluate(
      list =>
        list.getBoundingClientRect().right -
        list.lastElementChild!.getBoundingClientRect().right
    );
  expect(legendGap).toBeCloseTo(0, 0);
  // The open task fades through a gradient the frame defines beside it.
  const fill = await chart
    .getByRole('button', { name: 'Audit: Ongoing' })
    .evaluate(element => {
      const id = /url\("?#([^")]+)"?\)/.exec(
        getComputedStyle(element).fill
      )?.[1];
      return id
        ? (element as SVGElement).ownerSVGElement?.getElementById(id)?.tagName
        : undefined;
    });
  expect(fill).toBe('linearGradient');
  await expect
    .poll(() => page.getByRole('status', { name: 'Warnings' }).textContent())
    .toContain(
      'Pass a legend to ChartFrame as `legend`, so it sits above the plot as on other charts.'
    );
});

test('a focused mark keeps its ring around it when the chart resizes', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Goals by region' });
  const north = chart.getByRole('button', { name: /^North/ });
  await north.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  function ringFits() {
    return chart.evaluate(figure => {
      const mark = figure.querySelector(':focus')!.getBoundingClientRect();
      const ring = figure
        .querySelector('.altertable-chart-focus-ring rect:not([data-halo])')
        ?.getBoundingClientRect();
      return (
        ring !== undefined &&
        Math.abs(ring.left + 3 - mark.left) < 1.5 &&
        Math.abs(ring.right - 3 - mark.right) < 1.5
      );
    });
  }
  await expect.poll(ringFits).toBe(true);
  await page.setViewportSize({ width: 420, height: 800 });
  await expect.poll(ringFits).toBe(true);
});

test('pointing at a ChartFrame legend entry, or focusing a mark, picks out its group', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Open work' });
  const audit = chart.getByRole('button', { name: 'Audit: Ongoing' });
  const migration = chart.getByRole('button', { name: 'Migration: Done' });
  await page
    .locator('.altertable-chart-legend-item', { hasText: 'Ongoing' })
    .first()
    .hover();
  await expect.poll(() => migration.getAttribute('data-dim')).toBe('true');
  expect(await audit.getAttribute('data-dim')).toBeNull();
  // A drawing in the done group that is no mark recedes with its marks.
  const guide = chart.locator('.altertable-chart-group');
  expect(await guide.getAttribute('data-dim')).toBe('true');
  await page.mouse.move(0, 0);
  await expect.poll(() => migration.getAttribute('data-dim')).toBeNull();
  expect(await guide.getAttribute('data-dim')).toBeNull();
  // From the keyboard, a focused mark picks out its group and legend entry.
  await page.keyboard.press('Shift');
  await audit.focus();
  await expect.poll(() => migration.getAttribute('data-dim')).toBe('true');
  const entries = chart.locator('.altertable-chart-legend-item[data-group]');
  await expect
    .poll(() =>
      entries.evaluateAll(all =>
        all.map(entry => [entry.textContent, entry.hasAttribute('data-dim')])
      )
    )
    .toContainEqual([expect.stringContaining('Ongoing'), false]);
  expect(
    await entries.evaluateAll(all => all.some(e => e.hasAttribute('data-dim')))
  ).toBe(true);
  await audit.blur();
  await expect.poll(() => migration.getAttribute('data-dim')).toBeNull();
});

test("a time axis labels its dates in the app's format", async ({ page }) => {
  await page.goto('/custom-charts');
  const axis = page
    .getByRole('figure', { name: 'Release days', exact: true })
    .locator('.altertable-chart-axis-custom');
  await expect
    .poll(async () => (await axis.locator('text').allTextContents()).length)
    .toBeGreaterThan(1);
  for (const label of await axis.locator('text').allTextContents())
    expect(label).toMatch(/^Day \d+$/);
});

test('a time axis down the left labels its dates in order', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const axis = page
    .getByRole('figure', { name: 'Release days, down' })
    .locator('.altertable-chart-axis-custom[data-side="left"]');
  const labels = axis.locator('text');
  await expect.poll(() => labels.allTextContents()).toEqual(['Mar 2', 'Mar 9']);
  const tops = await labels.evaluateAll(all =>
    all.map(label => label.getBoundingClientRect().top)
  );
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  for (const [index, top] of tops.entries())
    if (index > 0) expect(top - tops[index - 1]!).toBeGreaterThanOrEqual(12);
});

test('a plot label near the edge moves in, so the plot never cuts it off', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Goals by region' });
  // South's label starts at the plot's right end, where it would overflow.
  const label = chart.locator('.altertable-plot-label', { hasText: '120' });
  await expect.poll(() => label.count()).toBe(1);
  const [text, plot] = await Promise.all([
    label.evaluate(element => element.getBoundingClientRect().right),
    chart
      .locator('svg')
      .first()
      .evaluate(element => element.getBoundingClientRect().right),
  ]);
  expect(text).toBeLessThanOrEqual(plot);
});

/** Each dot's center, radius, and the plot's size, from the space a dot owns. */
function dotsOf(chart: Locator) {
  return chart.evaluate(figure => {
    const svg = figure.querySelector('svg.altertable-chart-frame-custom-svg')!;
    return {
      height: Number(svg.getAttribute('height')),
      width: Number(svg.getAttribute('width')),
      dots: [...svg.querySelectorAll('circle[role="button"]')].map(circle => ({
        x: Number(circle.getAttribute('cx')),
        y: Number(circle.getAttribute('cy')),
        r:
          Number(circle.getAttribute('r')) +
          Number(circle.getAttribute('stroke-width')) / 2,
      })),
    };
  });
}

function overlaps(dots: { x: number; y: number; r: number }[]) {
  return dots.some((dot, index) =>
    dots
      .slice(index + 1)
      .some(
        other =>
          Math.hypot(dot.x - other.x, dot.y - other.y) < dot.r + other.r - 0.01
      )
  );
}

test('a beeswarm draws a dot per row in x order, names each group, and runs row actions', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Join dates' });
  const dots = chart.getByRole('button');
  await expect
    .poll(() => dots.evaluateAll(all => all.map(dot => dot.ariaLabel)))
    .toEqual([
      'Ada: Joined: Mon, Jan 8, 2024, Product',
      'Ben: Joined: Mon, Jan 8, 2024, Engineering',
      'Chloé: Joined: Tue, Jan 9, 2024, Engineering',
      'Dev: Joined: Mon, Mar 4, 2024, Product',
      'Elif: Joined: Mon, Jun 17, 2024, Engineering',
      'Farah: Joined: Tue, Jun 18, 2024',
    ]);
  // Colors are keyed above the plot; the reading names the group as well.
  await expect
    .poll(() => chart.getByRole('list').getByRole('listitem').allTextContents())
    .toEqual(['Product', 'Engineering']);
  const { dots: placed, width } = await dotsOf(chart);
  expect(overlaps(placed)).toBe(false);
  for (const dot of placed) {
    expect(dot.x - dot.r).toBeGreaterThanOrEqual(0);
    expect(dot.x + dot.r).toBeLessThanOrEqual(width);
  }
  // The unpainted rim still takes the pointer.
  const first = placed[0]!;
  await chart.scrollIntoViewIfNeeded();
  const plot = await chart
    .locator('svg.altertable-chart-frame-custom-svg')
    .boundingBox();
  await page.mouse.move(plot!.x + first.x + first.r * 0.95, plot!.y + first.y);
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Ada');
  await page.mouse.move(0, 0);
  await dots.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toBe('BenJoined: Mon, Jan 8, 2024Engineering');
  expect(await dots.nth(1).getAttribute('aria-describedby')).toBe(
    await page.getByRole('tooltip').getAttribute('id')
  );
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.getByRole('status', { name: 'Opened' }).textContent())
    .toBe('Ben');
  await expect
    .poll(() => page.getByRole('status', { name: 'Warnings' }).textContent())
    .toContain('1 with a blank label, 2 without a valid date for x');
});

test('a crowded beeswarm stands each dot for several rows, inside its height, and says how many', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Request latency' });
  const key = chart.getByRole('list').getByRole('listitem');
  await expect
    .poll(() => key.first().textContent())
    .toMatch(/^Up to \d+ requests per dot$/);
  const dots = chart.getByRole('button');
  const labels = await dots.evaluateAll(all => all.map(dot => dot.ariaLabel));
  // Every row is in some dot, and each dot names its rows' range and group.
  const counts = [];
  for (const label of labels) {
    if (
      /^(GET|POST) \/query: Duration: [\d,]+ ms, (ok|error)$/.test(label ?? '')
    ) {
      counts.push(1);
      continue;
    }
    const match =
      /^(\d+) requests: Duration: [\d,]+ ms( – [\d,]+ ms)?, (ok|error)/.exec(
        label ?? ''
      );
    expect(match, label ?? '').not.toBeNull();
    counts.push(Number(match?.[1]));
  }
  expect(counts.reduce((sum, count) => sum + count, 0)).toBe(597);
  expect(counts).toContain(1);
  expect(await key.first().textContent()).toBe(
    `Up to ${Math.max(...counts)} requests per dot`
  );
  // Axis ticks shorten; readings keep the full number.
  await chart.getByText('1.2K', { exact: true }).waitFor();
  const { dots: placed, height } = await dotsOf(chart);
  expect(overlaps(placed)).toBe(false);
  for (const dot of placed) {
    expect(dot.y - dot.r).toBeGreaterThanOrEqual(0);
    // The axis takes the bottom 24 pixels.
    expect(dot.y + dot.r).toBeLessThanOrEqual(height - 24);
  }
  await dots.first().focus();
  await expect
    .poll(() => page.getByRole('tooltip').textContent())
    .toContain('Grouped to fit');
});

test('a beeswarm skips an invalid first date and keeps every tied team inside the numeric plot', async ({
  page,
}) => {
  await page.goto('/custom-charts');
  const chart = page.getByRole('figure', { name: 'Team scores' });
  const teams = chart.getByRole('button', { name: /Score: 75%/ });
  await expect.poll(() => teams.count()).toBe(50);
  expect(await chart.getByRole('listitem').first().textContent()).toBe(
    'Team 1'
  );
  expect(await chart.getByText('75%', { exact: true }).count()).toBe(1);
  const { dots, height } = await dotsOf(chart);
  expect(dots).toHaveLength(50);
  expect(overlaps(dots)).toBe(false);
  for (const dot of dots) {
    expect(dot.y - dot.r).toBeGreaterThanOrEqual(0);
    expect(dot.y + dot.r).toBeLessThanOrEqual(height - 24);
  }
});
