import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { copyExample, dataAppExamples } from '@altertable/data-app-examples';

const root = resolve(import.meta.dir, '..');
const starters = dataAppExamples.filter(example => example.mode === 'local');

// Verify every local starter against the installed workspace packages.
for (const { id } of starters) {
  const child = Bun.spawn(['bun', 'run', 'check'], {
    cwd: resolve(root, 'packages/data-app-examples/templates', id),
    stdout: 'inherit',
    stderr: 'inherit',
  });
  if ((await child.exited) !== 0) throw new Error(`${id} check failed.`);
}

// Linked consumers must also omit the build output just created in the source template.
const temporary = await mkdtemp(join(tmpdir(), 'data-app-starter-'));
try {
  for (const { id } of starters) {
    const destination = join(temporary, id);
    await copyExample(id, destination);
    assert(existsSync(join(destination, '.gitignore')));
    assert(existsSync(join(destination, 'package.json')));
    assert(!existsSync(join(destination, 'dist')));
    assert(!existsSync(join(destination, 'node_modules')));
  }
} finally {
  await rm(temporary, { recursive: true, force: true });
}
