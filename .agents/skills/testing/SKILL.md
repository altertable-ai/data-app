---
name: testing
description: Write and run data-app SDK tests. Use for public API workflows, browser workflows, type tests, release and tooling tests, and fixtures.
---

# Testing

Follow [`test-the-contract`](../data-app-mode/principles/test-the-contract.md).

## Pick the project

`vitest.config.ts` defines the projects. Put a test where its file name routes it.

| Behavior                                          | Location                           | Runs in                                               |
| ------------------------------------------------- | ---------------------------------- | ----------------------------------------------------- |
| Public API without a browser                      | `tests/public-api/*.test.{ts,tsx}` | `public-api`                                          |
| Consumer workflows in a real browser              | `tests/public-api/apps-*.test.ts`  | `browser`                                             |
| Types and compiler messages                       | `tests/**/*.types.{ts,tsx}`        | `bun run typecheck`                                   |
| Release scripts and the dev watcher               | `tests/release/*.test.ts`          | `release`                                             |
| Repository tooling: setup, skills, and lint rules | `tests/tooling/*.test.ts`          | `tooling`                                             |
| Custom lint rules                                 | `rules/*.test.mjs`                 | `tooling`, through `tests/tooling/lint-rules.test.ts` |

## Write the test

- Import through published exports, `@altertable/data-app/<entry>`, never private modules (lint: `no-restricted-imports`).
- Supply data and failures through public dependency injection. Avoid fabricated internal state and implementation assertions.
- Query by accessible role and name, or label, scoped to the relevant region. When a control has no usable role or name, fix the component, not the query.
- Keep browser workflows self-contained in `apps-*.test.ts`. A workflow that needs its own app adds a fixture app in `tests/public-api/fixtures/`, serves its HTML from `fixtures/server.ts`, and registers bundled apps in `fixtures/bundles.ts`.
- Fake the host or the query API with Playwright routes, as `apps-freshness.test.ts` does, rather than with private modules.
- Extend an existing workflow before adding a file. Add the fewest cases that protect distinct outcomes.

## Run tests

- One file: `bun run test tests/public-api/apps-export.test.ts`.
- One workflow: `bun run test -t "workflow name"`.
- One project: `bun run test --project public-api`.
- Changed test files, five times each (twice when more than 12 change in one project), as CI's flaky job does: `bun run test:flaky`. A test that fails on some runs is flaky; fix its cause, usually acting or asserting before the UI settles, instead of retrying it.
- The SQL-backed browser tests need Docker; they start an isolated Altertable mock from the image the Playground uses. `bun run doctor` reports whether Docker and the test browser are ready.
