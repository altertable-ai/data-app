import { globSync, readFileSync } from 'node:fs';

import { extractDataAppManifest } from '@altertable/data-app-manifest';
import { expect, test } from 'vitest';

// Extraction reads source without running it, so an interpolated or shared
// query fragment works in the browser but leaves the app without a manifest.
const apps = globSync([
  'dev/**/*.{ts,tsx}',
  'packages/data-app-examples/templates/**/*.{ts,tsx}',
]).filter(file => readFileSync(file, 'utf8').includes('= defineDataApp('));

test('finds the dev site and starter apps', () => {
  expect(apps).toContain('dev/playground/app.ts');
  expect(apps.length).toBeGreaterThan(6);
});

test.each(apps)('%s declares its manifest with literals only', file => {
  const { manifest, diagnostics } = extractDataAppManifest(
    readFileSync(file, 'utf8')
  );
  expect(diagnostics).toEqual([]);
  expect(manifest).not.toBeNull();
});
