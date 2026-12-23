import { spawn } from 'node:child_process';

import {
  chromium,
  firefox,
  webkit,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from 'playwright';
import { afterAll, beforeAll, inject, vi, test as vitestTest } from 'vitest';

let browser: Browser;
let baseURL: string;
export let localURL: string;
let server: ReturnType<typeof spawn>;
let output = '';
beforeAll(async () => {
  server = spawn(
    'bun',
    ['tests/public-api/fixtures/server.ts', inject('fixtureBundles')],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );
  server.stdout?.on('data', chunk => {
    output += chunk;
  });
  server.stderr?.on('data', chunk => {
    output += chunk;
  });
  await vi.waitFor(
    () => {
      if (server.exitCode !== null) throw new Error(output);
      const ready = output.match(/DATA_APP_TEST_SERVER (.*)/);
      if (!ready) throw new Error(`Browser fixture is not ready: ${output}`);
      ({ baseURL, localURL } = JSON.parse(ready[1]!));
    },
    { timeout: 30000 }
  );
  const name = process.env.DATA_APP_TEST_BROWSER ?? 'chromium';
  const engine = [chromium, firefox, webkit].find(
    engine => engine.name() === name
  );
  if (!engine) throw new Error(`Unsupported test browser: ${name}`);
  browser = await engine.launch();
}, 30000);

afterAll(async () => {
  await browser?.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = new Promise<void>(resolve =>
      server.once('exit', () => resolve())
    );
    server.kill();
    await exited;
  }
});

/** Chromium-only steps use browser APIs that Firefox and WebKit do not expose. */
export function isChromium(page: Page) {
  return page.context().browser()?.browserType().name() === 'chromium';
}

/** Opens later documents in `page` as a browser without WebGL 2 does. */
export function withoutWebGl(page: Page) {
  return page.addInitScript(() => {
    const canvas = HTMLCanvasElement.prototype;
    const { value } = Object.getOwnPropertyDescriptor(canvas, 'getContext')!;
    Object.defineProperty(canvas, 'getContext', {
      value(this: HTMLCanvasElement, type: string, ...options: unknown[]) {
        return type === 'webgl2' ? null : value.call(this, type, ...options);
      },
    });
  });
}

async function withPage(
  options: BrowserContextOptions,
  use: (page: Page) => Promise<void>
) {
  const context = await browser.newContext({ baseURL, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  try {
    await use(page);
  } finally {
    await context.close();
  }
}

export const test = vitestTest.extend<{ page: Page; mobilePage: Page }>({
  // eslint-disable-next-line no-empty-pattern -- Vitest fixture dependencies use destructuring.
  page: ({}, use) => withPage({ viewport: { width: 1280, height: 900 } }, use),
  // eslint-disable-next-line no-empty-pattern -- Vitest fixture dependencies use destructuring.
  mobilePage: ({}, use) =>
    withPage(
      {
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
      },
      use
    ),
});
