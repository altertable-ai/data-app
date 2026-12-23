import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import {
  createPathsMatcher,
  getTsconfig,
  type TsConfigJson,
} from 'get-tsconfig';

import { checkoutRoot } from '@/scripts/dev-app-environment';
import { packages } from '@/scripts/packages';

type ImportPaths = Record<string, string[]>;

/** Run a local app's own server against this checkout's packages. */
export async function previewDirectory(
  directory: string,
  environment: Record<string, string | undefined>
) {
  const { validateLakehouseCredentials } =
    await import('@altertable/data-app-bun');
  validateLakehouseCredentials(environment);

  const appConfig = readAppImportPaths(directory);
  const checkoutPaths = checkoutImportPaths();
  const previewConfig = {
    extends: appConfig.configPath,
    compilerOptions: {
      paths: { ...appConfig.paths, ...checkoutPaths },
    },
  } satisfies TsConfigJson;

  // Resolve the app's config before creating the temporary directory so failures leave nothing behind.
  const appBunfig = join(directory, 'bunfig.toml');
  const config = (
    existsSync(appBunfig) ? Bun.TOML.parse(readFileSync(appBunfig, 'utf8')) : {}
  ) as {
    preload?: string[];
    serve?: { static?: { plugins?: string[] } };
  };
  if (config.preload)
    config.preload = config.preload.map(path =>
      Bun.resolveSync(path, directory)
    );
  config.serve ??= {};
  config.serve.static ??= {};
  const appPlugins = (config.serve.static.plugins ?? []).map(path =>
    Bun.resolveSync(path, directory)
  );
  const configDirectory = mkdtempSync(join(tmpdir(), 'data-app-dev-app-'));
  const tsconfig = join(configDirectory, 'tsconfig.json');

  writeFileSync(tsconfig, JSON.stringify(previewConfig));
  // Bun's HTML dev server resolves frontend packages separately from the runtime's
  // tsconfig override. Supply the same checkout resolution through its build hook.
  const plugin = join(configDirectory, 'checkout-plugin.ts');
  writeFileSync(
    plugin,
    `export default {
    name: 'data-app-checkout',
    setup(build) {
      build.onResolve({ filter: /^(?:@altertable\\/data-app(?:-react|-visualization|-embed|-bun|-worker)?|react|react-dom)(?:\\/.*)?$/ },
        ({ path }) => ({ path: Bun.resolveSync(path, ${JSON.stringify(checkoutRoot)}) }));
    },
  };`
  );
  config.serve.static.plugins = [...appPlugins, plugin];
  const bunfig = join(configDirectory, 'bunfig.toml');
  writeFileSync(bunfig, Bun.TOML.stringify(config)!);

  const child = Bun.spawn(
    [
      process.execPath,
      `--tsconfig-override=${tsconfig}`,
      `--config=${bunfig}`,
      '--watch',
      '--no-clear-screen',
      'src/server.ts',
    ],
    {
      cwd: directory,
      env: environment,
      stdout: 'inherit',
      stderr: 'inherit',
      stdin: 'inherit',
    }
  );
  return {
    exited: child.exited.finally(() =>
      rmSync(configDirectory, { recursive: true, force: true })
    ),
    async stop() {
      child.kill();
      await child.exited;
    },
  };
}

function readAppImportPaths(directory: string): {
  configPath: string | undefined;
  paths: ImportPaths;
} {
  const appTsconfig = getTsconfig(directory);
  const matchPaths = appTsconfig ? createPathsMatcher(appTsconfig) : null;
  const patterns = Object.keys(
    appTsconfig?.config.compilerOptions?.paths ?? {}
  );
  // Absolute targets preserve inherited aliases when the override lives elsewhere.
  const paths = matchPaths
    ? Object.fromEntries(
        patterns.map(pattern => [pattern, matchPaths(pattern)])
      )
    : {};
  return { configPath: appTsconfig?.path, paths };
}

function checkoutImportPaths(): ImportPaths {
  const paths: ImportPaths = {};
  for (const { directory, manifest } of packages) {
    for (const [entry, target] of Object.entries(manifest.exports)) {
      const subpath = entry === '.' ? '' : entry.slice(1);
      paths[`${manifest.name}${subpath}`] = [
        resolve(checkoutRoot, directory, target.import),
      ];
    }
  }
  for (const name of ['react', 'react-dom']) {
    const entry = Bun.resolveSync(name, checkoutRoot);
    paths[name] = [entry];
    paths[`${name}/*`] = [join(dirname(entry), '*')];
  }
  return paths;
}
