import { readFile } from 'node:fs/promises';

import { build } from 'esbuild';
import type { Page } from 'playwright';

/** Serves a host whose bundler splits code, unlike the single files other fixtures
 * build. `answer` holds or fails the chunk whose name starts with `chunk`; the
 * returned list has a name per request for it. */
export async function openSplitHost(
  page: Page,
  {
    app,
    chunk,
    search = '',
    answer = async () => 'serve',
  }: {
    /** TSX that renders into `#root`. */
    app: string;
    chunk: string;
    search?: string;
    answer?: () => Promise<'serve' | 'fail'>;
  }
) {
  const [{ outputFiles }, styles] = await Promise.all([
    build({
      stdin: { contents: app, loader: 'tsx', resolveDir: process.cwd() },
      bundle: true,
      splitting: true,
      format: 'esm',
      jsx: 'automatic',
      outdir: 'host',
      write: false,
      define: { 'process.env.NODE_ENV': '"production"' },
    }),
    readFile('packages/data-app-visualization/dist/styles.css', 'utf8'),
  ]);
  const files = new Map(
    outputFiles.map(({ path, text }) => [path.split('/').at(-1)!, text])
  );
  const requests: string[] = [];
  await page.route('**/split-host/**', async route => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1)!;
    if (!name)
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><link rel="stylesheet" href="styles.css"><div id="root"></div><script type="module" src="stdin.js"></script>',
      });
    if (name === 'styles.css')
      return route.fulfill({ contentType: 'text/css', body: styles });
    if (name.startsWith(chunk)) {
      requests.push(name);
      if ((await answer()) === 'fail') return route.abort();
    }
    return route.fulfill({
      contentType: 'text/javascript',
      body: files.get(name)!,
    });
  });
  await page.goto(`/split-host/${search}`);
  return requests;
}
