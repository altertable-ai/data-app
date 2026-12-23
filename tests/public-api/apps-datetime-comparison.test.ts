import type { Locator } from 'playwright';
import type { ComponentRef } from 'react';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('datetime comparisons preserve selection through queries, reload, refresh, and reset', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-10T16:00:00Z'));
  await page.goto('/datetime-comparison');
  const picker = page.getByRole('combobox', {
    name: 'Date range',
    exact: true,
  });
  const output = page.getByRole('status', { name: 'Applied comparison' });
  await expect.poll(() => output.textContent()).toContain('"comparison":null');
  await picker.click();
  // Comparing comes before the calendar and typing, which open another step.
  await picker.press('End');
  for (let step = 0; step < 2; step++) await picker.press('ArrowUp');
  const compare = page.getByRole('option', {
    name: 'Compare with previous period',
  });
  expect(await picker.getAttribute('aria-activedescendant')).toBe(
    await compare.getAttribute('id')
  );
  await expect
    .poll(async () => {
      const row = await compare.boundingBox();
      const menu = await page
        .locator('.altertable-datetime-popover')
        .boundingBox();
      return !!row && !!menu && row.y + row.height <= menu.y + menu.height;
    })
    .toBe(true);
  expect(await compare.getAttribute('aria-selected')).toBe('false');
  await picker.press('Enter');
  await expect
    .poll(() => output.textContent())
    .toContain('2026-06-26T16:00:00.000Z');
  expect(new URL(page.url()).searchParams.get('compare')).toBe('previous');
  await picker.click();
  expect(await compare.getAttribute('aria-selected')).toBe('true');
  expect(await compare.locator('svg').count()).toBe(1);
  await picker.press('Escape');
  expect(
    await page.getByText('100.0% vs', { exact: false }).count()
  ).toBeGreaterThan(0);
  await page.reload();
  await expect
    .poll(() => output.textContent())
    .toContain('2026-06-26T16:00:00.000Z');
  await page.clock.setFixedTime(new Date('2026-07-10T17:00:00Z'));
  await page.getByRole('button', { name: 'Refresh data', exact: true }).click();
  await expect
    .poll(() => output.textContent())
    .toContain('2026-06-26T17:00:00.000Z');
  await expect
    .poll(() => output.textContent())
    .toContain('2026-07-10T17:00:00.000Z');
  await page
    .getByRole('button', { name: 'Reset date range', exact: true })
    .click();
  await expect.poll(() => output.textContent()).toContain('"comparison":null');
  expect(new URL(page.url()).searchParams.has('compare')).toBe(false);
});

test('presets scroll while the calendar and comparison stay in view when space is limited', async ({
  page,
}) => {
  await page.setViewportSize({ width: 936, height: 520 });
  await page.goto('/datetime-comparison');
  const picker = page.getByRole('combobox', {
    name: 'Date range',
    exact: true,
  });
  await picker.click();
  const options = page.getByRole('option');
  const viewport = { top: 0, bottom: 520 };
  async function expectInView(option: Locator) {
    await expect
      .poll(async () => {
        const box = (await option.boundingBox())!;
        return box.y >= viewport.top && box.y + box.height <= viewport.bottom;
      })
      .toBe(true);
  }
  const calendar = page.getByRole('option', { name: 'Select from calendar…' });
  await expectInView(calendar);
  await expectInView(
    page.getByRole('option', { name: 'Compare with previous period' })
  );
  const labels = await options.allTextContents();
  const lastPreset = options.nth(labels.length - 4);
  // End reaches the last row; three steps up, past the comparison, is the last preset.
  await picker.press('End');
  for (let step = 0; step < 3; step++) await picker.press('ArrowUp');
  await expect
    .poll(() => picker.getAttribute('aria-activedescendant'))
    .toBe(await lastPreset.getAttribute('id'));
  await expectInView(lastPreset);
  const presetBox = (await lastPreset.boundingBox())!;
  const calendarBox = (await calendar.boundingBox())!;
  expect(presetBox.y + presetBox.height).toBeLessThanOrEqual(calendarBox.y);
});

test('coverage disables comparison and changing range repairs an unavailable previous period', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-10T16:00:00Z'));
  await page.goto('/datetime-comparison');
  const picker = page.getByRole('combobox', {
    name: 'Date range',
    exact: true,
  });
  await picker.click();
  await page
    .getByRole('option', { name: 'Compare with previous period' })
    .click();
  await picker.click();
  await picker.fill('June 1 to June 3 2026');
  await picker.press('Enter');
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Applied comparison' }).textContent()
    )
    .toContain('"comparison":null');
  await picker.click();
  expect(
    await page
      .getByRole('option', { name: 'Compare with previous period' })
      .isEnabled()
  ).toBe(false);
  await picker.press('Escape');
  await page.goBack();
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Applied comparison' }).textContent()
    )
    .toContain('"comparison":"previous"');
});

test('calendar editing hides comparison until returning to presets', async ({
  page,
}) => {
  await page.goto('/datetime-comparison');
  await page.getByRole('combobox', { name: 'Date range', exact: true }).click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  expect(
    await page
      .getByRole('option', { name: 'Compare with previous period' })
      .count()
  ).toBe(0);
  await page.getByRole('button', { name: 'Presets', exact: true }).click();
  expect(
    await page
      .getByRole('option', { name: 'Compare with previous period' })
      .isVisible()
  ).toBe(true);
});

test('plain datetime views inherit the reporting contract timezone', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-10T16:00:00Z'));
  await page.goto('/datetime?policy&reportingZone=America%2FNew_York');
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Reporting timezone' }).textContent()
    )
    .toBe('America/New_York');
});

for (const locale of ['en-US', 'fr-FR', 'en-GB']) {
  test(`datetime display and keyboard edits share the ${locale} app format`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-07-10T16:00:00Z'));
    await page.goto(`/datetime-comparison?locale=${locale}`);
    const picker = page.getByRole('combobox', {
      name: 'Date range',
      exact: true,
    });
    await picker.click();
    // The field leaves out the current year; the comparison names it.
    const field = {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    } as const;
    const full = { dateStyle: 'medium', timeStyle: 'short' } as const;
    function label(
      options: Intl.DateTimeFormatOptions,
      from: string,
      to: string
    ) {
      const formatter = new Intl.DateTimeFormat(locale, {
        ...options,
        hourCycle: 'h23',
        timeZone: 'UTC',
      });
      return `${formatter.format(new Date(from))} – ${formatter.format(new Date(to))}`;
    }
    expect(await picker.inputValue()).toBe(
      label(field, '2026-07-03T16:00:00Z', '2026-07-10T16:00:00Z')
    );
    expect(
      await page
        .getByRole('option', { name: 'Compare with previous period' })
        .textContent()
    ).toContain(label(full, '2026-06-26T16:00:00Z', '2026-07-03T16:00:00Z'));
    // Move across the localized date segments to the first hour and edit it
    // without a format change.
    await picker.press('ArrowLeft');
    for (let step = 0; step < 3; step++) await picker.press('ArrowRight');
    expect(
      await picker.evaluate((element: ComponentRef<'input'>) =>
        element.value.slice(element.selectionStart!, element.selectionEnd!)
      )
    ).toBe('16');
    await picker.press('ArrowUp');
    await picker.press('Enter');
    await expect
      .poll(() =>
        page.getByRole('status', { name: 'Applied comparison' }).textContent()
      )
      .toContain('2026-07-03T17:00:00.000Z');
    await picker.click();
    await page
      .getByRole('option', { name: 'Past 24 hours', exact: true })
      .click();
    await expect
      .poll(() =>
        page.getByRole('status', { name: 'Applied comparison' }).textContent()
      )
      .toContain('2026-07-09T16:00:00.000Z');
  });
}

test('dragging across a time chart narrows the date filter in one history entry', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-10T16:00:00Z'));
  await page.goto('/datetime-comparison');
  const before = page.url();
  const chart = page.getByRole('figure', {
    name: 'Hourly events',
    exact: true,
  });
  const box = (await chart.getByRole('application').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.25, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + 20, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(() => new URL(page.url()).searchParams.get('period'))
    .toContain('2026-07-08');
  // The query reruns with the dragged period.
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Applied comparison' }).textContent()
    )
    .toContain('2026-07-08');
  expect(await chart.getByRole('button', { name: 'Reset zoom' }).count()).toBe(
    0
  );
  await page.goBack();
  await expect.poll(() => page.url()).toBe(before);
});

test('dragging the same hours filters the same period in any time zone', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-10T16:00:00Z'));
  await page.goto('/datetime-comparison');
  async function dragged(name: string) {
    const plot = page
      .getByRole('figure', { name, exact: true })
      .getByRole('application');
    await plot.scrollIntoViewIfNeeded();
    const box = (await plot.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.25, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.75, y, { steps: 4 });
    await page.mouse.up();
    function period() {
      return new URL(page.url()).searchParams.get('period');
    }
    await expect.poll(period).toContain('2026-07-08');
    const applied = period();
    await page.goBack();
    await expect.poll(period).not.toBe(applied);
    return applied;
  }
  // The filter holds the hours that the chart's clock shows.
  expect(await dragged('Hourly events in New York')).toBe(
    await dragged('Hourly events')
  );
});
