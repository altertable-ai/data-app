import { dirname, join, normalize } from 'node:path';

export type SkillFile = { path: string; content: string };

export type SkillIssue = { file: string; line: number; reason: string };

export type SkillLintContext = {
  files: SkillFile[];
  /** The skill every other skill, playbook, and principle must be reachable from. */
  routerPath: string;
  /** Oxlint rules and package scripts that a `(lint: name)` tag may name. */
  enforcers: Set<string>;
  pathExists: (path: string) => boolean;
};

const LINE_BUDGETS: { pattern: RegExp; maxLines: number }[] = [
  { pattern: /\/principles\/[^/]+\.md$/, maxLines: 25 },
  { pattern: /\/playbooks\/[^/]+\.md$/, maxLines: 30 },
  { pattern: /\/SKILL\.md$/, maxLines: 130 },
];

const MARKDOWN_LINK = /\[[^\]]*\]\(([^)\s]+)\)/g;
const LINT_TAG = /\(lint: ([^)]+)\)/g;
const BACKTICKED = /`([^`]+)`/g;
const NON_PORTABLE_SHELL_FENCE = /^\s*```(fish|zsh)\s*$/gm;

export function lintSkills(context: SkillLintContext): SkillIssue[] {
  return [
    ...context.files.flatMap(file => checkFrontmatter(file)),
    ...context.files.flatMap(file => checkLineBudget(file)),
    ...context.files.flatMap(file => checkLinks(file, context.pathExists)),
    ...context.files.flatMap(file => checkLintTags(file, context.enforcers)),
    ...context.files.flatMap(file => checkShellFences(file)),
    ...checkRouterCoverage(context),
  ];
}

export function collectEnforcers({
  oxlintConfig,
  packageScripts,
}: {
  oxlintConfig: OxlintConfig;
  packageScripts: Record<string, string>;
}): Set<string> {
  const configuredRules = [
    oxlintConfig.rules,
    ...(oxlintConfig.overrides ?? []).map(override => override.rules),
  ].flatMap(rules => Object.keys(rules ?? {}));
  return new Set([...configuredRules, ...Object.keys(packageScripts)]);
}

type OxlintConfig = {
  rules?: Record<string, unknown>;
  overrides?: { rules?: Record<string, unknown> }[];
};

function checkFrontmatter(file: SkillFile): SkillIssue[] {
  if (!file.path.endsWith('/SKILL.md')) return [];

  const directoryName = dirname(file.path).split('/').at(-1);
  const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(file.content)?.[1];
  if (frontmatter === undefined)
    return [{ file: file.path, line: 1, reason: 'missing frontmatter' }];

  const name = /^name: (.+)$/m.exec(frontmatter)?.[1]?.trim();
  const description = /^description: (.+)$/m.exec(frontmatter)?.[1]?.trim();
  const issues: SkillIssue[] = [];
  if (name !== directoryName)
    issues.push({
      file: file.path,
      line: 2,
      reason: `frontmatter name "${name ?? ''}" must match directory "${directoryName ?? ''}"`,
    });
  if (!description)
    issues.push({ file: file.path, line: 3, reason: 'missing description' });
  else if (description.length > 1024)
    issues.push({
      file: file.path,
      line: 3,
      reason: 'description is longer than 1024 characters',
    });
  return issues;
}

function checkLineBudget(file: SkillFile): SkillIssue[] {
  const budget = LINE_BUDGETS.find(({ pattern }) => pattern.test(file.path));
  const lineCount = file.content.trimEnd().split('\n').length;
  if (!budget || lineCount <= budget.maxLines) return [];
  return [
    {
      file: file.path,
      line: budget.maxLines + 1,
      reason: `${lineCount} lines exceeds the ${budget.maxLines}-line budget; move detail to a reference file or enforce it with lint`,
    },
  ];
}

function checkLinks(
  file: SkillFile,
  pathExists: (path: string) => boolean
): SkillIssue[] {
  return findAll({ ...file, content: blankCode(file.content) }, MARKDOWN_LINK)
    .filter(({ value }) => !/^[a-z]+:/i.test(value) && !value.startsWith('#'))
    .map(({ value, line }) => ({ line, target: resolveLink(file.path, value) }))
    .filter(({ target }) => !pathExists(target))
    .map(({ line, target }) => ({
      file: file.path,
      line,
      reason: `broken link to ${target}`,
    }));
}

function checkLintTags(file: SkillFile, enforcers: Set<string>): SkillIssue[] {
  return findAll(file, LINT_TAG).flatMap(({ value, line }) =>
    [...value.matchAll(BACKTICKED)]
      .map(([, name = '']) => name)
      .filter(name => !enforcers.has(name))
      .map(name => ({
        file: file.path,
        line,
        reason: `lint tag names unknown oxlint rule or package script "${name}"`,
      }))
  );
}

function checkShellFences(file: SkillFile): SkillIssue[] {
  return findAll(file, NON_PORTABLE_SHELL_FENCE).map(({ value, line }) => ({
    file: file.path,
    line,
    reason: `"${value}" code block; use sh so every agent shell can run it`,
  }));
}

function checkRouterCoverage(context: SkillLintContext): SkillIssue[] {
  const router = context.files.find(file => file.path === context.routerPath);
  if (!router)
    return [{ file: context.routerPath, line: 1, reason: 'router missing' }];

  const routed = new Set(
    findAll(router, MARKDOWN_LINK).map(({ value }) =>
      resolveLink(router.path, value)
    )
  );
  const routerDirectory = dirname(router.path);
  return context.files
    .filter(file => file.path !== router.path)
    .filter(
      file =>
        file.path.endsWith('/SKILL.md') ||
        file.path.startsWith(`${routerDirectory}/principles/`) ||
        file.path.startsWith(`${routerDirectory}/playbooks/`)
    )
    .filter(file => !routed.has(file.path))
    .map(file => ({
      file: file.path,
      line: 1,
      reason: `not reachable from ${router.path}; add it to the router`,
    }));
}

function blankCode(content: string): string {
  function blank(code: string) {
    return code.replace(/[^\n]/g, ' ');
  }
  return content.replace(/```[\s\S]*?```/g, blank).replace(/`[^`\n]*`/g, blank);
}

function resolveLink(fromPath: string, link: string): string {
  const [target = ''] = link.split('#');
  return normalize(join(dirname(fromPath), target));
}

function findAll(
  file: SkillFile,
  pattern: RegExp
): { value: string; line: number }[] {
  return [...file.content.matchAll(pattern)].map(match => ({
    value: match[1] ?? '',
    line: file.content.slice(0, match.index).split('\n').length,
  }));
}
