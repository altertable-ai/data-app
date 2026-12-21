import { cp, mkdtemp, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { packages } from '@/scripts/packages';

export async function checkout() {
  const root = resolve('.');
  const temporary = await mkdtemp(join(tmpdir(), 'data-app-checkout-'));
  for (const name of [
    'package.json',
    'tsconfig.json',
    'CHANGELOG.md',
    'scripts',
  ])
    await cp(join(root, name), join(temporary, name), { recursive: true });
  await symlink(join(root, 'node_modules'), join(temporary, 'node_modules'));
  for (const { directory } of packages) {
    for (const name of ['src', 'package.json', 'tsconfig.build.json'])
      await cp(join(root, directory, name), join(temporary, directory, name), {
        recursive: true,
      });
    await symlink(
      join(root, directory, 'node_modules'),
      join(temporary, directory, 'node_modules')
    );
  }
  const guides = 'packages/data-app-upgrade/migrations';
  await cp(join(root, guides), join(temporary, guides), { recursive: true });
  return temporary;
}
