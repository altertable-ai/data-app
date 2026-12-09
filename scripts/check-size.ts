import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

import { compareSizes, formatSizeResult } from '@/scripts/check-size.lib';
import budgets from '@/scripts/size-budgets.json';

function gzipSize(file: string) {
  if (!existsSync(file))
    throw new Error(`${file} is missing; run \`bun run build\` first.`);
  return gzipSync(readFileSync(file), { level: 9 }).length;
}

const results = compareSizes(budgets, gzipSize);
for (const result of results) console.info(formatSizeResult(result));
if (results.some(result => result.status === 'over')) process.exitCode = 1;
