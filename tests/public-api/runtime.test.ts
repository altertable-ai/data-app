import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { promisify } from 'node:util';
import { runInContext, createContext } from 'node:vm';

import { linkDataAppBundle } from '@altertable/data-app-embed';
import {
  dataAppBundleOptions,
  dataAppRuntime,
} from '@altertable/data-app-runtime';
import { dataAppRuntimePlugin } from '@altertable/data-app-runtime/esbuild';
import { build, type BuildOptions } from 'esbuild';
import { expect, onTestFinished, test } from 'vitest';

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

const reference = `/*! @altertable/data-app-runtime ${dataAppRuntime.file} ${dataAppRuntime.integrity} */`;

/** Serves one runtime file and records the requested paths. */
async function serveRuntime(script: string, status = 200) {
  const requests: string[] = [];
  const server = createServer((request, response) => {
    requests.push(request.url!);
    const found = request.url === `/${dataAppRuntime.file}`;
    response.writeHead(found ? status : 404).end(found ? script : undefined);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  onTestFinished(() => {
    server.close();
  });
  const { port } = server.address() as AddressInfo;

  return { requests, runtimeBaseUrl: `http://127.0.0.1:${port}/` };
}

test.each([
  ['esbuild plugin', {}],
  ['bundler options', runtimeOptions],
])('%s bundles share modules from the linked runtime', async (_, options) => {
  const javascript = await bundle(options);
  expect(javascript.split('\n')[0]).toBe(reference);
  expect(javascript.length).toBeLessThan(5_000);
  const { runtimeBaseUrl, requests } = await serveRuntime(
    dataAppRuntime.script
  );
  const linked = await linkDataAppBundle({ javascript, runtimeBaseUrl });
  expect(requests).toEqual([`/${dataAppRuntime.file}`]);

  const [first, second] = run(linked, javascript).apps;
  expect(Object.keys(first)).toHaveLength(12);
  for (const [name, value] of Object.entries(first)) {
    expect(value, name).toBeDefined();
    expect(second[name], name).toBe(value);
  }
});

test('self-contained bundles need no runtime request', async () => {
  const { runtimeBaseUrl, requests } = await serveRuntime('');
  const javascript = await bundle({ plugins: [] });
  expect(await linkDataAppBundle({ javascript, runtimeBaseUrl })).toBe(
    javascript
  );
  expect(requests).toEqual([]);
});

test('linking rejects altered, missing, malformed, and cancelled runtimes', async () => {
  const javascript = await bundle();
  const { runtimeBaseUrl, requests } = await serveRuntime('altered');
  await expect(
    linkDataAppBundle({ javascript, runtimeBaseUrl })
  ).rejects.toThrow();
  await expect(
    linkDataAppBundle({
      javascript,
      runtimeBaseUrl: `${runtimeBaseUrl}missing/`,
    })
  ).rejects.toThrow();
  expect(requests).toHaveLength(2);
  await expect(
    linkDataAppBundle({
      javascript: javascript.replace('sha384-', 'sha1-'),
      runtimeBaseUrl,
    })
  ).rejects.toThrow('Invalid data app runtime reference.');
  await expect(
    linkDataAppBundle({
      javascript,
      runtimeBaseUrl,
      signal: AbortSignal.abort(),
    })
  ).rejects.toThrow('aborted');
  expect(requests).toHaveLength(2);
});

test('bundles name modules the runtime does not provide', async () => {
  const javascript = await bundle({
    ...runtimeOptions,
    stdin: { contents: `import 'react/compiler-runtime';` },
  });
  expect(() => run(dataAppRuntime.script, javascript)).toThrow(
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
  expect(run(dataAppRuntime.script, javascript).compilerRuntime).toBeTypeOf(
    'function'
  );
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
  expect(await run(dataAppRuntime.script, javascript).shared).toBe(true);
});

test('the esbuild plugin preserves existing banners and footers', async () => {
  const javascript = await bundle({
    stdin: { contents: '' },
    banner: { js: 'globalThis.events = ["banner"];' },
    footer: { js: 'globalThis.events.push("footer"); // footer' },
  });
  expect(javascript.split('\n')[0]).toBe(reference);
  expect(run(dataAppRuntime.script, javascript).events).toEqual([
    'banner',
    'footer',
  ]);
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

const execute = promisify(execFile);
for (const runtime of ['node', 'bun']) {
  test.each([
    ['valid', 200, false, 'linked'],
    ['corrupt', 200, true, 'rejected'],
    ['missing', 404, false, 'rejected'],
    ['server error', 500, false, 'rejected'],
  ] as const)(
    `${runtime} linking handles %s runtime responses`,
    async (_, status, corrupt, expected) => {
      const { runtimeBaseUrl } = await serveRuntime(
        corrupt ? 'altered' : dataAppRuntime.script,
        status
      );
      const source = `
      import { linkDataAppBundle } from '@altertable/data-app-embed';
      import { dataAppBundleOptions, dataAppRuntime } from '@altertable/data-app-runtime';
      const javascript = dataAppBundleOptions.banner + 'application();';
      try {
        const linked = await linkDataAppBundle({javascript, runtimeBaseUrl: process.env.RUNTIME_TEST_BASE});
        console.log(linked === dataAppRuntime.script + '\\n' + javascript ? 'linked' : 'corrupt');
      } catch { console.log('rejected'); }
    `;
      const { stdout } = await execute(
        runtime,
        [
          ...(runtime === 'node' ? ['--input-type=module'] : []),
          '--eval',
          source,
        ],
        { env: { ...process.env, RUNTIME_TEST_BASE: runtimeBaseUrl } }
      );
      expect(stdout.trim()).toBe(expected);
    }
  );
}
