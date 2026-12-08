import { readFileSync } from 'node:fs';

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
