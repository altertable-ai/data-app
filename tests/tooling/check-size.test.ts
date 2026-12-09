import { expect, test } from 'vitest';

import { compareSizes, formatSizeResult } from '@/scripts/check-size.lib';

const budgets = {
  'runtime.js': { gzip: 1000, loadedBy: 'every app' },
  'frame.js': { gzip: 1000, loadedBy: 'every frame' },
  'host.js': { gzip: 1000, loadedBy: 'every host' },
};
const sizes: Record<string, number> = {
  'runtime.js': 1001,
  'frame.js': 990,
  'host.js': 900,
};

test('reports files over budget, and budgets that could shrink', () => {
  expect(
    compareSizes(budgets, file => sizes[file] ?? 0).map(formatSizeResult)
  ).toEqual([
    '✗ runtime.js: 1.0 kB of 1.0 kB gzip, loaded by every app. Find what grew, or raise its budget in scripts/size-budgets.json and say why in the PR.',
    '✓ frame.js: 1.0 kB of 1.0 kB gzip',
    '✓ host.js: 0.9 kB of 1.0 kB gzip. Lower its budget to 905 to keep the saving.',
  ]);
});
