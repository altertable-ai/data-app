import type { ComponentRef } from 'react';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

test('datetime input preserves relative selections through queries, URLs, history and dismissal', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  const output = page.getByRole('status', { name: 'Applied period' });
  await expect.poll(() => input.inputValue()).toBe('Past 7 days');
  await input.click();
  expect(await input.inputValue()).toMatch(/\d{2}:\d{2} – /);
  await input.fill('2w');
  await expect.poll(() => output.textContent()).toContain('"amount":-7');
  await input.press('Enter');
  await expect.poll(() => output.textContent()).toContain('"unit":"WEEK"');
  expect(new URL(page.url()).searchParams.get('period')).toContain(
    'RELATIVE_ANCHOR_NOW'
  );
  await page.reload();
  await expect.poll(() => output.textContent()).toContain('"amount":-2');
  await input.click();
  await input.fill('not a date');
  await input.press('Escape');
  await expect.poll(() => output.textContent()).toContain('"unit":"WEEK"');
  await page.goBack();
  await expect.poll(() => output.textContent()).toContain('"amount":-7');
});

test('preset keyboard navigation retains input focus, and syntax errors recover through examples', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.focus();
  for (let step = 0; step < 4; step++) await input.press('ArrowDown');
  expect(
    await input.evaluate(element => element === document.activeElement)
  ).toBe(true);
  await input.press('Enter');
  await expect.poll(() => input.inputValue()).toBe('Past hour');
  await input.click();
  await input.fill('not a date');
  await input.press('Enter');
  expect(await input.inputValue()).toBe('not a date');
  expect(await input.getAttribute('aria-invalid')).toBe('true');
  await page
    .getByRole('complementary', { name: 'Date range syntax help' })
    .getByRole('button', { name: /^45m/ })
    .click();
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Applied period' }).textContent()
    )
    .toContain('"amount":-45');
  await input.click();
  await input.press('End');
  expect(
    await page
      .getByRole('complementary', { name: 'Date range syntax help' })
      .isVisible()
  ).toBe(true);
  await input.press('Escape');
});

test('typed mixed and relative bounds keep UTC wall-clock fields and symbolic anchors', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  const output = page.getByRole('status', { name: 'Applied period' });
  await input.click();
  await input.fill('since July 1 2026 4pm');
  await input.press('Enter');
  await expect
    .poll(() => output.textContent())
    .toContain('2026-07-01T16:00:00.000Z');
  expect(await output.textContent()).toContain('"to":null');
  await input.click();
  await input.fill('Start of month − 1mo to Start of today');
  await input.press('Enter');
  await expect
    .poll(() => output.textContent())
    .toContain('RELATIVE_ANCHOR_START_OF_TODAY');
  expect(await output.textContent()).toContain(
    'RELATIVE_ANCHOR_START_OF_MONTH'
  );
  expect(await output.textContent()).toContain('"amount":-1,"unit":"MONTH"');
});

test('calendar starts from applied dates, requires a complete selection, and Escape returns to presets', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  const output = page.getByRole('status', { name: 'Applied period' });
  await input.click();
  await input.fill('Jul 1 - Jul 2 2026');
  await input.press('Enter');
  await input.click();
  await input.fill('Jan 2025');
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  const calendar = page.getByRole('dialog', { name: 'Date range calendar' });
  await expect
    .poll(() =>
      calendar
        .getByRole('grid')
        .evaluate(element => element.contains(document.activeElement))
    )
    .toBe(true);
  await calendar.getByRole('button', { name: /July 5, 2026/ }).click();
  expect(
    await calendar
      .getByRole('button', { name: 'Apply', exact: true })
      .isDisabled()
  ).toBe(true);
  await calendar.getByRole('button', { name: /July 7, 2026/ }).click();
  await calendar.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect
    .poll(() => output.textContent())
    .toContain('2026-07-05T00:00:00.000Z');
  expect(await output.textContent()).toContain('2026-07-08T00:00:00.000Z');
  expect(await input.getAttribute('aria-haspopup')).toBe('listbox');
  await input.click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  await page.keyboard.press('Escape');
  expect(
    await page.getByRole('listbox', { name: 'Date range presets' }).isVisible()
  ).toBe(true);
  expect(
    await input.evaluate(element => element === document.activeElement)
  ).toBe(true);
  await input.press('Escape');
  expect(await input.getAttribute('aria-expanded')).toBe('false');
});

test('pressing an open calendar month or year select again closes only that select', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  const calendar = page.getByRole('dialog', { name: 'Date range calendar' });
  const year = calendar.getByRole('button', { name: /Year/ });
  await year.click();
  const years = page.getByRole('listbox');
  await expect.poll(() => years.isVisible()).toBe(true);
  // The open select's underlay covers its trigger, so press its position.
  const box = (await year.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => years.count()).toBe(0);
  expect(await calendar.isVisible()).toBe(true);
  expect(await input.getAttribute('aria-expanded')).toBe('true');
});

test('formatted date segments support arrow selection and rapid edits before Enter', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  await input.fill('Jul 1 2025 4pm to Jul 2 2025 4pm');
  await input.press('Enter');
  await input.click();
  await input.press('ArrowLeft');
  await input.press('ArrowRight');
  await input.press('ArrowRight');
  await input.press('ArrowRight');
  await input.press('ArrowRight');
  await input.press('ArrowUp');
  await input.press('ArrowUp');
  await input.press('Enter');
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Applied period' }).textContent()
    )
    .toContain('2025-07-01T18:00:00.000Z');
});

test('live mode, limits, empty values, and outside focus remain controlled', async ({
  page,
}) => {
  await page.goto('/datetime?controls');
  const input = page.getByRole('combobox', { name: 'Custom period' });
  const output = page.getByRole('status', { name: 'Custom selection' });
  await input.click();
  expect(
    await page.getByRole('option', { name: 'Past 7 days', exact: true }).count()
  ).toBe(0);
  await page.getByRole('option', { name: 'Live', exact: true }).click();
  await expect.poll(() => output.textContent()).toContain('"live":true');
  await input.click();
  await page
    .getByRole('option', { name: 'Past 24 hours', exact: true })
    .click();
  await expect.poll(() => output.textContent()).toContain('"live":false');
  await input.click();
  await input.fill('2w');
  await input.press('Enter');
  expect(await page.getByRole('alert').textContent()).toContain(
    'at most 3 days'
  );
  await input.press('Escape');
  await input.click();
  const clear = page.getByRole('button', {
    name: 'Clear selection',
    exact: true,
  });
  await clear.click();
  expect(
    await clear.evaluate(element => element === document.activeElement)
  ).toBe(true);
  await expect.poll(() => output.textContent()).toContain('"value":null');
  expect(await input.getAttribute('aria-expanded')).toBe('false');
});

for (const theme of ['light', 'dark'] as const) {
  test(`datetime menus fit narrow ${theme} screens and recover focus`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto('/datetime');
    if (theme === 'dark')
      await page
        .getByRole('button', { name: 'Switch to dark theme', exact: true })
        .click();
    const input = page.getByRole('combobox', {
      name: 'Date range',
      exact: true,
    });
    await input.click();
    await page
      .getByRole('option', { name: 'Type a range…', exact: true })
      .click();
    const help = page.getByRole('complementary', {
      name: 'Date range syntax help',
    });
    await help.scrollIntoViewIfNeeded();
    const helpBox = await help.boundingBox();
    expect(helpBox!.x).toBeGreaterThanOrEqual(0);
    expect(helpBox!.x + helpBox!.width).toBeLessThanOrEqual(320);
    await page.getByRole('option', { name: 'Select from calendar…' }).click();
    const calendar = page.getByRole('dialog', { name: 'Date range calendar' });
    const box = await calendar.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    await page.keyboard.press('Escape');
    await expect
      .poll(() => input.evaluate(element => element === document.activeElement))
      .toBe(true);
    await input.press('Escape');
  });
}

test('applying the initial calendar selection commits absolute days and Tab dismisses text drafts', async ({
  page,
}) => {
  await page.goto('/datetime?controls');
  const input = page.getByRole('combobox', { name: 'Custom period' });
  const output = page.getByRole('status', { name: 'Custom selection' });
  await input.click();
  await page
    .getByRole('option', { name: 'Past 24 hours', exact: true })
    .click();
  await input.click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect
    .poll(() => output.textContent())
    .not.toContain('RELATIVE_ANCHOR');
  expect(await output.textContent()).toContain('T00:00:00.000Z');
  const applied = await output.textContent();
  await input.click();
  await input.fill('2h');
  await input.press('Tab');
  expect(await input.getAttribute('aria-expanded')).toBe('false');
  expect(await output.textContent()).toBe(applied);
  expect(
    await page
      .getByRole('button', { name: 'Clear selection', exact: true })
      .evaluate(element => element === document.activeElement)
  ).toBe(true);
});

test('wall-clock ranges in a zone ahead of UTC can be applied, reopened, and restored', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-02T14:30:00.000Z')); // 16:30 in Paris.
  await page.goto('/datetime?reportingZone=Europe/Paris');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  const output = page.getByRole('status', { name: 'Applied period' });
  await input.click();
  await input.fill('since July 2 2026 4pm');
  await input.press('Enter');
  await expect
    .poll(() => output.textContent())
    .toContain('2026-07-02T16:00:00.000Z');
  await input.click();
  expect(await input.getAttribute('aria-expanded')).toBe('true');
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  expect(
    await page.getByRole('dialog', { name: 'Date range calendar' }).isVisible()
  ).toBe(true);
  await page.keyboard.press('Escape');
  await input.press('Escape');
  await page.reload();
  await expect
    .poll(() => output.textContent())
    .toContain('2026-07-02T16:00:00.000Z');
});

test('configured presets flow through generated filters, labels, query values and reloads', async ({
  page,
}) => {
  await page.goto('/datetime?presets=analytics');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  expect(
    await page.getByRole('option', { name: 'Past 15 minutes' }).count()
  ).toBe(0);
  await page.getByRole('option', { name: 'Year to date' }).click();
  await expect.poll(() => input.inputValue()).toBe('Year to date');
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Applied period' }).textContent()
    )
    .toContain('RELATIVE_ANCHOR_START_OF_YEAR');
  await input.click();
  await page.getByRole('option', { name: 'Launch window' }).click();
  await expect.poll(() => input.inputValue()).toBe('Launch window');
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Applied period' }).textContent()
    )
    .toContain('2026-01-03T00:00:00.000Z');
  await page.reload();
  await expect.poll(() => input.inputValue()).toBe('Launch window');
});

test('standalone menus support monitoring and empty presets without losing text or calendar entry', async ({
  page,
}) => {
  await page.goto('/datetime?controls&presets=monitoring');
  const input = page.getByRole('combobox', {
    name: 'Custom period',
    exact: true,
  });
  await input.click();
  await page.getByRole('option', { name: 'Past 5 minutes' }).click();
  await expect.poll(() => input.inputValue()).toBe('Past 5 minutes');
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Custom selection' }).textContent()
    )
    .toContain('"amount":-5');
  await page.goto('/datetime?presets=empty');
  const generated = page.getByRole('combobox', {
    name: 'Date range',
    exact: true,
  });
  await generated.click();
  expect(await page.getByRole('option').count()).toBe(2);
  expect(
    await page
      .getByRole('option', { name: 'Select from calendar…' })
      .isVisible()
  ).toBe(true);
  await generated.fill('2w');
  await generated.press('Enter');
  await expect.poll(() => generated.inputValue()).toBe('Past 2 weeks');
});

test('modified arrows preserve native text selection without editing date segments', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  await input.fill('Jul 1 2026 4pm to Jul 2 2026 4pm');
  await input.press('Enter');
  await input.click();
  const draft = await input.inputValue();
  function selection() {
    return input.evaluate((element: ComponentRef<'input'>) => [
      element.selectionStart,
      element.selectionEnd,
    ]);
  }
  // The first press selects everything; an arrow then moves the caret to the start.
  await input.press('ArrowLeft');
  expect(await selection()).toEqual([0, 0]);
  await input.press('Shift+ArrowRight');
  expect(await selection()).toEqual([0, 1]);
  for (const modifier of ['Shift', 'Control', 'Alt', 'Meta']) {
    // Shrink the selection back to its start anchor, then select three characters.
    for (let step = 0; step < 50 && (await selection())[1]! > 0; step++)
      await input.press('Shift+ArrowLeft');
    for (let step = 0; step < 3; step++) await input.press('Shift+ArrowRight');
    expect(await selection()).toEqual([0, 3]);
    await input.press(`${modifier}+ArrowUp`);
    expect(await input.inputValue()).toBe(draft);
  }
});

test('shared reporting policy governs generated datetime presets, calendar, text and URLs', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-02T12:00:00Z'));
  await page.goto('/datetime?policy');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  expect(
    await page.getByRole('option', { name: 'Today', exact: true }).count()
  ).toBe(0);
  expect(
    await page.getByRole('option', { name: 'Yesterday', exact: true }).count()
  ).toBe(1);
  await input.fill('today');
  await input.press('Enter');
  expect(await input.getAttribute('aria-invalid')).toBe('true');
  expect(await page.getByRole('alert').textContent()).toBe(
    'Range ends after available source coverage.'
  );
  await input.press('Escape');
  await input.click();
  await page.getByRole('option', { name: 'Yesterday', exact: true }).click();
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Applied period' }).textContent()
    )
    .toContain('RELATIVE_ANCHOR_START_OF_YESTERDAY');
  await input.click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  expect(
    await page.getByRole('dialog', { name: 'Date range calendar' }).isVisible()
  ).toBe(true);
  expect(
    await page.getByRole('button', { name: /July 2, 2026/ }).isEnabled()
  ).toBe(false);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect.poll(() => input.inputValue()).toBe('Yesterday');
});

test('reset restores the default datetime selection and removes its URL override', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await expect.poll(() => input.inputValue()).toBe('Past 7 days');
  expect(
    await page
      .getByRole('button', { name: 'Reset date range', exact: true })
      .count()
  ).toBe(0);
  await input.click();
  await input.fill('4h');
  await input.press('Enter');
  await expect.poll(() => input.inputValue()).toBe('Past 4 hours');
  await page
    .getByRole('button', { name: 'Reset date range', exact: true })
    .click();
  await expect.poll(() => input.inputValue()).toBe('Past 7 days');
  expect(new URL(page.url()).searchParams.has('period')).toBe(false);
});

test('disabled datetime pickers hide reset and cannot activate it by keyboard', async ({
  page,
}) => {
  await page.goto('/datetime?disabledReset');
  const input = page.getByRole('combobox', {
    name: 'Disabled reset period',
    exact: true,
  });
  const reset = page.getByRole('button', {
    name: 'Reset date range',
    exact: true,
  });
  const count = page.getByRole('status', { name: 'Reset count' });
  const toggle = page.getByRole('button', {
    name: 'Toggle disabled',
    exact: true,
  });
  await expect.poll(() => input.isDisabled()).toBe(true);
  expect(await reset.count()).toBe(0);
  await toggle.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  expect(await count.textContent()).toBe('0');
  await toggle.click();
  await expect.poll(() => reset.count()).toBe(1);
  await reset.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => count.textContent()).toBe('1');
});

for (const locale of ['th-TH', 'ar-EG', 'fa-IR']) {
  test(`datetime ${locale} editing round-trips and preserves Gregorian instants`, async ({
    page,
  }) => {
    await page.goto(`/datetime?locale=${locale}`);
    const input = page.getByRole('combobox', {
      name: 'Date range',
      exact: true,
    });
    const output = page.getByRole('status', { name: 'Applied period' });
    await input.click();
    await input.fill('Jul 1 2026 4pm to Jul 2 2026 4pm');
    await input.press('Enter');
    await expect
      .poll(() => output.textContent())
      .toContain('2026-07-02T16:00:00.000Z');
    await input.click();
    await input.press('Enter');
    expect(await input.getAttribute('aria-invalid')).toBe('false');
    await expect
      .poll(() => output.textContent())
      .toContain('2026-07-01T16:00:00.000Z');
    await input.click();
    await input.fill(await input.inputValue());
    await input.press('ArrowLeft');
    await input.press('ArrowUp');
    await input.press('Enter');
    await expect
      .poll(() => output.textContent())
      .toContain('2026-07-02T16:01:00.000Z');
  });
}

test('date segments edit beside a date that does not exist', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  await input.fill('Feb 31, 2026, 16:00 – Jul 2, 2026, 16:00');
  await input.press('End');
  await input.press('ArrowLeft');
  await input.press('ArrowUp');
  expect(await input.inputValue()).toBe(
    'Feb 31, 2026, 16:00 – Jul 2, 2026, 16:01'
  );
});

test('native caret movement discards the previous datetime segment selection', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  await input.fill('Jul 1 2026 4pm to Jul 2 2026 4pm');
  await input.press('Enter');
  await input.click();
  await input.press('ArrowLeft');
  await input.press('ArrowRight');
  await input.press('End');
  await input.press('ArrowLeft');
  await input.press('ArrowUp');
  await input.press('Enter');
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Applied period' }).textContent()
    )
    .toContain('2026-07-02T16:01:00.000Z');
});

test('typing previews the range and completes partial text', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-02T14:30:00.000Z'));
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  const output = page.getByRole('status', { name: 'Applied period' });
  const options = page.getByRole('option');
  await input.click();
  await input.fill('10d');
  const preview = page.getByRole('option', { name: 'Past 10 days' });
  expect(await preview.textContent()).toContain('Jun 22 – Jul 2');
  expect(await input.getAttribute('aria-activedescendant')).toBe(
    await preview.getAttribute('id')
  );
  await expect.poll(() => output.textContent()).toContain('"amount":-7');
  await input.fill('yest');
  await expect.poll(() => options.first().textContent()).toContain('Yesterday');
  await input.press('Enter');
  await expect.poll(() => input.inputValue()).toBe('Yesterday');
  await input.click();
  await input.fill('5');
  await input.press('ArrowDown');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect.poll(() => input.inputValue()).toBe('Past 5 days');
  // Text that means the same as a preset takes its name.
  await input.click();
  await input.fill('1w');
  await input.press('Enter');
  await expect.poll(() => input.inputValue()).toBe('Past 7 days');
});

test('submitting the opened dates unchanged keeps a relative range relative', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  await input.press('Enter');
  expect(await input.getAttribute('aria-expanded')).toBe('false');
  expect(await input.inputValue()).toBe('Past 7 days');
  expect(new URL(page.url()).searchParams.has('period')).toBe(false);
});

test('whole days read and edit as inclusive dates', async ({ page }) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  const output = page.getByRole('status', { name: 'Applied period' });
  await input.click();
  await input.fill('Jul 1 - Jul 2 2025');
  await input.press('Enter');
  await input.click();
  expect(await input.inputValue()).toBe('Jul 1, 2025 – Jul 2, 2025');
  await input.press('End');
  await input.press('Escape');
  await input.click();
  // Left of the end: its year, then its day.
  await input.evaluate((element: ComponentRef<'input'>) =>
    element.setSelectionRange(element.value.length, element.value.length)
  );
  await input.press('ArrowLeft');
  await input.press('ArrowLeft');
  await input.press('ArrowUp');
  expect(await input.inputValue()).toBe('Jul 1, 2025 – Jul 3, 2025');
  await input.press('Enter');
  await expect
    .poll(() => output.textContent())
    .toContain('2025-07-04T00:00:00.000Z');
});

test('stepping moves through whole calendar periods and back to the current one', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-02T14:30:00.000Z'));
  await page.goto('/datetime?presets=grouped');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  const output = page.getByRole('status', { name: 'Applied period' });
  const dates = page.getByRole('status', { name: 'Applied dates' });
  const previous = page.getByRole('button', { name: 'Previous period' });
  const next = page.getByRole('button', { name: 'Next period' });
  await input.click();
  await page.getByRole('option', { name: 'Month to date' }).click();
  await input.click();
  expect(await next.isDisabled()).toBe(true);
  await previous.click();
  await expect.poll(() => dates.textContent()).toBe('Jun 1–30, 2026');
  await input.press('PageUp');
  await expect.poll(() => dates.textContent()).toBe('May 1–31, 2026');
  await expect
    .poll(() => output.textContent())
    .toContain('2026-05-01T00:00:00.000Z');
  await input.press('PageDown');
  await next.click();
  await expect
    .poll(() => output.textContent())
    .toContain('RELATIVE_ANCHOR_START_OF_MONTH');
  expect(await input.getAttribute('aria-expanded')).toBe('true');
});

test('preset groups name their ranges and leave unreadable text out', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-02T14:30:00.000Z'));
  await page.goto('/datetime?presets=grouped');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  const busiest = page.getByRole('group', { name: 'Busiest days' });
  expect(await busiest.getByRole('option').count()).toBe(2);
  expect(await page.getByRole('option', { name: 'Misspelled' }).count()).toBe(
    0
  );
  expect(
    await page.getByRole('option', { name: 'Previous month' }).textContent()
  ).toContain('Jun 1 – 30');
  await busiest.getByRole('option', { name: 'Jul 1, 2026' }).click();
  await expect.poll(() => input.inputValue()).toBe('Jul 1, 2026');
});

test('calendar times narrow the first and last day', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-20T14:30:00.000Z'));
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  const output = page.getByRole('status', { name: 'Applied period' });
  await input.click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  const calendar = page.getByRole('dialog', { name: 'Date range calendar' });
  const day = calendar.getByRole('button', { name: /July 8, 2026/ });
  await day.click();
  await day.click();
  const start = calendar.getByLabel('Start time');
  const end = calendar.getByLabel('End time');
  // Times read however they are typed, once they are complete.
  await start.fill('99');
  expect(await start.getAttribute('aria-invalid')).toBe('false');
  await start.press('Tab');
  expect(await start.getAttribute('aria-invalid')).toBe('true');
  await start.fill('4pm');
  await start.press('Tab');
  expect(await start.inputValue()).toBe('16:00');
  // An empty end keeps the whole day; arrows step from there.
  expect(await end.getAttribute('placeholder')).toBe('24:00');
  await end.press('ArrowDown');
  await expect.poll(() => end.inputValue()).toBe('23:00');
  await end.fill('900');
  await expect
    .poll(() => calendar.getByText('Start must be before end.').isVisible())
    .toBe(true);
  expect(
    await calendar.getByRole('button', { name: 'Apply' }).isDisabled()
  ).toBe(true);
  await end.fill('1830');
  await end.press('Enter');
  await expect
    .poll(() => output.textContent())
    .toContain('2026-07-08T16:00:00.000Z');
  expect(await output.textContent()).toContain('2026-07-08T18:30:00.000Z');
  // The times come back with the days.
  await input.click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  expect(await start.inputValue()).toBe('16:00');
});

test('a typed period still in progress ends at the last day with data', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-02T14:30:00.000Z'));
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  await input.fill('Q3 2026');
  await input.press('Enter');
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Applied period' }).textContent()
    )
    .toContain('"to":"2026-07-03T00:00:00.000Z"');
});

test('a press selects one part of a date, and dates of this year leave the year out', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-10T12:00:00.000Z'));
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  const output = page.getByRole('status', { name: 'Applied period' });
  function selectedText() {
    return input.evaluate((element: ComponentRef<'input'>) =>
      element.value.slice(element.selectionStart!, element.selectionEnd!)
    );
  }
  // The field reads as a button until it opens, then as text.
  function cursor() {
    return input.evaluate(element => getComputedStyle(element).cursor);
  }
  expect(await cursor()).not.toBe('text');
  await input.click();
  expect(await cursor()).toBe('text');
  await input.fill('Jul 1 - Jul 2 2026');
  await input.press('Enter');
  await input.click();
  expect(await input.inputValue()).toBe('Jul 1 – Jul 2');
  expect(await selectedText()).toBe('Jul 1 – Jul 2');
  const box = (await input.boundingBox())!;
  await input.click({ position: { x: 4, y: box.height / 2 } });
  expect(await selectedText()).toBe('Jul');
  await input.press('ArrowDown');
  await expect.poll(() => input.inputValue()).toBe('Jun 1 – Jul 2');
  await input.press('Enter');
  await expect
    .poll(() => output.textContent())
    .toContain('2026-06-01T00:00:00.000Z');
  // Without a year, a date is the last one, across New Year too.
  await input.click();
  await input.fill('Dec 28 – Jan 3');
  await input.press('Enter');
  await expect
    .poll(() => output.textContent())
    .toContain('"from":"2025-12-28T00:00:00.000Z","to":"2026-01-04');
  await input.click();
  await input.fill('Jul 1, 24');
  await input.press('Enter');
  await expect.poll(() => output.textContent()).toContain('2024-07-01');
  // Another year stays visible.
  await input.click();
  await input.fill('Dec 30 2025 to Jan 2 2026');
  await input.press('Enter');
  await input.click();
  expect(await input.inputValue()).toBe('Dec 30, 2025 – Jan 2, 2026');
});

test('the field fades only the edges that hide text', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-07-10T12:00:00.000Z'));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  await input.fill('Dec 30 2025 9am to Jan 2 2026 5pm');
  await input.press('Enter');
  await input.click();
  function edges() {
    return input.evaluate(element => [
      element.parentElement!.hasAttribute('data-fade-start'),
      element.parentElement!.hasAttribute('data-fade-end'),
    ]);
  }
  await input.press('ArrowLeft');
  await input.press('ArrowRight');
  await expect.poll(edges).toEqual([false, true]);
  for (let step = 0; step < 9; step++) await input.press('ArrowRight');
  await expect.poll(edges).toEqual([true, false]);
  await input.fill('7d');
  await expect.poll(edges).toEqual([false, false]);
});

test('Escape in the calendar month list closes only that list', async ({
  page,
}) => {
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  await page.getByRole('option', { name: 'Select from calendar…' }).click();
  const calendar = page.getByRole('dialog', { name: 'Date range calendar' });
  await calendar.getByRole('button', { name: /Month/ }).click();
  await page.getByRole('option', { name: 'Jan' }).waitFor();
  await page.keyboard.press('Escape');
  await expect.poll(() => page.getByRole('option').count()).toBe(0);
  expect(await calendar.isVisible()).toBe(true);
});

test('syntax examples show the dates they select, near the last day with data', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-10T12:00:00.000Z'));
  await page.goto('/datetime');
  const input = page.getByRole('combobox', { name: 'Date range', exact: true });
  await input.click();
  await page.getByRole('option', { name: 'Type a range…' }).click();
  const help = page.getByRole('complementary', {
    name: 'Date range syntax help',
  });
  expect(
    await help.getByRole('button', { name: '2 weeks' }).textContent()
  ).toContain('Jun 26 – Jul 10');
  expect(
    await help.getByRole('button', { name: 'Q2 2026' }).textContent()
  ).toContain('Apr 1 – Jun 30');
  expect(
    await help
      .getByRole('button', { name: 'Yesterday 9am to 5pm' })
      .textContent()
  ).toContain('Jul 9, 09:00 – 17:00');
  await help.getByRole('button', { name: 'Jul 3 to Jul 7' }).click();
  await expect
    .poll(() =>
      page.getByRole('status', { name: 'Applied period' }).textContent()
    )
    .toContain('"from":"2026-07-03T00:00:00.000Z","to":"2026-07-08');
});

for (const valid of [false, true])
  test(`calendar field Enter ${valid ? 'commits valid times' : 'rejects reversed times'}`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-07-20T14:30:00Z'));
    await page.goto('/datetime?controls');
    const input = page.getByRole('combobox', {
      name: 'Custom period',
      exact: true,
    });
    const output = page.getByRole('status', { name: 'Custom selection' });
    await input.click();
    await page.getByRole('option', { name: 'Select from calendar…' }).click();
    const calendar = page.getByRole('dialog', {
      name: 'Custom period calendar',
    });
    const day = calendar.getByRole('button', { name: /July 8, 2026/ });
    await day.click();
    await day.click();
    await calendar.getByLabel('Start time').fill('16:00');
    await calendar.getByLabel('End time').fill(valid ? '18:30' : '09:00');
    await input.focus();
    expect(
      await calendar.getByRole('button', { name: 'Apply' }).isDisabled()
    ).toBe(!valid);
    await input.press('Enter');
    if (!valid) expect(await calendar.isVisible()).toBe(true);
    const selected = JSON.parse((await output.textContent())!);
    if (valid)
      expect(selected.value).toEqual({
        from: '2026-07-08T16:00:00.000Z',
        to: '2026-07-08T18:30:00.000Z',
      });
    else expect(selected.value).toBeNull();
  });
