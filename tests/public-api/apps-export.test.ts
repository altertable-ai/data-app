import { unzipSync, strFromU8 } from 'fflate';
import type { Download } from 'playwright';
import { describe, expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

describe('export', () => {
  async function bytes(download: Download) {
    const chunks: Buffer[] = [];
    for await (const chunk of await download.createReadStream())
      chunks.push(chunk);
    return Buffer.concat(chunks);
  }

  async function contents(download: Download) {
    return (await bytes(download)).toString('utf8');
  }

  test('export-only datasets stay unread until their CSV is downloaded', async ({
    page,
  }) => {
    await page.goto('/search-catalog?export-probe');
    const reads = page.getByLabel('Export reads');
    const button = page.getByRole('button', { name: 'Export', exact: true });
    await button.click();
    expect(await reads.textContent()).toBe('0');
    let downloaded = page.waitForEvent('download');
    await page
      .getByRole('menuitem', { name: 'Export Projects CSV', exact: true })
      .click();
    expect(await contents(await downloaded)).toContain('Alpha');
    expect(await reads.textContent()).toBe('0');
    await button.click();
    downloaded = page.waitForEvent('download');
    await page
      .getByRole('menuitem', { name: 'Export People CSV', exact: true })
      .click();
    expect(await contents(await downloaded)).toBe(
      '\uFEFFName\r\nAlice\r\nAmira\r\nBob\r\n'
    );
    expect(await reads.textContent()).toBe('3');
    await button.click();
    downloaded = page.waitForEvent('download');
    await page
      .getByRole('menuitem', { name: 'Export People CSV', exact: true })
      .click();
    await downloaded;
    expect(await reads.textContent()).toBe('3');
  });

  test('deferred export conversion failures leave the app usable and can be retried', async ({
    page,
  }) => {
    await page.goto('/search-catalog?export-probe&fail-export');
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await page
      .getByRole('menuitem', { name: 'Export People CSV', exact: true })
      .click();
    await page.getByText('Couldn’t export data.', { exact: true }).waitFor();
    expect(
      await page
        .getByRole('heading', { name: 'Workspace explorer' })
        .isVisible()
    ).toBe(true);
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    expect(await contents(await downloaded)).toContain('Alice');
    await expect
      .poll(() =>
        page.getByText('Couldn’t export data.', { exact: true }).count()
      )
      .toBe(0);
  });

  test('standalone toolbar downloads a UTF-8 CSV with escaped cells', async ({
    page,
  }) => {
    await page.goto('/static');
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV', exact: true }).click();
    const download = await downloaded;
    expect(download.suggestedFilename()).toBe('counts-all-data.csv');
    expect(await contents(download)).toBe(
      '\uFEFFName,Count\r\n"München, ""East""",0\r\n"Two\nlines",\r\n\'=1+1,-10\r\n\' +SUM(A1),false\r\n\'@SUM(A1),true\r\nOmitted,\r\n'
    );
  });

  test('a host exports displayed results through offered actions during updates and failures', async ({
    page,
  }) => {
    let release!: () => void;
    let gate = new Promise<void>(resolve => {
      release = resolve;
    });
    let fail = false;
    await page.route('**/api/query', async route => {
      await gate;
      if (fail)
        await route.fulfill({ status: 503, json: { error: 'Unavailable' } });
      else await route.continue();
    });
    await page.goto('/starter-authoring-features');
    const app = page.frameLocator('iframe');
    const actions = page.getByRole('group', {
      name: 'Host page actions',
      exact: true,
    });
    const exportButton = actions.getByRole('button', {
      name: 'Export CSV',
      exact: true,
    });
    function refreshing() {
      return actions
        .getByRole('button', { name: /refresh/i })
        .getAttribute('aria-busy');
    }
    expect(await app.getByRole('group', { name: 'Page actions' }).count()).toBe(
      0
    );
    await expect.poll(refreshing).toBe('true');
    await expect.poll(() => exportButton.isDisabled()).toBe(true);
    release();
    gate = Promise.resolve();
    await expect
      .poll(() =>
        app
          .getByRole('row', { name: 'Alpha 2,200,000', exact: true })
          .filter({ visible: true })
          .isVisible()
      )
      .toBe(true);
    await expect
      .poll(() => page.locator('iframe').getAttribute('sandbox'))
      .toBe('allow-scripts');

    async function expectExport(filename: string, csv: string) {
      const downloaded = page.waitForEvent('download');
      await exportButton.click();
      const download = await downloaded;
      expect(download.suggestedFilename()).toBe(filename);
      expect(await contents(download)).toBe(csv);
    }

    await expectExport(
      'sample-counts-all-data.csv',
      '\uFEFFGroup,Sample count\r\nAlpha,2200000\r\nBeta,0\r\n'
    );
    gate = new Promise<void>(resolve => {
      release = resolve;
    });
    await app
      .getByRole('searchbox', { name: 'Group', exact: true })
      .fill('Beta');
    await app
      .getByRole('searchbox', { name: 'Group', exact: true })
      .press('Enter');
    await expect.poll(refreshing).toBe('true');
    await expectExport(
      'sample-counts-all-data.csv',
      '\uFEFFGroup,Sample count\r\nAlpha,2200000\r\nBeta,0\r\n'
    );
    release();
    gate = Promise.resolve();
    await expect
      .poll(() =>
        app
          .getByRole('main')
          .getByText('Showing group Beta', { exact: true })
          .isVisible()
      )
      .toBe(true);
    fail = true;
    await app
      .getByRole('searchbox', { name: 'Group', exact: true })
      .fill('Alpha');
    await app
      .getByRole('searchbox', { name: 'Group', exact: true })
      .press('Enter');
    await expect
      .poll(() =>
        app
          .getByRole('alert')
          .filter({
            hasText:
              'Couldn’t refresh. Showing group Beta while group Alpha is unavailable.',
          })
          .isVisible()
      )
      .toBe(true);
    await expectExport(
      'sample-counts-group-beta.csv',
      '\uFEFFGroup,Sample count\r\nBeta,0\r\n'
    );
    fail = false;
    await app
      .getByRole('searchbox', { name: 'Group', exact: true })
      .fill('missing');
    await app
      .getByRole('searchbox', { name: 'Group', exact: true })
      .press('Enter');
    await expect
      .poll(() =>
        app
          .getByRole('main')
          .getByText('No matching groups', { exact: true })
          .isVisible()
      )
      .toBe(true);
    await expect.poll(() => exportButton.isDisabled()).toBe(true);
  });

  test('embedded export failures stay visible and allow retry', async ({
    page,
  }) => {
    await page.goto('/starter-authoring-features?export-error');
    const app = page.frameLocator('iframe');
    const button = page.getByRole('button', {
      name: 'Export CSV',
      exact: true,
    });
    await expect.poll(() => button.isEnabled()).toBe(true);
    await button.click();
    await expect
      .poll(() => app.getByRole('alert').textContent())
      .toBe('Couldn’t export data.Try again');

    await expect.poll(() => button.isEnabled()).toBe(true);
    await page
      .getByRole('button', { name: 'Allow exports', exact: true })
      .click();
    const downloaded = page.waitForEvent('download');
    await app.getByRole('button', { name: 'Try again', exact: true }).click();
    expect((await downloaded).suggestedFilename()).toBe(
      'sample-counts-all-data.csv'
    );
    await expect.poll(() => app.getByRole('alert').count()).toBe(0);
    await expect.poll(() => button.isEnabled()).toBe(true);
  });

  test('multiple datasets export CSVs and a ZIP standalone', async ({
    page,
  }) => {
    await page.goto('/static?multiple-exports');
    const app = page;
    const button = app.getByRole('button', { name: 'Export', exact: true });
    await button.focus();
    await expect
      .poll(() => app.getByRole('tooltip').textContent())
      .toBe('Export data…');
    await button.press('ArrowDown');
    await expect
      .poll(() =>
        app
          .getByRole('menuitem', { name: 'Export Counts CSV', exact: true })
          .evaluate(element => element === element.ownerDocument.activeElement)
      )
      .toBe(true);
    let downloaded = page.waitForEvent('download');
    await app
      .getByRole('menuitem', { name: 'Export Summary CSV', exact: true })
      .click();
    let download = await downloaded;
    expect(download.suggestedFilename()).toBe('Summary.csv');
    expect(await contents(download)).toBe('\uFEFFTotal\r\n0\r\n');
    await button.click();
    downloaded = page.waitForEvent('download');
    await app
      .getByRole('menuitem', { name: 'Export all ZIP', exact: true })
      .click();
    download = await downloaded;
    expect(download.suggestedFilename()).toBe('activity-report-all-data.zip');
    const files = unzipSync(await bytes(download));
    expect(Object.keys(files)).toEqual(['Counts.csv', 'Summary.csv']);
    expect(Array.from(files['Summary.csv']!.slice(0, 3))).toEqual([
      239, 187, 191,
    ]);
    expect(strFromU8(files['Summary.csv']!)).toBe('Total\r\n0\r\n');
    await button.click();
    downloaded = page.waitForEvent('download');
    await app
      .getByRole('menuitem', { name: 'Export all ZIP', exact: true })
      .click();
    expect((await downloaded).suggestedFilename()).toBe(
      'activity-report-all-data.zip'
    );
    await button.click();

    await app.getByRole('menu').press('Escape');
    await expect.poll(() => app.getByRole('menu').count()).toBe(0);
    await expect
      .poll(() =>
        button.evaluate(
          element => element === element.ownerDocument.activeElement
        )
      )
      .toBe(true);
  });

  test('a host exports each offered dataset and a ZIP', async ({ page }) => {
    await page.goto('/bundle-host');
    const actions = page.getByRole('group', {
      name: 'Host page actions',
      exact: true,
    });
    const summary = actions.getByRole('button', {
      name: 'Export Summary CSV',
      exact: true,
    });
    await expect.poll(() => summary.isEnabled()).toBe(true);
    expect(
      await actions.getByRole('button', { name: 'Export Counts CSV' }).count()
    ).toBe(1);
    let downloaded = page.waitForEvent('download');
    await summary.click();
    let download = await downloaded;
    expect(download.suggestedFilename()).toBe('Summary.csv');
    expect(await contents(download)).toBe('\uFEFFTotal\r\n0\r\n');
    downloaded = page.waitForEvent('download');
    await actions
      .getByRole('button', { name: 'Export all ZIP', exact: true })
      .click();
    download = await downloaded;
    expect(download.suggestedFilename()).toBe('embedded-report-all-data.zip');
    const files = unzipSync(await bytes(download));
    expect(Object.keys(files)).toEqual(['Counts.csv', 'Summary.csv']);
  });
});

test('omitting presentation and export retains refresh and loaded content', async ({
  page,
}) => {
  await page.goto('/declared-app?no-exports');
  await page
    .getByRole('button', { name: 'Resolve alpha 1', exact: true })
    .click();
  await page.getByRole('button', { name: 'Show primary', exact: true }).click();
  await expect
    .poll(() =>
      page
        .getByRole('button', { name: 'Refresh data', exact: true })
        .isEnabled()
    )
    .toBe(true);
  expect(
    await page.getByRole('button', { name: 'Present story' }).count()
  ).toBe(0);
  expect(await page.getByRole('button', { name: /Export/ }).count()).toBe(0);
  await expect
    .poll(() =>
      page.getByRole('region', { name: 'Alpha visualization' }).isVisible()
    )
    .toBe(true);
});
