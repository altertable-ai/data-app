import { localLakehouse } from '@altertable/data-app-bun';
import {
  renderVisualizationHtml,
  type LakehouseResult,
  type VisualizationHtmlOptions,
} from '@altertable/data-app-visualization/html';
import visualizationIndex from '@altertable/data-app-visualization/visualizations/index.schema.json';
import type { Page } from 'playwright';
import { afterAll, beforeAll, expect } from 'vitest';

import { startSqlMock } from '@/tests/fixtures/sql-mock';
import { test, withoutWebGl } from '@/tests/public-api/browser';
import { backgroundOf, readImage } from '@/tests/public-api/chart-image';
import { visualizationQueries } from '@/tests/public-api/fixtures/visualization-queries';

let mock: Awaited<ReturnType<typeof startSqlMock>> | undefined;
beforeAll(async () => {
  mock = await startSqlMock();
}, 120000);
afterAll(async () => {
  await mock?.stop();
});

const visits = {
  columns: [
    { name: 'day', type: 'TIMESTAMP' },
    { name: 'visits', type: 'BIGINT' },
  ],
  rows: [
    ['2026-03-02T00:00:00', 42],
    ['2026-03-03T00:00:00', 56],
    ['2026-03-09T00:00:00', 61],
  ],
};
const spec = {
  type: 'chart',
  x: 'day',
  series: [{ id: 'visits', label: 'Visits', value: 'visits', mark: 'bar' }],
};
const visitors = {
  columns: [{ name: 'country' }, { name: 'visitors' }],
  rows: [
    ['BR', 500],
    ['US', 200],
    ['FR', 50],
  ],
};
const worldMap = {
  type: 'world-map',
  country: 'country',
  value: 'visitors',
  unit: 'visitors',
};

test('SQL results become images', async ({ page }) => {
  const lakehouse = localLakehouse(mock!.environment);
  for (const [name, query] of Object.entries(visualizationQueries)) {
    const result = await lakehouse.queryAll(query.statement, {
      limit: 1000,
      signal: AbortSignal.timeout(20000),
    });
    const png = await render(page, result, query.spec, { scale: 1 });
    const { pixels } = await readImage(page, png);
    const drawn = pixels.filter(pixel => pixel !== 0xffffff);
    expect(drawn.length, name).toBeGreaterThan(pixels.length / 200);
  }
});

test('the SQL examples cover every visualization type', () => {
  const examples = Object.values(visualizationQueries);
  expect(
    new Set(examples.map(({ spec }) => `${spec.type}.schema.json`))
  ).toEqual(new Set(visualizationIndex.oneOf.map(({ $ref }) => $ref)));
});

test('width, scale and theme set the size and colors', async ({ page }) => {
  const standard = await readImage(page, await render(page, visits, spec));
  expect(standard.width).toBe(1600);

  const small = await readImage(
    page,
    await render(page, visits, spec, { width: 480, scale: 1, theme: 'dark' })
  );
  expect(small.width).toBe(480);
  expect(backgroundOf(small.pixels)).toBe(0x151719);
});

test('a title takes room above the visualization and wraps at its width', async ({
  page,
}) => {
  const heights: number[] = [];
  for (const title of [undefined, 'Daily visits', 'Daily visits '.repeat(20)]) {
    const image = await readImage(
      page,
      await render(page, visits, spec, { title, scale: 1 })
    );
    expect(image.width).toBe(800);
    heights.push(image.height);
  }
  const [untitled, titled, wrapped] = heights as [number, number, number];
  expect(titled).toBeGreaterThan(untitled);
  expect(wrapped).toBeGreaterThan(titled);
});

test('timestamps without a zone draw a UTC time axis, in either row format', async ({
  page,
}) => {
  const zonedRecords = visits.rows.map(([day, visits]) => ({
    day: `${day}Z`,
    visits,
  }));
  const [image, zoned, categories] = await Promise.all([
    render(page, visits, spec),
    render(page, { ...visits, rows: zonedRecords }, spec),
    render(page, visits, { ...spec, categorical: true }),
  ]);
  expect(image.equals(zoned)).toBe(true);
  expect(image.equals(categories)).toBe(false);
});

test('the latest values read beside their lines, clear of each other and the peak', async ({
  page,
}) => {
  const revenue = [1000, 1600, 1100, 1900, 1400, 2370, 1960];
  const rows = revenue.map((value, index) => ({
    day: `2026-11-0${index + 1}`,
    revenue: value,
    target: value + 30,
  }));
  const columns = ['day', 'revenue', 'target'].map(name => ({ name }));
  const series = [
    { id: 'r', label: 'Revenue', value: 'revenue', callouts: ['max', 'last'] },
    { id: 't', label: 'Target', value: 'target', callouts: ['last'] },
  ];
  async function draw(references?: { value: number; label: string }[]) {
    await page.goto('about:blank');
    await page.setContent(
      renderVisualizationHtml(
        { columns, rows },
        { type: 'chart', x: 'day', series, ...(references && { references }) }
      )
    );
    await page.waitForFunction('window.__altertableScreenshotReady');
  }
  async function box(text: string) {
    return (await page.getByText(text, { exact: true }).boundingBox())!;
  }
  await draw();
  const [peak, latest, target] = [
    await box('2.37K'),
    await box('1.96K'),
    await box('1.99K'),
  ];
  expect(latest.x).toBeGreaterThan(peak.x + peak.width);
  // A line of text apart, though their points are closer.
  expect(latest.y - target.y).toBeGreaterThanOrEqual(16);
  // The scale ends just past the peak instead of at an empty 3k.
  expect(await page.getByText('2K', { exact: true }).count()).toBe(1);
  expect(await page.getByText('3K', { exact: true }).count()).toBe(0);
  // A reference above the data keeps its place on the scale.
  await draw([{ value: 2900, label: 'Goal' }]);
  expect(await page.getByText('Goal', { exact: true }).count()).toBe(1);
  expect(await page.getByText('3K', { exact: true }).count()).toBe(1);
  // One far above it stretches the scale instead of disappearing.
  await draw([{ value: 5000, label: 'Goal' }]);
  const goal = await box('Goal');
  expect(goal.y).toBeLessThan((await box('2.37K')).y);
});

test('a world map is painted once ready, without its controls', async ({
  page,
}) => {
  const image = await readImage(
    page,
    await render(page, visitors, { ...worldMap, inView: 'BR' }, { scale: 1 })
  );
  // Where places draw, as fractions of the 512px map beside its list.
  function colorAt(x: number, y: number) {
    const column = 16 + Math.round(512 * x);
    const row = 16 + Math.round(260 * y);
    const pixel = image.pixels[row * image.width + column]!;
    return { red: pixel >> 16, blue: pixel & 0xff };
  }
  expect(image).toMatchObject({ width: 800, height: 292 });
  // The bars of the list that stands in for the map are far paler.
  const brazil = colorAt(0.345, 0.646);
  expect(brazil.blue - brazil.red).toBeGreaterThan(60);
  const russia = colorAt(0.75, 0.2);
  expect(russia.red).toBeLessThan(220);
  expect(russia.blue - russia.red).toBeLessThan(20);

  await page.setContent(renderVisualizationHtml(visitors, worldMap));
  await page.waitForFunction('window.__altertableScreenshotReady');
  await page.getByRole('figure', { name: 'Visualization' }).waitFor();
  expect(await page.getByRole('group', { name: 'Zoom' }).count()).toBe(0);
});

test('a world map draws as a globe, and with night where it is night', async ({
  page,
}) => {
  const night = { ...worldMap, daylightAt: '2026-06-21T12:00:00' };
  const [flat, globe, dark, zoned] = await Promise.all([
    render(page, visitors, worldMap),
    render(page, visitors, { ...worldMap, projection: 'globe' }),
    render(page, visitors, night),
    render(page, visitors, { ...night, daylightAt: '2026-06-21T14:00+02:00' }),
  ]);
  expect(globe.equals(flat)).toBe(false);
  expect(dark.equals(flat)).toBe(false);
  expect(zoned.equals(dark)).toBe(true);
});

async function open(page: Page, rows: unknown[][], spec: object, width = 800) {
  await page.goto('about:blank');
  await page.setContent(
    renderVisualizationHtml({ ...visitors, rows }, spec, { width })
  );
  await page.waitForFunction('window.__altertableScreenshotReady');
  return page.getByRole('figure', { name: 'Visualization' });
}

test('a world map lists what pointing at it would tell', async ({ page }) => {
  const codes = ['US', 'UK', 'EL', 'RE', 'GI', 'JP', 'IN', 'BR', 'AU', 'CA'];
  const rows: unknown[][] = codes.map((code, index) => [code, 100 - index]);
  rows.push(['XX', 25], [null, 20]);
  for (const width of [800, 320]) {
    const map = await open(page, rows, worldMap, width);
    await map.getByText('1,000 visitors', { exact: true }).waitFor();
    expect(await map.getByRole('listitem').allTextContents()).toEqual([
      'United States, 10%, 100',
      'United Kingdom, 9.9%, 99',
      'Greece, 9.8%, 98',
      'Réunion, 9.7%, 97',
      'Gibraltar, 9.6%, 96',
    ]);
    await map.getByText('5 others', { exact: true }).waitFor();
    await map.getByText('Unknown location', { exact: true }).waitFor();
    await map.getByText('4.5%', { exact: true }).waitFor();
    const drawing = (await map.locator('canvas').first().boundingBox())!;
    const list = (await map.getByRole('list').boundingBox())!;
    if (width === 800)
      expect(list.x).toBeGreaterThan(drawing.x + drawing.width);
    else expect(list.y).toBeGreaterThan(drawing.y + drawing.height);
  }
  const short = await open(page, rows, { ...worldMap, height: 120 });
  expect(await short.getByRole('listitem').count()).toBe(0);
});

test('a world map says when its daylight is', async ({ page }) => {
  const daylightAt = '2026-06-21T14:00:00Z';
  const map = await open(page, visitors.rows, { ...worldMap, daylightAt });
  await map.getByText('Daylight at Jun 21, 14:00 UTC').waitFor();
});

test('a flat world map shows the part of the world that has values', async ({
  page,
}) => {
  const rows = [
    ['FR', 50],
    ['DE', 40],
    ['US', 0],
  ];
  async function draw(spec: object) {
    const map = await open(page, rows, spec);
    return map.locator('canvas').first().screenshot();
  }
  const near = await readImage(page, await draw(worldMap));
  const world = await readImage(
    page,
    await draw({ ...worldMap, inView: 'FR' })
  );
  function ink({ pixels }: typeof near) {
    return pixels.filter(pixel => (pixel & 0xff) - (pixel >> 16) > 60).length;
  }
  expect(ink(near)).toBeGreaterThan(ink(world) * 1.5);
});

test('without WebGL, a world map becomes a list of every country', async ({
  page,
}) => {
  await withoutWebGl(page);
  await page.goto('about:blank');
  await page.setContent(renderVisualizationHtml(visitors, worldMap));
  await page.waitForFunction('window.__altertableScreenshotReady');
  expect(await page.getByRole('listitem').allTextContents()).toEqual([
    'Brazil, 66.7%, 500',
    'United States, 26.7%, 200',
    'France, 6.7%, 50',
  ]);
});

test('content that cannot shrink widens the image', async ({ page }) => {
  const path = Array.from({ length: 12 }, (_, step) => `Page ${step + 1}`);
  const png = await render(
    page,
    {
      columns: [{ name: 'path' }, { name: 'users' }],
      rows: [{ path, users: 20 }],
    },
    { type: 'journey', path: 'path', count: 'users', unit: 'users' },
    { scale: 1 }
  );
  expect((await readImage(page, png)).width).toBeGreaterThan(1600);
});

test('a journey with many events stays compact, names them in full and has no controls', async ({
  page,
}) => {
  const longName = 'Watch Demo Button Clicked Twice';
  const rows = Array.from({ length: 20 }, (_, index) => ({
    path: [`Page ${index}`, index ? `Next ${index}` : longName, 'Done'],
    users: 40 - index,
  }));
  await page.setContent(
    renderVisualizationHtml(
      { columns: [{ name: 'path' }, { name: 'users' }], rows },
      { type: 'journey', path: 'path', count: 'users', unit: 'users' }
    )
  );
  await page.waitForFunction('window.__altertableScreenshotReady');
  expect(await page.getByText('14 other events').count()).toBe(2);
  expect(await page.getByText('Show more events').count()).toBe(0);
  const journey = page.getByRole('figure', { name: 'Visualization' });
  expect((await journey.boundingBox())!.height).toBeLessThan(900);
  const name = page.getByText(longName, { exact: true });
  expect(
    await name.evaluate(
      element =>
        element.scrollWidth <= element.clientWidth &&
        element.scrollHeight <= element.clientHeight
    )
  ).toBe(true);
});

test('table totals stay below the rows in a small viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1, height: 1 });
  await page.setContent(
    renderVisualizationHtml(visits, {
      type: 'table',
      id: 'day',
      columns: [
        { id: 'day', label: 'Day', type: 'datetime', value: 'day' },
        {
          id: 'visits',
          label: 'Visits',
          type: 'number',
          value: 'visits',
          total: 'sum',
        },
      ],
    })
  );
  // Timestamps without a zone show as times too, instead of missing.
  await page.getByText('Mar 2, 2026').waitFor();
  const last = await page.getByText('61', { exact: true }).boundingBox();
  const total = await page.getByText('Total', { exact: true }).boundingBox();
  expect(total!.y).toBeGreaterThan(last!.y);
});

test('row text cannot break out of the page data', async ({ page }) => {
  const label = '</script><h2>Injected</h2>$&';
  const html = renderVisualizationHtml(
    {
      columns: [{ name: 'page' }, { name: 'views' }],
      rows: [[label, 3]],
    },
    { type: 'ranked-list', id: 'page', label: 'page', value: 'views' }
  );
  await page.setContent(html);
  await expect.poll(() => page.getByText(label).count()).toBeGreaterThan(0);
  expect(await page.locator('h2').count()).toBe(0);
});

test('a page that crashes reports the error and ends the wait', async ({
  page,
}) => {
  const html = renderVisualizationHtml(visits, spec);
  const crash = page.waitForEvent('pageerror');
  await page.setContent(html.replace('"rows":', '"lost":'));
  expect((await crash).message).toBeTruthy();
  await page.waitForFunction('window.__altertableScreenshotReady');
});

test('a result that cannot be drawn throws', () => {
  expect(() => renderVisualizationHtml({ ...visits, rows: [] }, spec)).toThrow(
    'The query returned no rows to draw.'
  );
  expect(() =>
    renderVisualizationHtml(visits, { ...spec, x: 'month' })
  ).toThrow('column named "month"');
  expect(() => renderVisualizationHtml(visits, spec, { width: 20 })).toThrow(
    'Page width 20 leaves no room to draw.'
  );
});

/** Captures as Gotenberg does: the full page, from a viewport smaller than the content. */
async function render(
  page: Page,
  result: LakehouseResult,
  spec: unknown,
  { scale = 2, ...options }: VisualizationHtmlOptions & { scale?: number } = {}
) {
  const capture = await page
    .context()
    .browser()!
    .newPage({
      deviceScaleFactor: scale,
      viewport: { width: 1, height: 1 },
    });
  try {
    await capture.setContent(renderVisualizationHtml(result, spec, options));
    await capture.waitForFunction('window.__altertableScreenshotReady');
    return await capture.screenshot({ fullPage: true });
  } finally {
    await capture.close();
  }
}
