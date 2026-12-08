import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import oxlintConfig from '@/.oxlintrc.json';
import workspace from '@/package.json';
import { collectEnforcers, lintSkills } from '@/scripts/lint-skills.lib';

const root = join(import.meta.dir, '..');
const directory = '.agents/skills';

const issues = lintSkills({
  files: globSync(`${directory}/**/*.md`, { cwd: root }).map(path => ({
    path,
    content: readFileSync(join(root, path), 'utf8'),
  })),
  routerPath: `${directory}/data-app-mode/SKILL.md`,
  enforcers: collectEnforcers({
    oxlintConfig,
    packageScripts: workspace.scripts,
  }),
  pathExists: path => existsSync(join(root, path)),
});

for (const { file, line, reason } of issues)
  console.error(`${file}:${line}: ${reason}`);
if (issues.length > 0) {
  console.error(`\n${issues.length} skill issue(s).`);
  process.exitCode = 1;
} else console.info('Skills verified.');
