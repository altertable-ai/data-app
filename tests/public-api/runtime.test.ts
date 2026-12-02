import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { runInContext, createContext } from 'node:vm';

import { linkDataAppBundle } from '@altertable/data-app-embed';
import {
  dataAppBundleOptions,
  dataAppRuntimeVersion,
} from '@altertable/data-app-runtime/bundler';
import { dataAppRuntimePlugin } from '@altertable/data-app-runtime/esbuild';
import { build, type BuildOptions } from 'esbuild';
import { expect, onTestFinished, test } from 'vitest';

const runtimeScript = readFileSync(
  'packages/data-app-runtime/dist/index.js',
  'utf8'
);
const runtimePath = `/${dataAppRuntimeVersion}/index.js`;

const app = `
import { useState } from 'react';
import { jsx } from 'react/jsx-runtime';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { defineDataApp } from '@altertable/data-app';
import { applyAppearance } from '@altertable/data-app/appearance';
import { createDataClient } from '@altertable/data-app/client';
import { dataAppTitle } from '@altertable/data-app/config';
import { choiceFilter } from '@altertable/data-app/contract';
import { formatCount } from '@altertable/data-app/format';
import { mountDataApp } from '@altertable/data-app-react';
import { DataWidget } from '@altertable/data-app-react/ui';

globalThis.apps ??= [];
globalThis.apps.push({
  useState, jsx, flushSync, createRoot, defineDataApp,
  applyAppearance, createDataClient, dataAppTitle, choiceFilter, formatCount,
  mountDataApp, DataWidget,
});
`;

async function bundle(options: BuildOptions = {}) {
  const result = await build({
    stdin: { contents: app, loader: 'tsx', resolveDir: process.cwd() },
    bundle: true,
    write: false,
    platform: 'browser',
    minify: true,
    logLevel: 'silent',
    plugins: [dataAppRuntimePlugin()],
    ...options,
  });

  return result.outputFiles![0]!.text;
}

const { format, external, banner, footer } = dataAppBundleOptions;
const runtimeOptions = {
  format,
  external,
  banner: { js: banner },
  footer: { js: footer },
  plugins: [],
} satisfies BuildOptions;

/** Runs scripts in one new global scope. */
function run(...scripts: string[]) {
  const frame = createContext({});
  for (const script of scripts) runInContext(script, frame);

  return frame;
}

/** Serves the runtime script and records the requested paths. */
async function serveRuntime() {
  const requests: string[] = [];
  const server = createServer((request, response) => {
    requests.push(request.url!);
    const found = request.url === runtimePath;
    response
      .writeHead(found ? 200 : 404)
      .end(found ? runtimeScript : undefined);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  onTestFinished(() => {
    server.close();
  });
  const { port } = server.address() as AddressInfo;

  return {
    requests,
    runtimeUrl: `http://127.0.0.1:${port}${runtimePath}`,
  };
}

test.each([
  ['esbuild plugin', {}],
  ['bundler options', runtimeOptions],
])('%s bundles share modules from the linked runtime', async (_, options) => {
  const javascript = await bundle(options);
  expect(javascript.length).toBeLessThan(5_000);
  const { runtimeUrl, requests } = await serveRuntime();
  const linked = await linkDataAppBundle({ javascript, runtimeUrl });
  expect(requests).toEqual([runtimePath]);

  const [first, second] = run(linked, javascript).apps;
  expect(Object.keys(first)).toHaveLength(12);
  for (const [name, value] of Object.entries(first)) {
    expect(value, name).toBeDefined();
    expect(second[name], name).toBe(value);
  }
});

test('linking rejects missing and cancelled runtimes', async () => {
  const javascript = await bundle();
  const { runtimeUrl, requests } = await serveRuntime();
  const missing = new URL('/missing.js', runtimeUrl).href;
  await expect(
    linkDataAppBundle({ javascript, runtimeUrl: missing })
  ).rejects.toThrow(
    `Failed to fetch the data app runtime from ${missing} (HTTP 404).`
  );
  await expect(
    linkDataAppBundle({
      javascript,
      runtimeUrl,
      signal: AbortSignal.abort(),
    })
  ).rejects.toThrow('aborted');
  expect(requests).toEqual(['/missing.js']);
});

test('bundles name modules the runtime does not provide', async () => {
  const javascript = await bundle({
    ...runtimeOptions,
    stdin: { contents: `import 'react/compiler-runtime';` },
  });
  expect(() => run(runtimeScript, javascript)).toThrow(
    'The data app runtime does not provide "react/compiler-runtime".'
  );
});

test('the esbuild plugin bundles subpaths the runtime does not provide', async () => {
  const javascript = await bundle({
    stdin: {
      contents: `
        import { c } from 'react/compiler-runtime';
        globalThis.compilerRuntime = c;
      `,
      resolveDir: process.cwd(),
    },
  });
  expect(run(runtimeScript, javascript).compilerRuntime).toBeTypeOf('function');
});

test('the esbuild plugin supports dynamic imports of shared modules', async () => {
  const javascript = await bundle({
    stdin: {
      contents: `
        import { useState } from 'react';
        globalThis.shared = import('react').then(
          react => react.useState === useState
        );
      `,
    },
  });
  expect(await run(runtimeScript, javascript).shared).toBe(true);
});

test('the esbuild plugin preserves existing banners and footers', async () => {
  const javascript = await bundle({
    stdin: { contents: '' },
    banner: { js: 'globalThis.events = ["banner"];' },
    footer: { js: 'globalThis.events.push("footer"); // footer' },
  });
  expect(run(runtimeScript, javascript).events).toEqual(['banner', 'footer']);
});

test('the esbuild plugin resolves shared modules before later plugins', async () => {
  const resolved: string[] = [];
  await bundle({
    plugins: [
      dataAppRuntimePlugin(),
      {
        name: 'record',
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /.*/ }, ({ path }) => {
            resolved.push(path);

            return undefined;
          });
        },
      },
    ],
  });
  expect(resolved).toEqual([]);
});
