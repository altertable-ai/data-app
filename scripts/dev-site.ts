import { resolve } from 'node:path';

import { startSqlMock } from '@/tests/fixtures/sql-mock';

const root = resolve(import.meta.dir, '..');
const sites = ['components', 'charts', 'playground'];
const site = process.argv[2] ?? '';
if (!sites.includes(site)) {
  console.error(`Usage: bun run dev:<${sites.join('|')}>`);
  process.exit(1);
}

const sqlMock = site === 'playground' ? await startSqlMock() : undefined;
// Sites and linked consumers share one package watcher per checkout.
const packages = Bun.spawn([process.execPath, 'scripts/dev.ts'], {
  cwd: root,
  stdout: 'pipe',
  stderr: 'inherit',
});
let server: Bun.Subprocess | undefined;
let stopping = false;
let failed = false;

async function stopServer() {
  const running = server;
  server = undefined;
  running?.kill();
  await running?.exited;
}

/** Restart after each package build: Bun caches the previous build's modules. */
async function restartServer() {
  await stopServer();
  if (stopping) return;
  const started = Bun.spawn([process.execPath, `dev/${site}/server.ts`], {
    cwd: root,
    env: { ...process.env, ...sqlMock?.environment },
    stdout: 'inherit',
    stderr: 'inherit',
  });
  server = started;
  void started.exited.then(() => {
    if (server !== started) return;
    failed = true;
    packages.kill();
  });
}

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    stopping = true;
    packages.kill();
  });

const decoder = new TextDecoder();
let output = '';
for await (const chunk of packages.stdout) {
  output += decoder.decode(chunk, { stream: true });
  const lines = output.split('\n');
  output = lines.pop()!;
  for (const line of lines) {
    console.log(line);
    if (line.startsWith('DATA_APP_DEV {"event":"ready"')) await restartServer();
  }
}

const exitCode = await packages.exited;
await stopServer();
await sqlMock?.stop();
process.exit(stopping ? 0 : failed ? 1 : exitCode);
