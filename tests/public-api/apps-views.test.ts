import { expect } from 'vitest';

import { isChromium, test } from '@/tests/public-api/browser';

test('primary and independent sections retain their own displayed input and inspection evidence', async ({
  page,
}) => {
  await page.goto('/declared-app');
  await page
    .getByRole('button', { name: 'Resolve alpha 1', exact: true })
    .click();
  await page.getByRole('button', { name: 'Resolve beta', exact: true }).click();
  await expect
    .poll(() =>
      page
        .getByRole('status', { name: 'Beta result', exact: true })
        .filter({ visible: true })
        .textContent()
    )
    .toBe('1');
  await page.getByRole('searchbox', { name: 'Version', exact: true }).fill('2');
  await page
    .getByRole('searchbox', { name: 'Version', exact: true })
    .press('Enter');
  await page.getByRole('button', { name: 'Show primary', exact: true }).click();
  await expect
    .poll(() =>
      page
        .getByRole('status', { name: 'Alpha result', exact: true })
        .filter({ visible: true })
        .textContent()
    )
    .toBe('1 for 1');
  await page.getByRole('button', { name: 'Explore Beta', exact: true }).click();
  const inspection = page.getByRole('dialog');
  await expect
    .poll(() => inspection.textContent())
    .toContain('Only the beta section owns this glossary entry.');
  await inspection.getByRole('tab', { name: 'Queries', exact: true }).click();
  await expect.poll(() => inspection.textContent()).toContain('SELECT beta');
  await expect
    .poll(() => inspection.textContent())
    .not.toContain('SELECT alpha');
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: 'Resolve alpha 2', exact: true })
    .click();
  await expect
    .poll(() =>
      page
        .getByRole('status', { name: 'Alpha result', exact: true })
        .filter({ visible: true })
        .textContent()
    )
    .toBe('2 for 2');
});

test('a bound visualization retains its selected view and displayed data while refreshing', async ({
  page,
}) => {
  await page.goto('/declared-app');
  await page.getByRole('button', { name: 'Show primary', exact: true }).click();
  await page
    .getByRole('button', { name: 'Resolve alpha 1', exact: true })
    .click();
  await expect
    .poll(() =>
      page
        .getByRole('status', {
          name: 'Alpha visualization result',
          exact: true,
        })
        .filter({ visible: true })
        .textContent()
    )
    .toBe('1');
  await page.getByRole('tab', { name: 'Doubled', exact: true }).click();
  await expect
    .poll(() =>
      page
        .getByRole('status', {
          name: 'Alpha visualization result',
          exact: true,
        })
        .filter({ visible: true })
        .textContent()
    )
    .toBe('2');
  await page.getByRole('searchbox', { name: 'Version', exact: true }).fill('2');
  await page
    .getByRole('searchbox', { name: 'Version', exact: true })
    .press('Enter');
  await expect
    .poll(() =>
      page
        .getByRole('status', {
          name: 'Alpha visualization result',
          exact: true,
        })
        .filter({ visible: true })
        .textContent()
    )
    .toBe('2');
  await page
    .getByRole('button', { name: 'Resolve alpha 2', exact: true })
    .click();
  await expect
    .poll(() =>
      page
        .getByRole('status', {
          name: 'Alpha visualization result',
          exact: true,
        })
        .filter({ visible: true })
        .textContent()
    )
    .toBe('4');
});

test('repeated public widgets share one inspection sheet and controlled inspection follows its owner', async ({
  page,
}) => {
  await page.goto('/inspection-app?controlled');
  await page
    .getByRole('button', { name: /^Explore Summary( [\d,.]+[KMB]?)?$/ })
    .click();
  await expect.poll(() => page.getByRole('dialog').count()).toBe(1);
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: 'Explore Repeated count', exact: true })
    .click();
  await expect.poll(() => page.getByRole('dialog').count()).toBe(1);
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: 'Controlled inspection', exact: true })
    .click();
  const requests = page.getByRole('status', {
    name: 'Inspection requests',
    exact: true,
  });
  await expect.poll(() => requests.textContent()).toBe('[true]');
  expect(await page.getByRole('dialog').count()).toBe(0);
  await page.getByRole('button', { name: 'Accept open', exact: true }).click();
  await expect
    .poll(() =>
      page
        .getByRole('dialog')
        .getByRole('heading', { name: 'Controlled', exact: true })
        .isVisible()
    )
    .toBe(true);
  await page.getByRole('button', { name: 'Close panel', exact: true }).click();
  await expect.poll(() => requests.textContent()).toBe('[true,false]');
  expect(await page.getByRole('dialog').count()).toBe(1);
  await page.getByRole('button', { name: 'Accept close', exact: true }).click();
  await expect.poll(() => page.getByRole('dialog').count()).toBe(0);
});

test('calendar and dimension controls preserve comparisons, measured zero, and URL state', async ({
  page,
}) => {
  await page.goto('/time-app');
  await expect
    .poll(() =>
      page
        .getByRole('main')
        .getByText(/^Displayed period: Mar 4–6, 2026 UTC/)
        .isVisible()
    )
    .toBe(true);
  await page.getByRole('combobox', { name: 'Date range' }).click();
  await page
    .getByRole('option', { name: /Compare with previous period/ })
    .click();
  await expect.poll(() => page.url()).toContain('compare=previous');
  await page.getByRole('button', { name: 'Region All', exact: true }).click();
  await page.getByRole('option', { name: 'Europe', exact: true }).click();
  await expect
    .poll(() =>
      page
        .getByRole('status', { name: 'Measured events', exact: true })
        .filter({ hasText: 'Measured events: 0' })
        .isVisible()
    )
    .toBe(true);
  await expect
    .poll(() =>
      page
        .getByRole('main')
        .getByText(/^Displayed period: Mar 4–6, 2026 UTC/)
        .isVisible()
    )
    .toBe(true);
  const selected = page.url();
  await page.reload();
  await expect
    .poll(() =>
      page
        .getByRole('button', { name: 'Region Europe', exact: true })
        .isVisible()
    )
    .toBe(true);
  await expect.poll(() => page.url()).toBe(selected);
  await page.goto('/time-app?start=invalid&end=invalid&region=forged');
  await expect
    .poll(() =>
      page
        .getByRole('main')
        .getByText(/^Displayed period: Mar 4–6, 2026 UTC/)
        .isVisible()
    )
    .toBe(true);
});

test('the unified picker sends calendar selections as exclusive-end datetime parameters', async ({
  page,
}) => {
  await page.goto('/time-app');
  const picker = page.getByRole('combobox', { name: 'Date range' });
  await picker.click();
  await page.getByRole('option', { name: 'Latest 7 available days' }).click();
  await expect
    .poll(() => JSON.parse(new URL(page.url()).searchParams.get('period')!))
    .toEqual({
      from: '2026-03-25T00:00:00.000Z',
      to: '2026-04-01T00:00:00.000Z',
    });
  await expect.poll(() => picker.inputValue()).toBe('Latest 7 available days');
  await picker.click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  const calendar = page.getByRole('dialog', { name: 'Date range calendar' });
  await calendar
    .getByRole('gridcell', { name: 'Tuesday, March 10, 2026' })
    .click();
  await calendar
    .getByRole('gridcell', { name: 'Thursday, March 12, 2026' })
    .click();
  await calendar.getByRole('button', { name: 'Apply' }).click();
  const range = JSON.parse(new URL(page.url()).searchParams.get('period')!);
  expect(range.from).toBe('2026-03-10T00:00:00.000Z');
  expect(range.to).toBe('2026-03-13T00:00:00.000Z');
  await expect
    .poll(() =>
      page.getByText(/^Displayed period: Mar 10–12, 2026 UTC/).isVisible()
    )
    .toBe(true);
});

test('separate data clients isolate their results and facet choices when an app switches clients', async ({
  page,
}) => {
  await page.goto('/clients');
  const selected = page.getByRole('region', {
    name: 'Selected client',
    exact: true,
  });
  const independent = page.getByRole('region', {
    name: 'Independent client',
    exact: true,
  });
  await page.getByRole('button', { name: 'Resolve A', exact: true }).click();
  await expect
    .poll(() =>
      selected
        .getByRole('status', { name: 'A count', exact: true })
        .filter({ hasText: 'A: 11' })
        .isVisible()
    )
    .toBe(true);
  await expect
    .poll(() =>
      independent.getByRole('status', { name: 'A count', exact: true }).count()
    )
    .toBe(0);
  await page.getByRole('button', { name: 'Category All', exact: true }).click();
  await expect
    .poll(() =>
      page.getByRole('option', { name: 'A category', exact: true }).isVisible()
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.getByRole('option', { name: 'B category', exact: true }).count()
    )
    .toBe(0);
  await page
    .getByRole('searchbox', { name: 'Search category values', exact: true })
    .press('Escape');
  await page.keyboard.press('Escape');
  await expect
    .poll(() =>
      page
        .getByRole('dialog', { name: 'Category options', exact: true })
        .count()
    )
    .toBe(0);
  await page
    .getByRole('button', { name: 'Switch client', exact: true })
    .click();
  await expect
    .poll(() =>
      selected.getByRole('status', { name: 'A count', exact: true }).count()
    )
    .toBe(0);
  await page.getByRole('button', { name: 'Resolve B', exact: true }).click();
  await expect
    .poll(() =>
      selected
        .getByRole('status', { name: 'B count', exact: true })
        .filter({ hasText: 'B: 22' })
        .isVisible()
    )
    .toBe(true);
  await expect
    .poll(() =>
      independent
        .getByRole('status', { name: 'B count', exact: true })
        .filter({ hasText: 'B: 22' })
        .isVisible()
    )
    .toBe(true);
  await page.getByRole('button', { name: 'Category All', exact: true }).click();
  await expect
    .poll(() =>
      page.getByRole('option', { name: 'B category', exact: true }).isVisible()
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.getByRole('option', { name: 'A category', exact: true }).count()
    )
    .toBe(0);
});

for (const [binding, message] of [
  ['dataset', 'A binding requires the displayed source from its own view.'],
  ['metric', 'A binding requires the displayed source from its own view.'],
  [
    'export',
    'A toolbar dataset must belong to the app view or one of its summary views.',
  ],
  [
    'story-view',
    'A story finding must belong to the app view or one of its summary views.',
  ],
  [
    'story-dataset',
    'Finding evidence must be a metric or dataset from the same view.',
  ],
  [
    'story-metric',
    'Finding evidence must be a metric or dataset from the same view.',
  ],
] as const) {
  test(`a report rejects another same-shaped view's ${binding} binding`, async ({
    page,
  }) => {
    await page.goto(`/ownership?binding=${binding}`);
    await expect
      .poll(() => page.getByRole('alert').textContent())
      .toContain(message);
    expect(
      await page
        .getByRole('button', { name: 'Present story', exact: true })
        .count()
    ).toBe(binding === 'dataset' || binding === 'metric' ? 1 : 0);
    expect(
      await page
        .getByRole('button', { name: 'Export CSV', exact: true })
        .count()
    ).toBe(binding === 'dataset' || binding === 'metric' ? 1 : 0);
  });
}

test('unchecked metric comparisons require a date binding at runtime', async ({
  page,
}) => {
  await page.goto('/ownership?binding=comparison');
  await expect
    .poll(() => page.getByRole('alert').textContent())
    .toContain('Metric comparisons require a view date binding.');
});

test('a story skips hidden findings', async ({ page }) => {
  await page.goto('/ownership?findings=3&hidden=second');
  await page
    .getByRole('button', { name: 'Present story', exact: true })
    .click();
  const story = page.getByRole('dialog');
  await expect
    .poll(() => story.getByLabel('Finding 1 of 2', { exact: true }).isVisible())
    .toBe(true);
  await story.getByRole('button', { name: 'Next step', exact: true }).click();
  await expect
    .poll(() =>
      story.getByRole('heading', { name: 'Measured count 3' }).isVisible()
    )
    .toBe(true);
});

for (const [name, search] of [
  ['no findings', 'findings=0'],
  ['only hidden findings', 'findings=2&hidden=all'],
]) {
  test(`a story with ${name} disables its action`, async ({ page }) => {
    await page.goto(`/ownership?${search}`);
    await expect
      .poll(() => page.getByRole('row', { name: '7', exact: true }).isVisible())
      .toBe(true);
    expect(
      await page
        .getByRole('button', { name: 'Present story', exact: true })
        .isDisabled()
    ).toBe(true);
  });
}

test('a long story keeps its navigation on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/ownership?findings=12');
  await page
    .getByRole('button', { name: 'Present story', exact: true })
    .click();
  const story = page.getByRole('dialog');
  const nav = story.getByRole('navigation', { name: 'Story findings' });
  const last = nav.getByRole('button', {
    name: 'Finding 12: Measured count 12',
  });
  await last.click();
  await expect
    .poll(() =>
      story.getByLabel('Finding 12 of 12', { exact: true }).isVisible()
    )
    .toBe(true);
  expect((await last.boundingBox())?.width).toBeGreaterThanOrEqual(24);
  expect(
    await nav.evaluate(element => element.scrollWidth <= element.clientWidth)
  ).toBe(true);
});

test('a story rejects duplicate IDs, even on hidden findings', async ({
  page,
}) => {
  await page.goto('/ownership?findings=2&hidden=second&binding=story-id');
  await expect
    .poll(() => page.getByRole('alert').textContent())
    .toContain('Story finding IDs must be nonempty and unique: count.');
});

test('a report can display, export and present bindings from its own view', async ({
  page,
}) => {
  await page.goto('/ownership');
  await expect
    .poll(() => page.getByRole('row', { name: '7', exact: true }).isVisible())
    .toBe(true);
  await expect
    .poll(() =>
      page.getByRole('region', { name: 'Count', exact: true }).textContent()
    )
    .toContain('7');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);
  await page
    .getByRole('button', { name: 'Present story', exact: true })
    .click();
  await expect
    .poll(() =>
      page
        .getByRole('dialog')
        .getByRole('heading', { name: 'Measured count 1', exact: true })
        .isVisible()
    )
    .toBe(true);
  expect(await page.getByRole('alert').count()).toBe(0);
});

test('a phone reader can select filters, compare periods and inspect results by touch', async ({
  mobilePage: page,
}) => {
  await page.goto('/time-app');
  await page.getByRole('button', { name: 'Region All', exact: true }).tap();
  await page.getByRole('option', { name: 'Europe', exact: true }).tap();
  await expect
    .poll(() =>
      page
        .getByRole('status', { name: 'Measured events', exact: true })
        .textContent()
    )
    .toBe('Measured events: 0');
  await page.getByRole('combobox', { name: 'Date range' }).tap();
  await page
    .getByRole('option', { name: /Compare with previous period/ })
    .tap();
  await expect.poll(() => page.url()).toContain('compare=previous');
  await page.touchscreen.tap(8, 8);
  await expect.poll(() => page.getByRole('dialog').count()).toBe(0);
  await page.getByRole('button', { name: 'Explore Events', exact: true }).tap();
  await expect
    .poll(() =>
      page.getByRole('dialog', { name: 'Events', exact: true }).isVisible()
    )
    .toBe(true);
  await page.getByRole('button', { name: 'Close panel', exact: true }).tap();
  await expect.poll(() => page.getByRole('dialog').count()).toBe(0);
  const selected = page.url();
  await page.reload();
  await expect
    .poll(() =>
      page
        .getByRole('button', { name: 'Region Europe', exact: true })
        .isVisible()
    )
    .toBe(true);
  await expect
    .poll(() =>
      page
        .getByRole('status', { name: 'Measured events', exact: true })
        .textContent()
    )
    .toBe('Measured events: 0');
  expect(page.url()).toBe(selected);
  await page.getByRole('combobox', { name: 'Date range' }).tap();
  expect(
    await page
      .getByRole('option', { name: /Compare with previous period/ })
      .getAttribute('aria-selected')
  ).toBe('true');
});

test('query inspection displays and copies resolved parameters without interpolating SQL', async ({
  page,
}) => {
  // Only Chromium grants automation access to the system clipboard; elsewhere, record writes.
  const realClipboard = isChromium(page);
  if (realClipboard)
    await page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write']);
  else
    await page.addInitScript(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        value: async (value: string) => {
          (window as typeof window & { copiedQuery: string }).copiedQuery =
            value;
        },
      });
    });
  await page.goto('/inspection-app');
  await page
    .getByRole('button', { name: /^Explore Summary( [\d,.]+[KMB]?)?$/ })
    .click();
  const inspection = page.getByRole('dialog');
  await inspection.getByRole('tab', { name: 'Queries', exact: true }).click();
  const params = {
    count: 1,
    label: "a'\n$label",
    enabled: false,
    nullable: null,
  };
  const parameters = inspection.getByLabel('Parameters for counts', {
    exact: true,
  });
  await expect
    .poll(() => parameters.getByRole('term').allTextContents())
    .toEqual(Object.keys(params).map(key => `$${key}`));
  await expect
    .poll(() => parameters.getByRole('definition').allTextContents())
    .toEqual(Object.values(params).map(value => JSON.stringify(value)));
  await expect
    .poll(() => inspection.textContent())
    .toContain('SELECT $count AS count');
  function copied() {
    return realClipboard
      ? page.evaluate(() => navigator.clipboard.readText())
      : page.evaluate(
          () => (window as typeof window & { copiedQuery: string }).copiedQuery
        );
  }
  const query = `-- Parameters: ${JSON.stringify(params)}\nSELECT $count AS count`;
  await inspection.getByRole('figure').hover();
  await inspection
    .getByRole('button', { name: 'Copy SQL for counts', exact: true })
    .click();
  await expect.poll(copied).toBe(query);
  await inspection
    .getByRole('button', { name: 'Copy all', exact: true })
    .click();
  await expect.poll(copied).toBe(`-- counts.sql\n${query};`);
});

test('a widget title uses available header space before wrapping', async ({
  page,
}) => {
  await page.goto('/inspection-app?long-heading');
  const title = 'Show HN vs Ask HN vs Launch HN';
  const heading = page.getByRole('heading', { name: title, exact: true });
  await expect.poll(() => heading.isVisible()).toBe(true);
  function lines() {
    // Count the distinct rendered line positions of the title's text.
    return heading.evaluate(element => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const tops = new Set<number>();
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement?.closest('.altertable-sr-only')) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects())
          if (rect.width > 0) tops.add(Math.round(rect.top));
      }
      return tops.size;
    });
  }
  expect(await lines()).toBe(1);
  await page.setViewportSize({ width: 320, height: 760 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '20px';
  });
  expect(await lines()).toBeGreaterThan(1);
  expect(
    await heading.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return (
        bounds.left >= 0 &&
        bounds.right <= window.innerWidth &&
        element.scrollWidth <= element.clientWidth
      );
    })
  ).toBe(true);
  await page
    .getByRole('button', { name: `Explore ${title}`, exact: true })
    .click();
  await expect
    .poll(() =>
      page.getByRole('dialog', { name: title, exact: true }).isVisible()
    )
    .toBe(true);
});

test('query parameters remain readable within a phone-width inspection sheet', async ({
  mobilePage,
}) => {
  await mobilePage.setViewportSize({ width: 320, height: 760 });
  await mobilePage.emulateMedia({ reducedMotion: 'reduce' });
  await mobilePage.goto('/inspection-app?long-parameter');
  await mobilePage
    .getByRole('button', { name: /^Explore Summary( [\d,.]+[KMB]?)?$/ })
    .click();
  const inspection = mobilePage.getByRole('dialog');
  await inspection.getByRole('tab', { name: 'Queries', exact: true }).click();
  const parameters = inspection.getByLabel('Parameters for counts', {
    exact: true,
  });
  await expect
    .poll(() => parameters.getByRole('definition').nth(1).textContent())
    .toBe(JSON.stringify('Long parameter value '.repeat(10)));
  expect(
    await parameters.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return (
        bounds.left >= 0 &&
        bounds.right <= window.innerWidth &&
        element.scrollWidth <= element.clientWidth
      );
    })
  ).toBe(true);
});

test('facet contexts resolve declared variables and refresh options when dependencies change', async ({
  page,
}) => {
  await page.goto('/clients?search=initial');
  const search = page.getByRole('combobox', {
    name: 'Search categories',
    exact: true,
  });
  await expect.poll(() => search.inputValue()).toBe('initial');
  const category = page.getByRole('button', {
    name: 'Category All',
    exact: true,
  });
  await category.click();
  await expect
    .poll(() =>
      page
        .getByRole('option', { name: 'A category initial', exact: true })
        .isVisible()
    )
    .toBe(true);
  await page.keyboard.press('Escape');
  await search.fill('updated');
  await search.press('Enter');
  // The search may suggest the matching category; leave it to reach the filter.
  await search.evaluate(element => element.blur());
  await category.click();
  await expect
    .poll(() =>
      page
        .getByRole('option', { name: 'A category updated', exact: true })
        .isVisible()
    )
    .toBe(true);
});

test('loading labels wait for long requests and preserve widget and action positions', async ({
  page,
}) => {
  // Start the fake clock behind now, so a slow machine cannot pass the pause.
  const now = new Date();
  await page.clock.install({ time: now.getTime() - 60_000 });
  await page.clock.pauseAt(now);
  await page.goto('/loading');
  const toolbar = page.getByRole('group', {
    name: 'Page actions',
    exact: true,
  });
  const independent = page.getByRole('region', {
    name: 'Independent section',
    exact: true,
  });
  await expect
    .poll(() =>
      independent.locator('[aria-busy]').first().getAttribute('aria-busy')
    )
    .toBe('true');
  const widget = independent.getByRole('region', {
    name: 'Secondary results',
    exact: true,
  });
  const label = widget.getByText('Loading', { exact: true });
  const refresh = toolbar.getByRole('button', {
    name: 'Cancel refresh',
    exact: true,
  });
  await expect.poll(() => refresh.isVisible()).toBe(true);
  const initialWidget = await widget.boundingBox();
  const table = independent.getByRole('region', {
    name: 'Secondary table',
    exact: true,
  });
  const initialTable = await table.boundingBox();
  expect(await table.getByRole('row', { includeHidden: true }).count()).toBe(2);
  const totals = independent.getByRole('region', {
    name: 'Secondary totals',
    exact: true,
  });
  const initialTotals = await totals.boundingBox();
  const initialRefresh = await refresh.boundingBox();
  await page.clock.runFor(1999);
  expect(await label.count()).toBe(0);
  expect(
    await toolbar.getByText('Loading data', { exact: true }).isVisible()
  ).toBe(false);
  expect(await widget.boundingBox()).toEqual(initialWidget);
  await page.clock.runFor(1);
  await expect.poll(() => label.isVisible()).toBe(true);
  expect(
    await toolbar.getByText('Loading data', { exact: true }).isVisible()
  ).toBe(true);
  expect(await widget.boundingBox()).toEqual(initialWidget);
  expect(await refresh.boundingBox()).toEqual(initialRefresh);
  const tableLabel = await table
    .getByText('Loading', { exact: true })
    .boundingBox();
  const placeholderRow = await table
    .getByRole('row', { includeHidden: true })
    .last()
    .boundingBox();
  expect(
    Math.abs(
      tableLabel!.y +
        tableLabel!.height / 2 -
        placeholderRow!.y -
        placeholderRow!.height / 2
    )
  ).toBeLessThan(1);

  expect(await independent.getByRole('progressbar').count()).toBe(0);
  expect(await toolbar.getByText(/\d+%/).count()).toBe(0);
  await page
    .getByRole('button', { name: 'Resolve primary', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Resolve secondary', exact: true })
    .click();
  await page.clock.runFor(50);
  const result = independent.getByRole('status', {
    name: 'secondary count',
    exact: true,
  });
  await expect.poll(() => result.isVisible()).toBe(true);
  expect(await independent.locator('[aria-busy="true"]').count()).toBe(0);
  expect(await label.count()).toBe(0);
  expect(await widget.boundingBox()).toEqual(initialWidget);
  expect(await totals.boundingBox()).toEqual(initialTotals);
  expect(await table.boundingBox()).toEqual(initialTable);
  const readyPosition = await result.boundingBox();
  const readyRefresh = await toolbar
    .getByRole('button', { name: 'Refresh data', exact: true })
    .boundingBox();

  await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('a');
  await page
    .getByRole('searchbox', { name: 'Search', exact: true })
    .press('Enter');
  // Wait for the update to render, still hidden, before advancing the clock.
  await expect
    .poll(() => toolbar.getByText('Updating data', { exact: true }).count())
    .toBe(1);
  await page.clock.runFor(500);
  await expect
    .poll(() => new URL(page.url()).searchParams.get('search'))
    .toBe('a');
  expect(
    await toolbar.getByText('Updating data', { exact: true }).isVisible()
  ).toBe(false);
  await page.clock.runFor(2000);
  await expect
    .poll(() => toolbar.getByText('Updating data', { exact: true }).isVisible())
    .toBe(true);
  expect(await result.boundingBox()).toEqual(readyPosition);
  expect(await totals.boundingBox()).toEqual(initialTotals);
  expect(await table.boundingBox()).toEqual(initialTable);
  expect(await refresh.boundingBox()).toEqual(readyRefresh);
  expect(await independent.getByText(/\d+%/).count()).toBe(0);
  expect(
    await independent.getByText('Refreshing', { exact: true }).count()
  ).toBe(3);
  expect(await page.getByText('Updating…', { exact: true }).count()).toBe(0);
  await page
    .getByRole('button', { name: 'Resolve secondary', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Resolve primary', exact: true })
    .click();
  await page.clock.runFor(50);
  await expect
    .poll(() => toolbar.getByText('Updating data', { exact: true }).isVisible())
    .toBe(false);
  expect(await result.boundingBox()).toEqual(readyPosition);
  expect(await totals.boundingBox()).toEqual(initialTotals);
  expect(await table.boundingBox()).toEqual(initialTable);

  // A new short request must not inherit the preceding request's elapsed delay.
  await toolbar
    .getByRole('button', { name: 'Refresh data', exact: true })
    .click();
  await page.clock.runFor(500);
  expect(
    await toolbar.getByText('Updating data', { exact: true }).isVisible()
  ).toBe(false);
  await page
    .getByRole('button', { name: 'Resolve primary', exact: true })
    .click();
  await page.clock.runFor(2000);
  expect(
    await toolbar.getByText('Updating data', { exact: true }).isVisible()
  ).toBe(false);
});

test('public shimmer text exposes one readable copy and respects reduced motion', async ({
  page,
}) => {
  await page.goto('/loading');
  const preview = page.getByRole('status', {
    name: 'Shimmer preview',
    exact: true,
  });
  await expect.poll(() => preview.textContent()).toBe('Preparing results');
  await expect
    .poll(() =>
      preview.evaluate(
        element => element.getAnimations({ subtree: true }).length
      )
    )
    .toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect
    .poll(() =>
      preview.evaluate(
        element => element.getAnimations({ subtree: true }).length
      )
    )
    .toBe(0);
  expect(await preview.textContent()).toBe('Preparing results');
});
