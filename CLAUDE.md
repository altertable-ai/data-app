# CLAUDE.md

This repository is the Altertable data-app SDK. [`AGENTS.md`](AGENTS.md) and `docs/` ship with the package and teach agents how to build apps with it. To change the SDK itself, use the skills below.

## Skills

Skills live in `.agents/skills/`. Read each `SKILL.md` with file tools and follow it; do not invoke them through the `Skill` tool.

Start with [`data-app-mode`](.agents/skills/data-app-mode/SKILL.md) to pick the playbook, principles, and domain skills, and finish with [`project-standards`](.agents/skills/project-standards/SKILL.md) for verification.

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
