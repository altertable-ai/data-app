# Altertable data-app SDK

This repository builds the Altertable data-app SDK. To build an app with the SDK, follow [app authoring](docs/app-authoring.md) instead; [`packages/data-app/AGENTS.md`](packages/data-app/AGENTS.md) is the guidance that ships to app authors.

## Skills

Contributor skills live in `.agents/skills/` and do not ship. Start with [`data-app-mode`](.agents/skills/data-app-mode/SKILL.md), which picks the playbook, principles, and domain skills for the task, and finish with [`verify`](.agents/skills/verify/SKILL.md).

## Commands

```sh
bun run setup          # First in a fresh clone or worktree: install and build stale packages
bun run doctor         # Check the checkout without changing it (--json for structured output)
bun run build          # Build every package and regenerate REFERENCE.md
bun run test <file>    # Focused tests; build first, because tests consume built packages
bun run check          # Final verification for package changes
bun run lint:skills    # Check skill links, line budgets, and (lint: ...) tags
bun run dev:gallery    # Preview starters and fixtures on port 27418; needs Docker
bun run perf           # Measure the heavy-charts workload; --output and --baseline compare builds
```
