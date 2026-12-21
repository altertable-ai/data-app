---
name: verify
description: Set up a data-app SDK checkout and prove a change works. Use for any change in this repository, before claiming it works.
---

# Verify

"It compiles" and "the tests pass" are not proof. Check the real artifact before saying a change works.

## Set up the checkout

Run `bun run setup` first in a fresh clone or worktree, and again when a command reports missing or stale packages. It installs dependencies with Bun, the only package manager here, and builds stale packages. It only prints fixes that change anything outside the checkout, such as installing the test browser or starting Docker; ask before running those. `bun run doctor` checks without changing anything (`--json` for structured output).

## Run the checks

Packages are consumed through their built `dist`, so tests and starters see your change only after a build.

1. Run `bun run build` after changing package source, before tests, starters, or package checks. Stop every `bun run dev` and `dev:*` command first.
2. Run the focused test for the change: `bun run test <file>` or `bun run test -t "<workflow name>"`. [`testing`](../testing/SKILL.md) names the project for each kind of test.
3. Run the final check for the kind of change:

   | Change                        | Final check                                                                             |
   | ----------------------------- | --------------------------------------------------------------------------------------- |
   | Package source, types, or CSS | `bun run check`                                                                         |
   | Docs, guides, or skills only  | `bun run lint:md`, `bun run check:links`, `bun run lint:skills`, `bun run format:check` |
   | Workflows or shell scripts    | `bun run check:workflows`, plus the row above that applies                              |

4. Fix failures; `bun run lint:fix` and `bun run format` apply automatic fixes. Never edit generated `dist` or `REFERENCE.md` to make a check pass.

## Prove the change

| Change               | Proof                                                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Behavior             | Exercise the flow with its [preview command](../../../CONTRIBUTING.md#preview-a-change), after the focused test              |
| Visible              | Look at it in both themes, at 320px and wide widths, on a touch viewport, with long labels and crowded data, and by keyboard |
| Packaging or exports | `bun run check:package` and `bun run check:starter`, which test the packed tarballs                                          |
| Bug fix              | The reproduction's steps no longer reproduce it                                                                              |
| Performance          | The same `bun run perf` workload before and after, as medians ([`performance`](../data-app-mode/playbooks/performance.md))   |

Report the commands you ran, what you observed, and what could not run, such as browser tests without Docker. Never imply a check you skipped.
