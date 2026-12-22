/**
 * Collects ESLint RuleTester-style cases so `tests/tooling/lint-rules.test.ts`
 * can run them through `bun lint`, which loads these rules in production.
 */
export const suites = new Map();

export class RuleTester {
  run(name, rule, cases) {
    suites.set(name, { rule, ...cases });
  }
}
