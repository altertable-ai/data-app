---
name: package-boundaries
description: Place code, imports, and dependencies in the right data-app package. Use for new or moved files, imports across packages, and package.json dependency changes.
---

# Package boundaries

The code map in [`CONTRIBUTING.md`](../../../CONTRIBUTING.md#find-the-code) names the package that owns each concern. Put new code with its owner.

- Keep server implementations and credentials out of browser entries.
- Keep core, client, server, and embed independent of React.
- Import focused modules internally, and declare public exports explicitly.
- Use relative `.ts` and `.tsx` imports within a package, and declared exports across packages. Root tooling, fixtures, and tests use `@/` (lint: `no-restricted-imports`).
- Declare dependencies and peers in the package that uses them, with versions that match the workspace (lint: `check:boundaries`).
- Keep runtime packages free of compiler dependencies.
- Edit source, never generated `dist`.

`bun run check:package` packs every package and checks the tarballs; run it after changing exports, `files`, or dependencies.
