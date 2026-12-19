import { execFileSync } from 'node:child_process';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { expect, test } from 'vitest';

import { checkout } from '@/tests/release/checkout';

// Exercise the published entry before Release Please adds the new changelog heading.
test('the 0.85.0 upgrade removes story-only code and flags shared code and host actions', async () => {
  const root = await checkout();
  try {
    const directory = join(root, 'packages/data-app-upgrade');
    const manifest = join(directory, 'package.json');
    const changelog = join(root, 'CHANGELOG.md');
    const releases = await readFile(changelog, 'utf8');
    if (!releases.includes('## [0.85.0]')) {
      await writeFile(
        changelog,
        '## [0.85.0]\n\n### BREAKING CHANGES\n\n' + releases
      );
      await writeFile(
        manifest,
        JSON.stringify({
          ...JSON.parse(await readFile(manifest, 'utf8')),
          version: '0.85.0',
        })
      );
    }
    execFileSync('bun', [join(root, 'scripts/build.ts'), 'data-app-upgrade'], {
      cwd: root,
    });
    const { upgradeDataApp }: typeof import('@altertable/data-app-upgrade') =
      await import(pathToFileURL(join(directory, 'dist/index.js')).href);
    const options = { fromVersion: '0.81.0', toVersion: '0.85.0' };
    const source = `import { DataApp as Report } from '@altertable/data-app-react';
const total = view.finding({
  id: 'total',
  evidence: sales,
  present: snapshot => ({ headline: 'Total sales', visual: <Chart source={snapshot} /> }),
});
const page = <Report view={view} story={[total]} datasets={[sales]}><Dashboard /></Report>;`;
    const result = upgradeDataApp({ ...options, source });
    expect(result.source)
      .toBe(`import { DataApp as Report } from '@altertable/data-app-react';
const page = <Report view={view} datasets={[sales]}><Dashboard /></Report>;`);
    expect(result.migrationGuides.at(-1)).toBe('0.85.0');
    expect(result.steps.filter(step => step.status !== 'unchanged')).toEqual([
      { id: 'remove-stories', version: '0.85.0', status: 'applied' },
    ]);
    expect(upgradeDataApp({ ...options, source: result.source }).source).toBe(
      result.source
    );
    const shared = upgradeDataApp({
      ...options,
      source:
        source +
        `
export { total };
host.runAction({ type: 'presentStory' });`,
    });
    expect(shared.source).toContain('const total = view.finding(');
    expect(
      shared.steps
        .filter(step => step.status === 'review_required')
        .map(step => step.id)
    ).toEqual(['remaining-story-usage', 'story-host-actions']);
    const custom = `import { DataApp } from '@altertable/data-app-react';
function Other(DataApp) { return <DataApp story={[]} />; }`;
    expect(upgradeDataApp({ ...options, source: custom }).source).toBe(custom);
    const callback = `import { DataApp } from '@altertable/data-app-react';
const report = <DataApp view={view} story={source => render(source)} />;
const custom = <Article story={[]} />;`;
    expect(upgradeDataApp({ ...options, source: callback }).source).toBe(
      callback.replace(' story={source => render(source)}', '')
    );
    const previous = upgradeDataApp({
      ...options,
      source,
      toVersion: '0.84.0',
    });
    expect(previous.source).toBe(source);
    expect(previous.steps).toContainEqual(
      expect.objectContaining({
        id: 'declared-story-findings',
        status: 'review_required',
      })
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
