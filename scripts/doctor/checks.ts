import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';

import {
  type Check,
  type DoctorContext,
  automatic,
  fail,
  instruction,
  manual,
  pass,
  warn,
} from '@/scripts/doctor/check';

type Manifest = Partial<{
  name: string;
  version: string;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}>;

const INSTALL = automatic(['bun', 'install', '--frozen-lockfile']);
// Ranges, aliases, and Git or file dependencies do not equal a version.
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/;
// Build output, installs, and temporary build configuration are not inputs.
const IGNORED_ENTRIES = /^(?:dist|node_modules|\..*)$/;
// `scripts/build.ts` copies authoring material into this package; it is output.
const GENERATED_PATHS = new Set(
  ['docs', 'AGENTS.md', 'CONTRIBUTING.md', 'REFERENCE.md'].map(name =>
    join('packages', 'data-app', name)
  )
);

/** Same major and minor, and at least the pinned patch. */
function isCompatible(running: string, pinned: string) {
  const [major, minor, patch = 0] = running.split('.').map(Number);
  const [pinnedMajor, pinnedMinor, pinnedPatch = 0] = pinned
    .split('.')
    .map(Number);
  return major === pinnedMajor && minor === pinnedMinor && patch >= pinnedPatch;
}

function pinnedVersion(root: string, file: string) {
  return readFileSync(join(root, file), 'utf8').trim();
}

function readManifest(path: string) {
  return JSON.parse(readFileSync(path, 'utf8')) as Manifest;
}

function runCommand({ root, env }: DoctorContext, command: string[]) {
  const [executable = '', ...args] = command;
  return spawnSync(executable, args, {
    cwd: root,
    env,
    encoding: 'utf8',
    timeout: 15_000,
  });
}

function commandOutput(context: DoctorContext, command: string[]) {
  const result = runCommand(context, command);
  return result.status === 0 ? result.stdout.trim() : undefined;
}

function summarize(items: readonly string[], limit = 3) {
  const more = items.length > limit ? ` +${items.length - limit} more` : '';
  return items.slice(0, limit).join(', ') + more;
}

/** The newest modification time among files under `path`, skipping build output. */
async function newestFile(root: string, path: string): Promise<number> {
  const info = await stat(join(root, path)).catch(() => undefined);
  if (!info) return 0;
  if (!info.isDirectory()) return info.mtimeMs;
  const entries = await readdir(join(root, path));
  const times = await Promise.all(
    entries
      .map(entry => join(path, entry))
      .filter(
        entry =>
          !IGNORED_ENTRIES.test(basename(entry)) && !GENERATED_PATHS.has(entry)
      )
      .map(entry => newestFile(root, entry))
  );
  return Math.max(0, ...times);
}

export const bunCheck: Check = {
  name: 'Bun',
  run({ root, bunVersion }) {
    const pinned = pinnedVersion(root, '.bun-version');
    if (isCompatible(bunVersion, pinned))
      return pass(`Bun ${bunVersion} (.bun-version pins ${pinned})`);
    return warn(
      `Bun ${bunVersion} runs this checkout; .bun-version pins ${pinned}`,
      manual([
        'bash',
        '-c',
        `curl -fsSL https://bun.sh/install | bash -s bun-v${pinned}`,
      ])
    );
  },
};

export const nodeCheck: Check = {
  name: 'Node.js',
  run(context) {
    const pinned = pinnedVersion(context.root, '.node-version');
    const fix = instruction(`install Node.js ${pinned}`);
    const running = commandOutput(context, ['node', '--version'])?.replace(
      /^v/,
      ''
    );
    if (running === undefined)
      return warn(`node is not on PATH; .node-version pins ${pinned}`, fix);
    if (isCompatible(running, pinned))
      return pass(`Node.js ${running} (.node-version pins ${pinned})`);
    return warn(
      `Node.js ${running} is on PATH; .node-version pins ${pinned}`,
      fix
    );
  },
};

export const dependenciesCheck: Check = {
  name: 'Dependencies',
  async run({ root }) {
    if (!existsSync(join(root, 'node_modules')))
      return fail('node_modules is missing', INSTALL);
    const manifest = readManifest(join(root, 'package.json'));
    const dependencies = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
    };
    const outdated = Object.entries(dependencies).flatMap(
      ([name, specifier]) => {
        const path = join(root, 'node_modules', name, 'package.json');
        const installed = existsSync(path)
          ? readManifest(path).version
          : undefined;
        const matches = EXACT_VERSION.test(specifier)
          ? installed === specifier
          : installed !== undefined;
        return matches ? [] : [name];
      }
    );
    if (outdated.length > 0)
      return fail(
        `node_modules is out of sync with package.json: ${summarize(outdated)}`,
        INSTALL
      );
    return pass(
      `${Object.keys(dependencies).length} packages match package.json`
    );
  },
};

export const packageBuildCheck: Check = {
  name: 'Package builds',
  needs: [dependenciesCheck],
  async run({ root }) {
    const directories = (await readdir(join(root, 'packages'))).filter(
      directory => existsSync(join(root, 'packages', directory, 'package.json'))
    );
    const stale = await Promise.all(
      directories.map(async directory => {
        const path = join('packages', directory);
        const built = await newestFile(root, join(path, 'dist'));
        const changed = await newestFile(root, path);
        return built === 0 || changed > built ? [directory] : [];
      })
    );
    const packages = stale.flat();
    if (packages.length > 0)
      return fail(
        `dist is missing or older than its source: ${summarize(packages)}`,
        automatic(['bun', 'run', 'build'])
      );
    return pass(`${directories.length} packages are built from current source`);
  },
};

const testBrowserCheck: Check = {
  name: 'Test browser',
  needs: [dependenciesCheck],
  async run({ root }) {
    const playwright = join(root, 'node_modules', 'playwright', 'index.mjs');
    const { chromium } = (await import(playwright)) as {
      chromium: { executablePath(): string };
    };
    if (existsSync(chromium.executablePath()))
      return pass('Chromium is installed for Playwright');
    return warn(
      'Chromium is missing; browser tests cannot run',
      manual(['bash', 'scripts/install-test-browser.sh'])
    );
  },
};

const DOCKER_NEEDED_BY = 'SQL-backed browser tests and the Playground need it';

export const dockerCheck: Check = {
  name: 'Docker',
  run(context) {
    const result = runCommand(context, ['docker', 'info']);
    if (result.status === 0) return pass('Docker is running');
    if (result.error)
      return warn(
        `Docker is not installed; ${DOCKER_NEEDED_BY}`,
        instruction('install Docker')
      );
    return warn(
      `Docker is installed but its daemon is not running; ${DOCKER_NEEDED_BY}`,
      instruction(
        context.platform === 'linux'
          ? 'start the daemon: `sudo systemctl start docker`, or run `dockerd &` as root where there is no service manager'
          : 'open Docker Desktop'
      )
    );
  },
};

/** Report order. Checks run concurrently; `needs` decides what waits for what. */
export const checks: readonly Check[] = [
  bunCheck,
  nodeCheck,
  dependenciesCheck,
  packageBuildCheck,
  testBrowserCheck,
  dockerCheck,
];
