import { spawn, spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { type Server, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';

const cli = resolve(import.meta.dirname, 'capture.ts');
const hasFfmpeg = spawnSync('which', ['ffmpeg']).status === 0;
const hasFfprobe = spawnSync('which', ['ffprobe']).status === 0;
const roots: string[] = [];
const servers: Server[] = [];
const server = createServer((_request, response) => {
  response.writeHead(200, { 'content-type': 'text/html' });
  response.end(
    `<html><body style="margin:0"><button onclick="document.body.dataset.done='yes'">Open</button></body></html>`
  );
});
let url = '';

beforeAll(async () => {
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});
afterAll(() => {
  server.close();
  for (const repoServer of servers) repoServer.close();
});

function tempDir(prefix: string) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  roots.push(root);
  return root;
}

function capture(args: string[], cwd = tempDir('pr-media-cwd-')) {
  const child = spawn('bun', [cli, ...args], { cwd });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', chunk => (stdout += chunk));
  child.stderr.on('data', chunk => (stderr += chunk));
  return new Promise<{ code: number | null; stdout: string; stderr: string }>(
    done => child.on('close', code => done({ code, stdout, stderr }))
  );
}

function pngSize(path: string) {
  const bytes = readFileSync(path);
  expect(bytes.subarray(1, 4).toString()).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function git(cwd: string, ...args: string[]) {
  return spawnSync('git', args, { cwd, encoding: 'utf8' }).stdout.trim();
}

async function serveRepo(repo: string) {
  const served: string[] = [];
  const repoServer: Server = createServer((request, response) => {
    try {
      const body = readFileSync(
        join(repo, request.url?.slice(1) || 'index.html'),
        'utf8'
      );
      served.push(body);
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>(done => repoServer.listen(0, '127.0.0.1', done));
  servers.push(repoServer);
  const { port } = repoServer.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/`, served };
}

function featureRepo(files: Record<string, string>) {
  const repo = tempDir('pr-media-before-');
  git(repo, 'init', '-q', '-b', 'main');
  git(repo, 'config', 'user.email', 'test@example.com');
  git(repo, 'config', 'user.name', 'Test');
  writeFileSync(
    join(repo, 'index.html'),
    '<body style="background:red">Before</body>'
  );
  writeFileSync(join(repo, 'legacy.html'), 'Legacy');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'Base');
  git(repo, 'switch', '-q', '-c', 'feature');
  rmSync(join(repo, 'legacy.html'));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(repo, name), content);
  }
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'Feature');
  return repo;
}

test('captures a screenshot at the viewport size by default', async () => {
  const out = tempDir('pr-media-out-');
  const run = await capture([
    '--url',
    url,
    '--out',
    out,
    '--name',
    'home',
    '--viewport',
    '400x300',
  ]);

  expect(run.code).toBe(0);
  expect(JSON.parse(run.stdout)).toEqual({ files: [join(out, 'home.png')] });
  expect(pngSize(join(out, 'home.png'))).toEqual({ width: 400, height: 300 });
}, 60_000);

function durationSeconds(path: string) {
  return Number(
    spawnSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'csv=p=0',
        path,
      ],
      { encoding: 'utf8' }
    ).stdout
  );
}

test('names step shots after --name and records a paced screencast', async () => {
  const out = tempDir('pr-media-out-');
  const steps = join(out, 'steps.ts');
  writeFileSync(
    steps,
    `export default async ({ page, shot, click }) => {
      await shot();
      await click(page.getByRole('button', { name: 'Open' }));
      await page.waitForSelector('body[data-done=yes]');
      await shot('open');
    };`
  );
  const run = await capture([
    '--url',
    url,
    '--out',
    out,
    '--name',
    'flow',
    '--steps',
    steps,
    '--video',
  ]);

  expect(run.code).toBe(0);
  const video = hasFfmpeg ? 'flow.mp4' : 'flow.webm';
  expect(JSON.parse(run.stdout).files).toEqual(
    ['flow.png', 'flow-open.png', video].map(name => join(out, name))
  );
  if (hasFfmpeg) {
    expect(readFileSync(join(out, 'flow.mp4')).subarray(4, 8).toString()).toBe(
      'ftyp'
    );
  }
  if (hasFfmpeg && hasFfprobe) {
    expect(durationSeconds(join(out, 'flow.mp4'))).toBeGreaterThan(3);
  }
}, 60_000);

test('runs step actions at full speed without a video', async () => {
  const out = tempDir('pr-media-out-');
  const steps = join(out, 'steps.ts');
  writeFileSync(
    steps,
    `export default async ({ page, shot, click, pause }) => {
      const startedAt = performance.now();
      await click(page.getByRole('button', { name: 'Open' }));
      await pause(5000);
      await page.waitForSelector('body[data-done=yes]');
      if (performance.now() - startedAt > 1000) throw new Error('paced');
      await shot();
    };`
  );
  const run = await capture(['--url', url, '--out', out, '--steps', steps]);

  expect(run.code).toBe(0);
  expect(JSON.parse(run.stdout).files).toEqual([join(out, 'capture.png')]);
}, 60_000);

test('types over the existing value like fill', async () => {
  const out = tempDir('pr-media-out-');
  const steps = join(out, 'steps.ts');
  writeFileSync(
    steps,
    `export default async ({ page, type }) => {
      await page.setContent('<input aria-label="Name" value="Old name">');
      const input = page.getByLabel('Name');
      await type(input, 'New name');
      const value = await input.inputValue();
      if (value !== 'New name') throw new Error('Got ' + value);
    };`
  );
  const run = await capture(['--url', url, '--out', out, '--steps', steps]);

  expect(run.stderr).toBe('');
  expect(run.code).toBe(0);
}, 60_000);

test('defaults output to the Git dir so media stays out of the worktree', async () => {
  const repo = tempDir('pr-media-repo-');
  spawnSync('git', ['init', '-q', repo]);
  const run = await capture(['--url', url], repo);

  expect(run.code).toBe(0);
  expect(JSON.parse(run.stdout).files).toEqual([
    join(repo, '.git', 'pr-media', 'capture.png'),
  ]);
  expect(
    spawnSync('git', ['-C', repo, 'status', '--porcelain']).stdout.toString()
  ).toBe('');
}, 60_000);

test('reports usage errors', async () => {
  const missingUrl = await capture([]);
  expect(missingUrl.code).toBe(2);
  expect(missingUrl.stderr).toContain('--url is required');

  const badViewport = await capture(['--url', url, '--viewport', 'wide']);
  expect(badViewport.code).toBe(2);
  expect(badViewport.stderr).toContain('--viewport must look like 1440x900');
});

test('refuses to overwrite a shot from the same run', async () => {
  const out = tempDir('pr-media-out-');
  const steps = join(out, 'steps.ts');
  writeFileSync(
    steps,
    `export default async ({ shot }) => { await shot('open'); await shot('open'); };`
  );
  const run = await capture([
    '--url',
    url,
    '--out',
    out,
    '--name',
    'flow',
    '--steps',
    steps,
  ]);

  expect(run.code).toBe(2);
  expect(run.stderr).toContain('already saved');
}, 60_000);

test('captures before shots from the merge base, then restores the branch', async () => {
  const repo = featureRepo({
    'index.html': '<body style="background:blue">After</body>',
  });
  const { url: repoUrl, served } = await serveRepo(repo);
  const out = tempDir('pr-media-out-');
  const steps = join(out, 'steps.ts');
  writeFileSync(
    steps,
    `export default async ({ page, shot }) => {
      await shot();
      await page.goto(new URL('legacy.html', page.url()).href);
      await shot('legacy');
    };`
  );
  const run = await capture(
    [
      '--url',
      repoUrl,
      '--out',
      out,
      '--name',
      'home',
      '--steps',
      steps,
      '--before',
      '--base',
      'main',
    ],
    repo
  );

  expect(run.code).toBe(0);
  expect(JSON.parse(run.stdout).files).toEqual(
    [
      'before-home.png',
      'before-home-legacy.png',
      'home.png',
      'home-legacy.png',
    ].map(name => join(out, name))
  );
  expect([...new Set(served)]).toEqual([
    '<body style="background:red">Before</body>',
    'Legacy',
    '<body style="background:blue">After</body>',
  ]);
  expect(readFileSync(join(out, 'before-home.png'))).not.toEqual(
    readFileSync(join(out, 'home.png'))
  );
  expect(git(repo, 'branch', '--show-current')).toBe('feature');
  expect(git(repo, 'status', '--porcelain')).toBe('');
  expect(run.stderr).not.toContain('identical');
}, 60_000);

test.skipIf(!hasFfmpeg || !hasFfprobe)(
  'composes before and after recordings into one side-by-side video',
  async () => {
    const repo = featureRepo({
      'index.html': '<body style="background:blue">After</body>',
    });
    const { url: repoUrl } = await serveRepo(repo);
    const out = tempDir('pr-media-out-');
    const steps = join(out, 'steps.ts');
    writeFileSync(
      steps,
      `export default async ({ shot, note }) => { await shot(); note('Ready'); };`
    );
    const run = await capture(
      [
        '--url',
        repoUrl,
        '--out',
        out,
        '--name',
        'home',
        '--steps',
        steps,
        '--viewport',
        '400x300',
        '--video',
        '--before',
        '--base',
        'main',
      ],
      repo
    );

    expect(run.code).toBe(0);
    const video = join(out, 'compare-home.mp4');
    expect(JSON.parse(run.stdout).files).toEqual([
      join(out, 'before-home.png'),
      join(out, 'home.png'),
      video,
    ]);
    expect(
      spawnSync(
        'ffprobe',
        [
          '-v',
          'error',
          '-show_entries',
          'stream=width,height',
          '-of',
          'csv=p=0',
          video,
        ],
        { encoding: 'utf8' }
      ).stdout.trim()
    ).toBe('880,384');
    expect(durationSeconds(video)).toBeGreaterThan(2);
  },
  60_000
);

test('keeps staged and unstaged changes across --before', async () => {
  const repo = featureRepo({ 'index.html': 'After', 'notes.md': 'Notes' });
  const { url: repoUrl, served } = await serveRepo(repo);
  writeFileSync(join(repo, 'notes.md'), 'Staged notes');
  git(repo, 'add', 'notes.md');
  writeFileSync(join(repo, 'index.html'), 'Work in progress');
  const run = await capture(
    [
      '--url',
      repoUrl,
      '--out',
      tempDir('pr-media-out-'),
      '--before',
      '--base',
      'main',
    ],
    repo
  );

  expect(run.code).toBe(0);
  expect([...new Set(served)]).toEqual([
    '<body style="background:red">Before</body>',
    'Work in progress',
  ]);
  expect(git(repo, 'branch', '--show-current')).toBe('feature');
  expect(git(repo, 'diff', '--cached', '--name-only')).toBe('notes.md');
  expect(git(repo, 'diff', '--name-only')).toBe('index.html');
  expect(readFileSync(join(repo, 'index.html'), 'utf8')).toBe(
    'Work in progress'
  );
  expect(git(repo, 'for-each-ref', 'refs/pr-media')).toBe('');
  expect(git(repo, 'stash', 'list')).toBe('');
}, 60_000);

test('compares uncommitted changes with HEAD when the branch has no commits', async () => {
  const repo = featureRepo({ 'index.html': 'After' });
  git(repo, 'switch', '-q', 'main');
  writeFileSync(join(repo, 'index.html'), 'Work in progress');
  const { url: repoUrl, served } = await serveRepo(repo);
  const run = await capture(
    [
      '--url',
      repoUrl,
      '--out',
      tempDir('pr-media-out-'),
      '--before',
      '--base',
      'main',
    ],
    repo
  );

  expect(run.code).toBe(0);
  expect([...new Set(served)]).toEqual([
    '<body style="background:red">Before</body>',
    'Work in progress',
  ]);
  expect(readFileSync(join(repo, 'index.html'), 'utf8')).toBe(
    'Work in progress'
  );
}, 60_000);

test('refuses --before when there is nothing to compare', async () => {
  const repo = featureRepo({ 'index.html': 'After' });
  git(repo, 'switch', '-q', 'main');
  const run = await capture(['--url', url, '--before', '--base', 'main'], repo);

  expect(run.code).toBe(2);
  expect(run.stderr).toContain('nothing to compare');
});

test('warns when before and after shots are identical', async () => {
  const repo = featureRepo({ 'README.md': 'Docs only' });
  const { url: repoUrl } = await serveRepo(repo);
  const out = tempDir('pr-media-out-');
  const run = await capture(
    ['--url', repoUrl, '--out', out, '--before', '--base', 'main'],
    repo
  );

  expect(run.code).toBe(0);
  expect(run.stderr).toContain('Before and after shots are identical');
}, 60_000);

test('restores the branch and its changes when interrupted on the base', async () => {
  const repo = featureRepo({ 'index.html': 'After' });
  const { url: repoUrl } = await serveRepo(repo);
  writeFileSync(join(repo, 'index.html'), 'Work in progress');
  const child = spawn(
    'bun',
    [
      cli,
      '--url',
      repoUrl,
      '--before',
      '--base',
      'main',
      '--out',
      tempDir('pr-media-out-'),
    ],
    { cwd: repo }
  );
  const exited = new Promise<number | null>(done => child.on('close', done));
  while (git(repo, 'rev-parse', '--abbrev-ref', 'HEAD') !== 'HEAD') {
    await new Promise(done => setTimeout(done, 50));
  }
  child.kill('SIGINT');

  expect(await exited).toBe(130);
  expect(git(repo, 'branch', '--show-current')).toBe('feature');
  expect(readFileSync(join(repo, 'index.html'), 'utf8')).toBe(
    'Work in progress'
  );
  expect(git(repo, 'for-each-ref', 'refs/pr-media')).toBe('');
}, 60_000);
