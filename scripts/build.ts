import { cp, mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';

import { build } from 'tsdown';

import { buildMigrationGuides } from '@/scripts/build-migration-guides';
import { staging, declarationConfig, cleanStaging } from '@/scripts/dev-paths';
import { packages } from '@/scripts/packages';
import { writeVisualizationSchemas } from '@/scripts/visualization-schemas';

// Package scripts can also invoke this runner from their own directory.
const root = resolve(import.meta.dir, '..');
process.chdir(root);
const selected = process.argv
  .slice(2)
  .find(argument => !argument.startsWith('--'));
if (selected && !packages.some(pkg => pkg.directory === `packages/${selected}`))
  throw new Error(`Unknown package: ${selected}`);
const development = process.argv.includes('--development');
if (development)
  for (const { directory } of packages) await cleanStaging(directory);

if (!selected && !development) {
  const build = Bun.spawn(
    ['bun', 'run', '--filter', '@altertable/*', 'build'],
    {
      cwd: root,
      stdout: 'inherit',
      stderr: 'inherit',
    }
  );
  if ((await build.exited) !== 0) throw new Error('Workspace build failed.');
  process.exit(0);
}

const buildTargets = new Map<string, 'bun' | 'node'>([
  ['@altertable/data-app-bun', 'bun'],
  ['@altertable/data-app-examples', 'node'],
  ['@altertable/data-app-manifest', 'node'],
  ['@altertable/data-app-upgrade', 'node'],
]);

const aliases: Record<string, string> = {};
const declarationPaths: Record<string, string[]> = {};

async function bundle(options: Parameters<typeof Bun.build>[0]) {
  return Bun.build({
    ...options,
    plugins: [
      ...(options.plugins ?? []),
      ...(development ? [stagedWorkspace(options.external)] : []),
    ],
  });
}

function stagedWorkspace(external: string[] = []): Bun.BunPlugin {
  return {
    name: 'staged-workspace',
    setup(builder) {
      builder.onResolve({ filter: /^@altertable\// }, ({ path }) => {
        if (external.some(name => path === name || path.startsWith(`${name}/`)))
          return { path, external: true };
        if (aliases[path]) return { path: aliases[path] };
        return undefined;
      });
    },
  };
}

/** One script has nothing to load later. Bun would still keep each `onDemand`
 * module apart by wrapping every module it shares with the rest, which costs the
 * hosted runtime 8 kB, so link them. */
const linkOnDemand: Bun.BunPlugin = {
  name: 'link-on-demand',
  setup(builder) {
    builder.onLoad(
      { filter: /\/data-app[^/]*\/(?:.*\/)?(?:src|dist)\/.*\.(?:js|tsx?)$/ },
      async ({ path }) => {
        const imports: string[] = [];
        const source = (await Bun.file(path).text()).replace(
          /\bonDemand\(\s*\(\) => import\((['"][^'"]+['"])\)\s*\)/g,
          (_, specifier: string) => {
            const name = `linked${imports.length}`;
            imports.push(`import * as ${name} from ${specifier};`);
            return `onDemand(async () => ${name}, () => ${name})`;
          }
        );
        if (/=> import\(/.test(source))
          throw new Error(
            `${path} loads code that one script cannot link. Write it as onDemand(() => import('./file')).`
          );
        return {
          contents: `${imports.join('')}${source}`,
          loader: extname(path).slice(1) as 'js' | 'ts' | 'tsx',
        };
      }
    );
  },
};

async function inline(entrypoint: string, define: Record<string, string> = {}) {
  const result = await bundle({
    entrypoints: [entrypoint],
    target: 'browser',
    format: 'iife',
    minify: true,
    jsx: { runtime: 'automatic', development: false },
    define: { 'process.env.NODE_ENV': '"production"', ...define },
    plugins: [linkOnDemand],
  });
  return result.outputs[0]!.text();
}

async function bundleStyles(entrypoint: string) {
  const { outputs } = await bundle({
    entrypoints: [entrypoint],
    target: 'browser',
    minify: !development,
  });
  const stylesheet = outputs.find(output => output.path.endsWith('.css'));
  if (!stylesheet) throw new Error(`Missing stylesheet: ${entrypoint}`);
  return stylesheet.text();
}

/** The page with its module script bundled into it. */
async function inlineScript(page: string, source: string) {
  const script = (await inline(resolve(page, '..', source))).replace(
    /<\/script/gi,
    '<\\/script'
  );
  return (await Bun.file(page).text()).replace(
    `<script type="module" src="./${source}"></script>`,
    () => `<script>${script}</script>`
  );
}

for (const { directory, manifest } of packages) {
  if (selected && directory !== `packages/${selected}`) continue;
  const outdir = development
    ? resolve(staging(directory), 'dist')
    : `${directory}/dist`;
  if (development) {
    // Matching package exports let TypeScript name inferred types from staged
    // dependencies without leaking temporary paths into public declarations.
    await mkdir(staging(directory), { recursive: true });
    await cp(
      resolve(directory, 'package.json'),
      resolve(staging(directory), 'package.json')
    );
  }
  await rm(outdir, { recursive: true, force: true });
  if (!development && manifest.name === '@altertable/data-app') {
    for (const name of [
      'docs',
      'AGENTS.md',
      'CONTRIBUTING.md',
      'REFERENCE.md',
    ]) {
      await rm(`${directory}/${name}`, { recursive: true, force: true });
      await cp(name, `${directory}/${name}`, { recursive: true });
    }
  }
  const define: Record<string, string> = {};
  if (manifest.name === '@altertable/data-app-upgrade') {
    define.DATA_APP_SDK_VERSION = JSON.stringify(manifest.version);
    define.DATA_APP_MIGRATION_HISTORY = JSON.stringify(
      await buildMigrationGuides(directory, outdir, manifest.version)
    );
  }
  const external = [
    ...Object.keys('dependencies' in manifest ? manifest.dependencies : {}),
    ...Object.keys(
      'peerDependencies' in manifest ? manifest.peerDependencies : {}
    ),
  ];
  if (manifest.name === '@altertable/data-app-embed') {
    const bootstrap = await inline(`${directory}/src/standalone.ts`);
    define.DATA_APP_BOOTSTRAP = JSON.stringify(bootstrap);
  }
  if (manifest.name === '@altertable/data-app-runtime') {
    const script = await inline(`${directory}/src/index.ts`, {
      'import.meta.env': '{}',
    });
    await Bun.write(resolve(outdir, 'index.js'), script);
    define.DATA_APP_RUNTIME_VERSION = JSON.stringify(manifest.version);
  }
  if (manifest.name === '@altertable/data-app-react') {
    for (const [constant, entry] of Object.entries({
      DATA_APP_STYLES: 'styles.css',
      ANNOTATION_STYLES: 'annotations/styles.css',
    })) {
      define[constant] = JSON.stringify(
        await bundleStyles(`${directory}/src/${entry}`)
      );
    }
  }
  if (manifest.name === '@altertable/data-app-bun') {
    define.DATA_APP_PREVIEW_HTML = JSON.stringify(
      await inlineScript(`${directory}/src/preview/host.html`, 'host.tsx')
    );
  }
  if (manifest.name === '@altertable/data-app-visualization') {
    const [page, styles] = await Promise.all([
      inlineScript(`${directory}/src/html-page.html`, 'html-page.tsx'),
      bundleStyles(`${directory}/src/styles.css`),
    ]);
    define.VISUALIZATION_HTML = JSON.stringify(
      page.replace(
        '<link rel="stylesheet" href="./styles.css" />',
        () => `<style>${styles}</style>`
      )
    );
  }
  const targets: readonly { import: string; types?: string }[] = Object.values(
    manifest.exports
  );
  // Stylesheet exports are bundled from the same path under src.
  for (const target of targets.filter(target =>
    target.import.endsWith('.css')
  )) {
    const name = target.import.slice('./dist/'.length);
    await Bun.write(
      resolve(outdir, name),
      await bundleStyles(resolve(directory, 'src', name))
    );
  }
  const entry = Object.fromEntries(
    targets
      .filter(target => target.import.endsWith('.js'))
      .map(target => {
        const name = target.import.slice('./dist/'.length).replace(/\.js$/, '');
        return [name, resolve(directory, 'src', `${name}.ts`)];
      })
  );
  const specialized =
    manifest.name === '@altertable/data-app-bun' ||
    manifest.name === '@altertable/data-app-worker';
  if (specialized) {
    await bundle({
      entrypoints: Object.values(entry),
      root: `${directory}/src`,
      outdir,
      target: buildTargets.get(manifest.name) ?? 'browser',
      jsx: { runtime: 'automatic', development: false },
      format: 'esm',
      splitting: manifest.name !== '@altertable/data-app-worker',
      external,
      define,
      naming: {
        entry: '[dir]/[name].[ext]',
        chunk: 'chunks/[name]-[hash].[ext]',
      },
      sourcemap: 'external',
    });
  }
  let tsconfig = 'tsconfig.build.json';
  if (development) {
    tsconfig = declarationConfig(directory);
    await writeFile(
      tsconfig,
      JSON.stringify({
        extends: resolve(directory, 'tsconfig.build.json'),
        compilerOptions: {
          rootDir: resolve(directory, 'src'),
          paths: { '@/*': [resolve(root, '*')], ...declarationPaths },
        },
      })
    );
  }
  await build({
    config: false,
    cwd: resolve(directory),
    entry,
    outDir: resolve(outdir),
    tsconfig,
    platform: buildTargets.has(manifest.name) ? 'node' : 'browser',
    target: false,
    fixedExtension: false,
    format: 'esm',
    clean: false,
    // One output module per source module, so that a consumer's bundler drops the
    // modules it does not use, along with what they import and run on load.
    unbundle: true,
    // As every manifest's `sideEffects` declares; otherwise a module that only
    // re-exports would import its sources again for effects they do not have.
    treeshake: { moduleSideEffects: false },
    deps: { neverBundle: true },
    define,
    dts: {
      generator: 'tsgo',
      tsgo: { path: resolve('node_modules/.bin/tsc') },
      emitDtsOnly: specialized,
    },
    sourcemap: true,
    outputOptions: {
      entryFileNames: chunk =>
        chunk.name.endsWith('.d') ? 'types/[name].ts' : '[name].js',
    },
  });
  if (manifest.name === '@altertable/data-app-visualization') {
    await writeVisualizationSchemas(
      directory,
      resolve(outdir, 'visualizations')
    );
  }
  if (development) {
    await rm(tsconfig);
    for (const [subpath, target] of Object.entries(
      manifest.exports as Record<string, { import: string; types?: string }>
    )) {
      const name = manifest.name + subpath.slice(1);
      aliases[name] = resolve(outdir, target.import.slice('./dist/'.length));
      if (target.types)
        declarationPaths[name] = [
          resolve(outdir, target.types.slice('./dist/'.length)),
        ];
    }
  }
}
if (development) {
  // Publish dependencies before entries, retaining old hashed chunks for in-flight
  // consumers. Rename each file so readers never see partially written output.
  const pending: { source: string; target: string; entry: boolean }[] = [];
  for (const { directory, manifest } of packages) {
    const source = resolve(staging(directory), 'dist');
    const entries = new Set(
      Object.values(manifest.exports).map(target =>
        target.import.slice('./dist/'.length)
      )
    );
    for (const file of await readdir(source, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (!file.isFile()) continue;
      const relative = resolve(file.parentPath, file.name).slice(
        source.length + 1
      );
      pending.push({
        source: resolve(source, relative),
        target: resolve(directory, 'dist', relative),
        entry: entries.has(relative),
      });
    }
  }
  pending.sort((a, b) => Number(a.entry) - Number(b.entry));
  for (const { source, target } of pending) {
    await mkdir(resolve(target, '..'), { recursive: true });
    await rename(source, target);
  }
  for (const { directory } of packages) await cleanStaging(directory);
}
