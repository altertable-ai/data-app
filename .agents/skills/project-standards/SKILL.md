---
name: project-standards
description: Data-app SDK setup and verification. Use for any change in this repository, before claiming it works.
---

# Project standards

This skill owns setup and verification only. Playbooks, principles, and domain conventions live in [`data-app-mode`](../data-app-mode/SKILL.md) and the skills it selects.

## Set up the checkout

Run `bun run setup` first in a fresh clone or worktree, and again when a command reports missing or stale packages. It installs dependencies and builds stale packages. It only prints fixes that change anything outside the checkout, such as installing the test browser or starting Docker; ask before running those. `bun run doctor` checks without changing anything (`--json` for structured output).

## Verification workflow

Packages are consumed through their built `dist`, so tests and starters see your change only after a build.

1. Run `bun run build` after changing package source, before tests, starters, or package checks.
2. Run the focused test for the change: `bun run test <file>` or `bun run test -t "<workflow name>"`. [`testing`](../testing/SKILL.md) names the project for each kind of test.
3. Run the final check for the kind of change:

   | Change                        | Final check                                                                             |
   | ----------------------------- | --------------------------------------------------------------------------------------- |
   | Package source, types, or CSS | `bun run check`                                                                         |
   | Docs, guides, or skills only  | `bun run lint:md`, `bun run check:links`, `bun run lint:skills`, `bun run format:check` |
   | Workflows or shell scripts    | `bun run check:workflows`, plus the row above that applies                              |

4. Fix failures; use `bun run lint:fix` and `bun run format` for automatic fixes. Never edit generated `dist` or `REFERENCE.md` to make a check pass.
5. Exercise the affected starter, fixture app, or gallery page when the change is visible or behavioral ([`prove-it-works`](../data-app-mode/principles/prove-it-works.md)).
6. Report the commands you ran, what you observed, and checks that could not run, such as browser tests without Docker.

## Repository facts

- Use Bun and `bun.lock`; do not use npm, Yarn, or pnpm. Versions come from `.bun-version` and `.node-version`.
- Docker must be running for the SQL-backed browser tests and the gallery.
- Stop `bun run dev` consumers before production builds, the gallery, or package checks.
- With `noUncheckedIndexedAccess`, express missing-data behavior instead of adding `!`. Tests and static tables may use non-null assertions when the contract stays obvious.
