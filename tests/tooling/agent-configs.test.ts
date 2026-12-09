import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test } from 'vitest';

import workspace from '@/package.json';

type LaunchConfig = {
  configurations: { name: string; port: number; runtimeArgs: string[] }[];
};

const { configurations } = JSON.parse(
  readFileSync('.claude/launch.json', 'utf8')
) as LaunchConfig;
const codex = readFileSync('.codex/environments/environment.toml', 'utf8');
const [codexSetup = '', ...codexActions] = codex.split('[[actions]]');

function scriptsIn(command: string) {
  return [...command.matchAll(/\bbun run ([\w:-]+)/g)].map(
    ([, script = '']) => script
  );
}

test('Claude starts servers that Codex can also run', () => {
  const codexServers = codexActions
    .filter(action => action.includes('icon = "run"'))
    .flatMap(scriptsIn);
  for (const { name } of configurations) expect(codexServers).toContain(name);
});

test('every Claude server sets up the checkout, then runs the script it is named after', () => {
  for (const { name, runtimeArgs } of configurations)
    expect(scriptsIn(runtimeArgs.join(' '))).toEqual(['setup', name]);
});

test('every Claude server stops when setup fails', () => {
  // A stub `bun` that fails setup and records every script it is asked to run.
  const bin = mkdtempSync(join(tmpdir(), 'launch-'));
  const calls = join(bin, 'calls');
  writeFileSync(
    join(bin, 'bun'),
    `#!/bin/sh\necho "$2" >> '${calls}'\n[ "$2" = setup ] && exit 17\nexit 0\n`
  );
  chmodSync(join(bin, 'bun'), 0o755);
  for (const { runtimeArgs } of configurations) {
    writeFileSync(calls, '');
    const { status } = spawnSync('sh', runtimeArgs, {
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}` },
    });
    expect(status).toBe(17);
    expect(readFileSync(calls, 'utf8').trim().split('\n')).toEqual(['setup']);
  }
});

test('the Claude gallery server uses the port the gallery listens on', () => {
  const gallery = readFileSync('scripts/dev-gallery.ts', 'utf8');
  const port = /DATA_APP_GALLERY_PORT \?\? (\d+)/.exec(gallery)?.[1];
  expect(configurations.find(({ name }) => name === 'dev:gallery')?.port).toBe(
    Number(port)
  );
});

test('Codex sets up new worktrees with scripts that exist', () => {
  expect(scriptsIn(codexSetup)).toEqual(['setup']);
  for (const script of scriptsIn(codex))
    expect(Object.keys(workspace.scripts)).toContain(script);
});
