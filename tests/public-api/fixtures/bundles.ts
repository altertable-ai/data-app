import { join } from 'node:path';

import { dataAppBundleOptions } from '@altertable/data-app-runtime/bundler';
import { dataAppRuntimePlugin } from '@altertable/data-app-runtime/esbuild';
import { build } from 'esbuild';

const entries = {
  'starter-finding-data-app':
    'packages/data-app-examples/templates/starter-finding-data-app/index.tsx',
  'starter-metric-data-app':
    'packages/data-app-examples/templates/starter-metric-data-app/index.tsx',
  'starter-data-app':
    'packages/data-app-examples/templates/starter-data-app/index.tsx',
  bundle: 'tests/public-api/fixtures/bundle-app.tsx',
  'inspection-app': 'tests/public-api/fixtures/inspection-app.tsx',
  'cost-dashboard': 'tests/public-api/fixtures/cost-dashboard.tsx',
  'starter-authoring-features':
    'tests/public-api/fixtures/authoring-features-app.tsx',
  frame: 'tests/public-api/fixtures/bridge-frame.ts',
  annotations: 'tests/public-api/fixtures/annotations-app.tsx',
  'annotation-state': 'tests/public-api/fixtures/annotation-state-app.tsx',
  'content-sizing': 'tests/public-api/fixtures/content-sizing-app.tsx',
  'refresh-app-host': 'tests/public-api/fixtures/refresh-app.tsx',
  'freshness-app-host': 'tests/public-api/fixtures/freshness-app.tsx',
  'refresh-sections-host': 'tests/public-api/fixtures/refresh-sections.tsx',
  diagnostics: 'tests/public-api/fixtures/diagnostics-app.tsx',
} as const;

async function buildRuntimePluginBundle(directory: string) {
  await build({
    entryPoints: [entries.bundle],
    outfile: join(directory, 'runtime-plugin.js'),
    bundle: true,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'error',
    plugins: [dataAppRuntimePlugin()],
  });
}

async function buildRuntimeOptionsBundle(directory: string) {
  const result = await Bun.build({
    entrypoints: [entries.bundle],
    target: 'browser',
    minify: true,
    jsx: { runtime: 'automatic', development: false },
    define: { 'process.env.NODE_ENV': '"production"' },
    ...dataAppBundleOptions,
  });
  await Bun.write(join(directory, 'runtime-options.js'), result.outputs[0]!);
}

async function buildFixtureBundles(directory: string) {
  await Promise.all([
    buildRuntimePluginBundle(directory),
    buildRuntimeOptionsBundle(directory),
    ...Object.entries(entries).map(async ([name, entry]) => {
      const result = await Bun.build({
        entrypoints: [entry],
        target: 'browser',
        format: 'iife',
        sourcemap: name === 'diagnostics' ? 'inline' : 'none',
        define: { 'import.meta.env': '{}' },
      });
      await Bun.write(join(directory, `${name}.js`), result.outputs[0]!);
    }),
  ]);
}

await buildFixtureBundles(process.argv[2]!);
