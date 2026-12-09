import { spawn } from 'node:child_process';
import { globSync } from 'node:fs';
import {
  mkdtemp,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterAll, beforeAll, expect, test } from 'vitest';

const fixture = resolve('tests/public-api/compiler-messages.types.ts');
const directive = /^\s*\/\/ @ts-expect-error (.+)$/;
let directory: string;
let expected: { line: number; message: string }[];

beforeAll(async () => {
  // Compilers report real paths, and macOS links its temporary directory.
  directory = await mkdtemp(
    join(await realpath(tmpdir()), 'data-app-compiler-messages-')
  );
  await symlink(resolve('node_modules'), join(directory, 'node_modules'));
  const lines = (await readFile(fixture, 'utf8')).split('\n');
  expected = lines.flatMap((text, index) => {
    const message = directive.exec(text)?.[1];
    return message ? [{ line: index + 2, message }] : [];
  });
  // Blank directives so their errors surface on the same lines.
  await writeFile(
    join(directory, 'fixture.ts'),
    lines.map(text => (directive.test(text) ? '' : text)).join('\n')
  );
  await writeFile(
    join(directory, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ESNext',
        module: 'Preserve',
        moduleResolution: 'bundler',
        jsx: 'react-jsx',
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        types: [],
      },
      files: ['fixture.ts'],
    })
  );
});

afterAll(() => rm(directory, { recursive: true, force: true }));

/** Compile the fixture and group each error with its indented details. */
async function compile(compiler: string) {
  const child = spawn(
    process.execPath,
    [resolve(compiler), '--pretty', 'false', '-p', directory],
    { cwd: directory }
  );
  let output = '';
  child.stdout.on('data', chunk => (output += chunk));
  child.stderr.on('data', chunk => (output += chunk));
  await new Promise((done, fail) => {
    child.on('error', fail);
    child.on('close', done);
  });
  return output
    .trim()
    .split(/\n(?! )/)
    .map(text => {
      const line = /^fixture\.ts\((\d+),\d+\): error /.exec(text)?.[1];
      return { line: line ? Number(line) : undefined, text };
    });
}

test.each([
  // The version this repository typechecks with.
  ['TypeScript 7', 'node_modules/typescript/bin/tsc'],
  // The version that the manifest tooling ships, which app validation reports.
  [
    'TypeScript 5.9',
    'packages/data-app-manifest/node_modules/typescript/bin/tsc',
  ],
])(
  '%s explains each mistake on its own line',
  async (_version, compiler) => {
    const errors = await compile(compiler);

    expect(expected.length).toBeGreaterThan(0);
    expect(
      errors.filter(error => !expected.some(({ line }) => line === error.line))
    ).toEqual([]);
    for (const { line, message } of expected)
      expect(
        errors
          .filter(error => error.line === line)
          .map(error => error.text)
          .join('\n'),
        `line ${line}`
      ).toContain(message);
  },
  60_000
);

test('every message the SDK declares has a case here', async () => {
  const declared = new Set<string>();
  for (const path of globSync('packages/*/src/**/*.{ts,tsx}'))
    for (const [, message] of (await readFile(path, 'utf8')).matchAll(
      /readonly\s+'([^']+)'\??\s*:\s*never/g
    ))
      declared.add(message!);

  expect(declared.size).toBeGreaterThan(0);
  expect(
    [...declared].filter(
      message => !expected.some(fixture => fixture.message.includes(message))
    ),
    'Add a case for each message to tests/public-api/compiler-messages.types.ts'
  ).toEqual([]);
});
