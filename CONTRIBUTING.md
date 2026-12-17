# Contributing

Use the versions in `.bun-version` and `.node-version`.

```sh
bun run setup          # First in a fresh clone or worktree: install and build stale packages
bun run doctor         # Check the checkout without changing it (--json for structured output)
bun run build          # Build every package and regenerate REFERENCE.md
bun run test <file>    # Focused tests; build first, because tests consume built packages
bun run check          # Final verification for package changes
bun run lint:skills    # Check skill links, line budgets, and (lint: ...) tags
bun run dev:gallery    # Preview starters and fixtures on port 27418; needs Docker
bun run perf           # Measure the heavy-charts workload; --output and --baseline compare builds
bash scripts/install-test-browser.sh  # Once, for browser tests
```

Run `setup` again in every new worktree. It installs dependencies and builds
stale packages, and prints, but does not run, fixes that change anything outside
the checkout.

Docker must be running for the SQL-backed business-evidence browser tests. They
start an isolated Altertable mock using the same pinned image as the gallery.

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

## Develop linked packages

From this checkout:

```sh
bun install --frozen-lockfile
bun run dev
```

`dev` builds and watches every package, including declarations and embedded CSS.
Failed builds retain the last successful output. Consumers share one watcher per
checkout; Ctrl-C detaches a consumer and the last consumer stops the watcher.
Stop all consumers before production builds, the gallery, or package checks.

Prefer the consuming project's local SDK launcher when available. For manual Bun
linking, run this from the consumer, replacing the checkout path:

```sh
data_app_checkout=/absolute/path/to/data-app
bun link --cwd "$data_app_checkout/packages/data-app"
bun link --cwd "$data_app_checkout/packages/data-app-react"
bun link --no-save @altertable/data-app @altertable/data-app-react
```

Link any transitive workspace packages too. Keep one React instance supplied by
the consumer, and configure its bundler to refresh linked output after builds.

Launchers parse stdout lines prefixed with `DATA_APP_DEV` and a space. The JSON
payload looks like `{"event":"ready","generation":1}`. Events are `building`, `ready`, `error`, and
`stopped`; generation increases only after successful publication. Start or refresh
consumers after `ready`. New subscribers receive the current event and must wait
for the next `ready` if a build is in progress or failed. Existing subscribers may
resume their last successful build after `error`. Unexpected watcher exits return
a nonzero status; rerun the command to reconnect.

## Preview UI changes

For SDK UI work, `bun run dev:gallery` starts the example gallery at
`http://127.0.0.1:27418/gallery`, `/playground`, the `/cost-dashboard` example, and a
Docker-backed mock API.
Package and fixture edits reload. Restart after changing `dev/server.ts`; add
`?delay=2000` to inspect loading states.

Use `bun run dev:file <path>` for a single-file app or `bun run dev:dir <path>`
for an app directory with `src/server.ts`. These previews use built packages and
a real lakehouse: configure server-only `ALTERTABLE_LAKEHOUSE_USERNAME` and
`ALTERTABLE_LAKEHOUSE_PASSWORD`, or the CLI proxy's `ALTERTABLE_DATA_PROXY_URL`
and `ALTERTABLE_DATA_PROXY_TOKEN`. Use `ALTERTABLE_API_BASE` for another endpoint.

## Packaging and releases

For packaging changes, run `bun run check:package` after building to test packed
consumers, and `bun run check:starter` for starter changes. Packages share one
version; `scripts/packages.ts` defines publication order.

Release Please owns `CHANGELOG.md`. Read
[Releasing](https://github.com/altertable-ai/data-app/blob/main/.github/RELEASING.md)
only when changing release setup or retrying publication.
