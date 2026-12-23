import * as visualization from '@altertable/data-app-visualization';
import { expect, test } from 'vitest';

import { measureImport } from '@/scripts/import-size';

const specifier = '@altertable/data-app-visualization';

test('a page that uses every export starts without the default menu or the shapes of countries', async () => {
  const { modules } = await measureImport(
    specifier,
    Object.keys(visualization)
  );
  expect(modules.some(module => module.endsWith('/Chart.js'))).toBe(true);
  expect(
    modules.filter(module =>
      /node_modules\/react-(?:aria|stately)|countries\.json/.test(module)
    )
  ).toEqual([]);
});

test('a page that uses a helper gets no charts', async () => {
  const { modules } = await measureImport(specifier, ['chartColor']);
  expect(
    modules.filter(module => /Chart\.js$|floating-ui/.test(module))
  ).toEqual([]);
});
