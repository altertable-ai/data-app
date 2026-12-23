import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

import { compareSizes, formatSizeResult } from '@/scripts/check-size.lib';
import { measureImport } from '@/scripts/import-size';
import budgets from '@/scripts/size-budgets.json';

function gzipSize(file: string) {
  if (!existsSync(file))
    throw new Error(`${file} is missing; run \`bun run build\` first.`);
  return gzipSync(readFileSync(file), { level: 9 }).length;
}

const imports = new Map(
  await Promise.all(
    Object.keys(budgets.imports).map(async name => {
      const { gzip } = await measureImport(
        '@altertable/data-app-visualization',
        [name]
      );
      return [name, gzip] as const;
    })
  )
);

const results = [
  ...compareSizes(budgets.files, gzipSize),
  ...compareSizes(budgets.imports, name => imports.get(name)!),
];
for (const result of results) console.info(formatSizeResult(result));
if (results.some(result => result.status === 'over')) process.exitCode = 1;
