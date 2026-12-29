import { globSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';

import type { Frame, Page } from 'playwright';
import { expect } from 'vitest';

import { test } from '@/tests/public-api/browser';

const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');

/** Complete apps own their page: title, language, landmarks, and headings. */
const apps = [
  '/starter-data-app',
  '/starter-metric-data-app',
  '/starter-finding-data-app',
  '/cost-dashboard',
];
/** Pages that drive an app from outside instead of rendering SDK UI. */
const harnesses = new Set(['bridge-frame', 'bridge-host']);
/** Fixtures mount components in a bare page, so only component rules apply. */
const fixtures = globSync('tests/public-api/fixtures/*.html')
  .map(file => basename(file, '.html'))
  .filter(name => !harnesses.has(name))
  .map(name => (name === 'diagnostics-host' ? '/diagnostics' : `/${name}`));
const pageRules = [
  'document-title',
  'html-has-lang',
  'landmark-one-main',
  'page-has-heading-one',
  'region',
];

/** The document that renders SDK UI: the app frame of a hosted app, else the page. */
async function appDocument(page: Page, app: boolean): Promise<Page | Frame> {
  await page.waitForLoadState('networkidle');
  // A complete app's frame can start after the host page goes idle, slowly under load.
  for (const deadline = Date.now() + (app ? 30000 : 0); ;) {
    for (const frame of page.frames()) {
      if (frame === page.mainFrame()) continue;
      const rendersApp = await frame
        .evaluate(() =>
          document.documentElement.hasAttribute('data-atbl-theme')
        )
        .catch(() => false);
      if (rendersApp) return frame;
    }
    if (!app) return page;
    // Auditing the host page instead would report its markup as the app's.
    if (Date.now() > deadline)
      throw new Error('The hosted app frame never started.');
    await page.waitForTimeout(100);
  }
}

/**
 * Opens a route and runs a check in the document that renders the app once its data
 * settles. A host can replace its app frame while it starts, so a check that loses
 * its document finds the new one and runs again.
 */
async function inApp<T>(
  page: Page,
  route: string,
  check: (target: Page | Frame) => Promise<T>
): Promise<T> {
  // The dev bundler can reload a page it builds on first request; the reload is the
  // same page, so wait for it instead of failing.
  await page.goto(route, { waitUntil: 'commit' }).catch((error: unknown) => {
    if (!String(error).includes('interrupted by another navigation'))
      throw error;
  });
  // Under load a host can remount its frame several times before it settles.
  // Slow checks use up the time, so a lost document also gets a minimum of attempts.
  for (let attempt = 1, deadline = Date.now() + 20000; ; attempt++) {
    try {
      const target = await appDocument(page, apps.includes(route));
      await target
        .waitForFunction(
          () => !document.querySelector('[aria-busy="true"]'),
          undefined,
          { timeout: 5000 }
        )
        // Some fixtures stay busy on purpose; their busy state is checked as it is.
        .catch(() => undefined);
      return await check(target);
    } catch (error) {
      const lostDocument = /detached|context was destroyed/.test(String(error));
      if (!lostDocument || (attempt >= 5 && Date.now() > deadline)) throw error;
      await page.waitForTimeout(250);
    }
  }
}

async function audit(target: Page | Frame, app: boolean) {
  // A string runs as a debugger expression, which the page's CSP does not block.
  await target.evaluate(axeSource);
  return target.evaluate(
    async ({ disabled }) => {
      const { axe } = window as unknown as {
        axe?: typeof import('axe-core');
      };
      // A hosted frame that reloads after injection loses the script.
      if (!axe)
        throw new Error('Audit lost its document: context was destroyed');
      const result = await axe.run(document, {
        runOnly: {
          type: 'tag',
          values: [
            'wcag2a',
            'wcag2aa',
            'wcag21a',
            'wcag21aa',
            'wcag22a',
            'wcag22aa',
            'best-practice',
          ],
        },
        rules: Object.fromEntries(
          disabled.map(rule => [rule, { enabled: false }])
        ),
      });
      // Dates read as part of their sentence or cell, so they keep the line's height
      // (WCAG 2.5.8 inline targets), as the touch target check also allows.
      for (const violation of result.violations)
        if (violation.id === 'target-size')
          violation.nodes = violation.nodes.filter(
            node =>
              !document
                .querySelector(String(node.target[0]))
                ?.matches('.altertable-date-display-trigger')
          );
      return result.violations
        .filter(violation => violation.nodes.length > 0)
        .map(violation => ({
          rule: violation.id,
          nodes: violation.nodes.map(node => {
            const element = document.querySelector(String(node.target[0]));
            const text = element?.textContent?.replace(/\s+/g, ' ').trim();
            const name =
              element
                ?.getAttribute('aria-labelledby')
                ?.split(' ')
                .map(id => document.getElementById(id)?.textContent)
                .join(' ') ?? element?.getAttribute('aria-label');
            return `${node.html.slice(0, 100)} text="${text?.slice(0, 80)}" name="${name}" → ${node.failureSummary?.split('\n')[1]?.trim()}`;
          }),
        }));
    },
    { disabled: app ? [] : pageRules }
  );
}

/** Overflow at the current width, and SDK controls under 44px. */
function layoutOf(target: Page | Frame) {
  return target.evaluate(() => {
    const root = document.documentElement;
    const controls = document.querySelectorAll(
      `button, [role="button"], [role="combobox"], select, summary,
      .altertable-search-input, .altertable-datetime-input,
      .altertable-number-field [data-atbl-internal-surface="field"]`
    );
    const small = [...controls]
      .filter(
        element =>
          // SDK controls only: fixtures add plain buttons to drive tests.
          element.matches('[class*="altertable-"], [class*="react-aria-"]') &&
          // Hidden form mirrors, such as a select's native element, take no input.
          !element.closest('[aria-hidden="true"]') &&
          // Inline actions sit in a line of text and keep its height (WCAG 2.5.8).
          element.getAttribute('data-variant') !== 'inline' &&
          // Dates read as part of their cell or sentence (WCAG 2.5.8 inline targets).
          !element.matches('.altertable-date-display-trigger') &&
          // The field around a date range's text is its target.
          !element.matches('.altertable-datetime-input input') &&
          // Chart labels follow the plot's geometry; their icon buttons do not.
          (!element.closest('figure') ||
            element.matches('[data-size^="icon"]')) &&
          element.checkVisibility({ visibilityProperty: true })
      )
      .map(element => ({ element, box: element.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && (box.width < 44 || box.height < 44))
      .map(
        ({ element, box }) =>
          `${element.className} "${element.textContent?.trim().slice(0, 30)}" (${Math.round(box.width)}×${Math.round(box.height)})`
      );
    return { overflow: root.scrollWidth - root.clientWidth, small };
  });
}

/** Animations and transitions that move content. */
function movementOf(target: Page | Frame) {
  return target.evaluate(() => {
    const motion =
      /^(all|transform|translate|rotate|scale|inset|left|right|top|bottom|margin.*)$/;
    const found: string[] = [];
    for (const animation of document.getAnimations()) {
      const effect = animation.effect as KeyframeEffect | null;
      const properties = (effect?.getKeyframes() ?? []).flatMap(frame =>
        Object.keys(frame)
      );
      if (
        Number(effect?.getTiming().duration) > 1 &&
        properties.some(property => motion.test(property))
      )
        found.push(
          `${effect?.target?.nodeName} ${(animation as CSSAnimation).animationName}`
        );
    }
    for (const element of document.querySelectorAll('*')) {
      const style = getComputedStyle(element);
      const durations = style.transitionDuration.split(', ');
      style.transitionProperty.split(', ').forEach((property, index) => {
        if (
          motion.test(property) &&
          parseFloat(durations[index % durations.length] ?? '0') > 0.001
        )
          found.push(`${element.className} transition ${property}`);
      });
    }
    return found;
  });
}

/**
 * Switches a themed page to dark as the SDK does, through `data-atbl-theme`, and waits
 * for color transitions. Most pages default to light whatever the system prefers.
 */
async function darken(target: Page | Frame): Promise<boolean> {
  const themed = await target.evaluate(() => {
    const root = document.documentElement;
    if (!root.hasAttribute('data-atbl-theme')) return false;
    root.setAttribute('data-atbl-theme', 'dark');
    return true;
  });
  if (themed)
    await target
      .waitForFunction(
        () =>
          document
            .getAnimations()
            .every(animation => animation.playState !== 'running'),
        undefined,
        { timeout: 5000 }
      )
      // Endless animations, such as loading skeletons, keep running on purpose.
      .catch(() => undefined);
  return themed;
}

// Each device loads a route once and audits it in both themes. Color differs by theme
// and layout by width.
for (const route of [...apps, ...fixtures]) {
  const app = apps.includes(route);

  for (const [device, width] of [
    ['desktop', 1280],
    ['a touch phone', 320],
  ] as const) {
    test.concurrent(`${route} meets WCAG 2.2 AA on ${device} in both themes`, async ({
      page: desktopPage,
      mobilePage,
    }) => {
      const page = width === 320 ? mobilePage : desktopPage;
      if (width === 320) await page.setViewportSize({ width, height: 640 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await inApp(page, route, async target => {
        if (width === 320)
          expect(await layoutOf(target), 'reflow and touch targets').toEqual({
            overflow: 0,
            small: [],
          });
        else expect(await movementOf(target), 'reduced motion').toEqual([]);
        expect(await audit(target, app), 'light').toEqual([]);
        if (await darken(target))
          expect(await audit(target, app), 'dark').toEqual([]);
      });
    });
  }
}
