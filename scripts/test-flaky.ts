// Runs the test files a branch adds or changes several times in a row, so a
// flaky test fails the pull request that introduces it rather than later,
// unrelated ones.
//
// Usage: bun run test:flaky [--base <ref>] [--runs <count>]
//
// Without --runs, a project with many changed files runs fewer times, so a wide
// change still fits CI's time limit.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    base: { type: 'string' },
    runs: { type: 'string' },
  },
});

const requestedRuns = values.runs === undefined ? null : Number(values.runs);
if (
  requestedRuns !== null &&
  (!Number.isInteger(requestedRuns) || requestedRuns < 1)
) {
  throw new Error(`--runs must be a positive integer, got ${values.runs}`);
}

/** One CI run of about 12 browser files takes 2–3 minutes; five fit the 20-minute job. */
const WIDE_CHANGE_FILES = 12;
function runsFor(fileCount: number): number {
  return requestedRuns ?? (fileCount > WIDE_CHANGE_FILES ? 2 : 5);
}

// Custom lint rule cases (`rules/*.test.mjs`) run through
// `tests/tooling/lint-rules.test.ts`, which matches here when it changes.
const testFilePattern = /\.test\.(?:tsx?|js)$/;

function git(...args: string[]): string {
  const result = Bun.spawnSync(['git', ...args], { stderr: 'inherit' });
  if (!result.success) {
    throw new Error(`git ${args.join(' ')} failed`);
  }
  return result.stdout.toString().trim();
}

function lines(output: string): string[] {
  return output.split('\n').filter(Boolean);
}

const base = values.base ?? git('merge-base', 'origin/main', 'HEAD');
const changedFiles = [
  ...lines(git('diff', '--name-only', '--diff-filter=AMR', base)),
  ...lines(git('ls-files', '--others', '--exclude-standard')),
];
const testFiles = [...new Set(changedFiles)]
  .filter(path => testFilePattern.test(path))
  .sort();

if (testFiles.length === 0) {
  console.log('test:flaky: no added or changed test files');
  process.exit(0);
}

console.log(
  `test:flaky: running ${testFiles.length} changed test file(s):\n${testFiles
    .map(path => `  ${path}`)
    .join('\n')}`
);

// Ask Vitest which project runs each file, so projects without changed files
// don't start Vite and Playwright for nothing.
const listDir = mkdtempSync(join(tmpdir(), 'test-flaky-'));
const listPath = join(listDir, 'files.json');
const list = Bun.spawnSync(
  [
    'node_modules/.bin/vitest',
    'list',
    '--filesOnly',
    `--json=${listPath}`,
    ...testFiles,
  ],
  { stdout: 'ignore', stderr: 'inherit' }
);
if (!list.success) {
  throw new Error('vitest list failed');
}
const listedFiles: { file: string; projectName: string }[] = JSON.parse(
  readFileSync(listPath, 'utf8')
);
rmSync(listDir, { recursive: true });

// Browser projects are listed with their instance, as "component (chromium)"
const filesByProject = Map.groupBy(listedFiles, ({ projectName }) =>
  projectName.replace(/ \(.*\)$/, '')
);

// One project at a time, as in CI's separate jobs: running browser projects
// side by side in one process slows them into timeouts CI never sees.
for (const [project, files] of filesByProject) {
  const runs = runsFor(files.length);
  for (let run = 1; run <= runs; run++) {
    console.log(
      `\ntest:flaky: ${project} run ${run}/${runs}${runs < 5 && requestedRuns === null ? ` (${files.length} files, more than ${WIDE_CHANGE_FILES})` : ''}`
    );
    const result = Bun.spawnSync(
      [
        'node_modules/.bin/vitest',
        'run',
        '--project',
        project,
        ...files.map(({ file }) => file),
      ],
      { stdout: 'inherit', stderr: 'inherit' }
    );
    if (!result.success) {
      console.error(
        `\ntest:flaky: ${project} failed on run ${run}/${runs}. A test that passes on some runs and fails on others is flaky: fix its cause (usually acting or measuring before the UI settles) instead of retrying it.`
      );
      process.exit(1);
    }
  }
}

console.log('\ntest:flaky: all runs passed');
