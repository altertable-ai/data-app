import { spawnSync } from 'node:child_process';
import {
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { afterAll, describe, expect, test } from 'vitest';

type RuleCase = {
  code: string;
  filename?: string;
  options?: unknown[];
};
type InvalidCase = RuleCase & {
  output?: string | null;
  errors: { messageId: string }[];
};
type Suite = {
  rule: { meta: { messages: Record<string, string> } };
  valid: (RuleCase | string)[];
  invalid: InvalidCase[];
};
type Diagnostic = { filename: string; message: string };

const plugin = resolve('rules/data-app.mjs');
const directories: string[] = [];
afterAll(() => {
  for (const directory of directories)
    rmSync(directory, { recursive: true, force: true });
});

for (const path of globSync('rules/*.test.mjs'))
  await import(/* @vite-ignore */ resolve(path));
const { suites } = (await import(
  /* @vite-ignore */ resolve('rules/rule-tester.mjs')
)) as {
  suites: Map<string, Suite>;
};

/** Writes each case to its own file, then lints them in one `bun lint` run. */
function lint(name: string, cases: RuleCase[], fix = false) {
  const root = mkdtempSync(join(tmpdir(), `lint-${name}-`));
  directories.push(root);
  const files = cases.map((ruleCase, index) => {
    const file = join(
      root,
      String(index),
      ruleCase.filename?.replace(/^\//, '') ?? 'case.tsx'
    );
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, ruleCase.code);
    return file;
  });
  // Cases with different options need their own configuration.
  const groups = Map.groupBy(files, (_file, index) =>
    JSON.stringify(cases[index]?.options ?? [])
  );
  const diagnostics: Diagnostic[] = [];
  for (const [options, groupFiles] of groups) {
    const config = join(root, `oxlintrc-${diagnostics.length}.json`);
    writeFileSync(
      config,
      JSON.stringify({
        jsPlugins: [plugin],
        categories: { correctness: 'off' },
        rules: { [`data-app/${name}`]: ['error', ...JSON.parse(options)] },
      })
    );
    const result = spawnSync(
      'bun',
      [
        'lint',
        '--no-script',
        '-c',
        config,
        '-f',
        'json',
        ...(fix ? ['--fix'] : []),
        ...groupFiles,
      ],
      { encoding: 'utf8' }
    );
    const report = JSON.parse(result.stdout.slice(result.stdout.indexOf('{')));
    diagnostics.push(...(report.diagnostics as Diagnostic[]));
  }
  return { files, diagnostics };
}

/** A message template's `{{ data }}` placeholders match any text. */
function messagePattern(template: string) {
  const escaped = template.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped.replace(/\{\{\s*\w+\s*\}\}/g, '.*')}$`, 's');
}

describe.each([...suites])('%s', (name, suite) => {
  test('accepts valid code', () => {
    const cases = suite.valid.map(ruleCase =>
      typeof ruleCase === 'string' ? { code: ruleCase } : ruleCase
    );
    const { diagnostics } = lint(name, cases);
    expect(
      diagnostics.map(({ filename, message }) => `${filename}: ${message}`)
    ).toEqual([]);
  });

  test('reports invalid code with its messages', () => {
    const { files, diagnostics } = lint(name, suite.invalid);
    suite.invalid.forEach((ruleCase, index) => {
      const reported = diagnostics
        .filter(({ filename }) => resolve(filename) === files[index])
        .map(({ message }) => message);
      const expected = ruleCase.errors.map(({ messageId }) =>
        messagePattern(suite.rule.meta.messages[messageId] ?? messageId)
      );
      expect(reported, ruleCase.code).toHaveLength(expected.length);
      for (const pattern of expected)
        expect(
          reported.some(message => pattern.test(message)),
          ruleCase.code
        ).toBe(true);
    });
  });

  const fixable = suite.invalid.filter(
    ruleCase => typeof ruleCase.output === 'string'
  );
  test.runIf(fixable.length > 0)('fixes invalid code', () => {
    const { files } = lint(name, fixable, true);
    fixable.forEach((ruleCase, index) =>
      expect(readFileSync(files[index]!, 'utf8'), ruleCase.code).toBe(
        ruleCase.output
      )
    );
  });
});

test('every rule in the plugin has tests', async () => {
  const { default: dataApp } = (await import(/* @vite-ignore */ plugin)) as {
    default: { rules: Record<string, unknown> };
  };
  expect(Object.keys(dataApp.rules).sort()).toEqual([...suites.keys()].sort());
});
