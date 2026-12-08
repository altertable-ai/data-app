import { expect, test } from 'vitest';

import { type SkillFile, lintSkills } from '@/scripts/lint-skills.lib';

const router = '.agents/skills/data-app-mode/SKILL.md';

function skill(name: string, body = '') {
  return {
    path: `.agents/skills/${name}/SKILL.md`,
    content: `---\nname: ${name}\ndescription: Use for ${name}.\n---\n\n${body}\n`,
  };
}

function lint(files: SkillFile[], existing: string[] = []) {
  const paths = new Set([...files.map(file => file.path), ...existing]);
  return lintSkills({
    files,
    routerPath: router,
    enforcers: new Set(['check:styles', 'no-restricted-imports']),
    pathExists: path => paths.has(path),
  }).map(({ file, reason }) => `${file}: ${reason}`);
}

test('accepts skills that the router reaches through valid links', () => {
  expect(
    lint(
      [
        skill(
          'data-app-mode',
          '[`testing`](../testing/SKILL.md) and [contributing](../../../CONTRIBUTING.md#find-the-code)'
        ),
        skill(
          'testing',
          'Use relative imports (lint: `no-restricted-imports`).'
        ),
      ],
      ['CONTRIBUTING.md']
    )
  ).toEqual([]);
});

test('reports skills the router does not reach', () => {
  expect(lint([skill('data-app-mode'), skill('testing')])).toEqual([
    `.agents/skills/testing/SKILL.md: not reachable from ${router}; add it to the router`,
  ]);
});

test('reports broken links outside code', () => {
  expect(
    lint([skill('data-app-mode', '[gone](missing.md) `[code](missing.md)`')])
  ).toEqual([
    `${router}: broken link to .agents/skills/data-app-mode/missing.md`,
  ]);
});

test('reports lint tags that name no rule or script', () => {
  expect(
    lint([skill('data-app-mode', 'Keep styles valid (lint: `check:stylez`).')])
  ).toEqual([
    `${router}: lint tag names unknown oxlint rule or package script "check:stylez"`,
  ]);
});

test('reports a name that does not match its directory', () => {
  const file = skill('data-app-mode');
  expect(
    lint([
      {
        ...file,
        content: file.content.replace('name: data-app-mode', 'name: mode'),
      },
    ])
  ).toEqual([
    `${router}: frontmatter name "mode" must match directory "data-app-mode"`,
  ]);
});

test('reports principles over their line budget', () => {
  const principle = '.agents/skills/data-app-mode/principles/long.md';
  expect(
    lint([
      skill('data-app-mode', '[long](principles/long.md)'),
      { path: principle, content: 'line\n'.repeat(26) },
    ])
  ).toEqual([
    `${principle}: 26 lines exceeds the 25-line budget; move detail to a reference file or enforce it with lint`,
  ]);
});
