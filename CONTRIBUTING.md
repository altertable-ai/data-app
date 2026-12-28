# Contributing

Use the versions in `.bun-version` and `.node-version`.

```sh
bun run setup          # First in a fresh clone or worktree: install and build stale packages
bun run doctor         # Check the checkout without changing it (--json for structured output)
bun run build          # Build every package and regenerate REFERENCE.md
bun run test <file>    # Focused tests; build first, because tests consume built packages
bun run check          # Final verification for package changes
bun run lint:skills    # Check skill links, line budgets, and (lint: ...) tags
bun run perf           # Measure the heavy charts page; --output and --baseline compare builds
bash scripts/install-test-browser.sh  # Once, for browser tests
```

Run `setup` again in every new worktree. It installs dependencies and builds
stale packages, and prints, but does not run, fixes that change anything outside
the checkout.

Docker must be running for the SQL-backed business-evidence browser tests. They
start an isolated Altertable mock using the same pinned image as the Playground.

In a cloud session, setup is automatic. See
[cloud environments](https://github.com/altertable-ai/data-app/blob/main/scripts/cloud/README.md)
to configure one, start Docker, or allow a site that the network refuses.

## Preview a change

Run the dev command for what you are changing. The first three each open a dev
site: Components, Charts, or Playground. A dev site prints its URLs and reloads
after package and fixture edits.

| Changing                       | Command                         | Port    | Docker |
| ------------------------------ | ------------------------------- | ------- | ------ |
| A component, control, or state | `bun run dev:components`        | `27418` | No     |
| A chart                        | `bun run dev:charts`            | `27428` | No     |
| Host or embedding behavior     | `bun run dev:playground`        | `27438` | Yes    |
| A starter or another app       | `bun run dev:app <path> --mock` | `25937` | Yes    |

- `bun run dev` opens nothing. It only watches packages for
  [linked projects](https://github.com/altertable-ai/data-app/blob/main/.github/LINKED_PACKAGES.md).
- Set `PORT` when the port is in use, such as by another worktree.
- Stop these commands before `bun run build` or package checks.
- `dev:app` takes a single-file app or a directory with `src/server.ts`, which
  sets its own port. It reloads after package edits only while `bun run dev` or a
  dev site runs in the same checkout. Without `--mock`, it queries your lakehouse
  and needs its credentials.
- Each dev site keeps its fixtures in its own `dev/` folder. Restart after
  changing its `server.ts`. Add `?delay=2000` to a Playground URL to inspect loading states.

## Workflow

Conventions live in skills under `.agents/skills/` in this repository. They do
not ship with the package. Start with
[`data-app-mode`](https://github.com/altertable-ai/data-app/blob/main/.agents/skills/data-app-mode/SKILL.md):
it picks the playbook for the task, the principles that apply, and the skills
for the files you touch.

1. **Locate the owner.** Use the code map below.
2. **Change source and consumers.** Preserve package boundaries and update
   affected callers, starters, and guides when public behavior changes.
3. **Verify** with the
   [`verify`](https://github.com/altertable-ai/data-app/blob/main/.agents/skills/verify/SKILL.md)
   skill.
4. **Commit** with the
   [`commit`](https://github.com/altertable-ai/data-app/blob/main/.agents/skills/commit/SKILL.md)
   skill.

## Find the code

| Task                            | Location                                              |
| ------------------------------- | ----------------------------------------------------- |
| Static manifest tooling         | `packages/data-app-manifest`                          |
| Operations and data state       | `packages/data-app/src/core`                          |
| Browser clients and navigation  | `packages/data-app/src/client`                        |
| Authorization and local serving | `packages/data-app-bun/src`                           |
| Iframe hosting and bootstrap    | `packages/data-app-embed`, `packages/data-app-worker` |
| React bindings and UI           | `packages/data-app-react/src`                         |
| Charts, menus, tooltips, tokens | `packages/data-app-visualization/src`                 |
| Starter templates               | `packages/data-app-examples/templates`                |
| App authoring guides            | `docs`                                                |
| Build and release tooling       | `scripts`                                             |

## Packaging and releases

For packaging changes, run `bun run check:package` after building to test packed
consumers, and `bun run check:starter` for starter changes. Packages share one
version; `scripts/packages.ts` defines publication order.

Release Please owns `CHANGELOG.md`. Read
[Releasing](https://github.com/altertable-ai/data-app/blob/main/.github/RELEASING.md)
only when changing release setup or retrying publication.
