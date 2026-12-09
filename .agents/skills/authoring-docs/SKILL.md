---
name: authoring-docs
description: Write or change the app authoring material shipped with the SDK: AGENTS.md, docs/, starter guidance, and examples.
---

# Authoring docs

`AGENTS.md`, `REFERENCE.md`, and `docs/` ship inside `@altertable/data-app`, and agents building customer apps read them, from the package or from GitHub at a release tag. Write them for app authors. `CONTRIBUTING.md` also ships, for contributors.

## What belongs in a guide

- App authoring guides teach agents what to decide, supply, or change in app code.
- Keep automatic behavior and reusable patterns in components, defaults, types, and regression tests. Do not document them as authoring steps or end-user instructions ([`own-it-in-the-sdk`](../data-app-mode/principles/own-it-in-the-sdk.md)).
- Keep SDK mechanics and shared component guidance in `docs/`. Use-case composition belongs to the app brief and the selected starter.
- Contributor guidance goes in `.agents/skills/`, which does not ship.

## How to write examples

- Document current usage with one focused example, using `<Component>` and `functionName()` notation.
- Show complete enclosing calls and components; use `// ...` for unrelated setup.
- Name the app declaration `dataApp`; keep the API's `app` prop name.

## Links

Shipped files are read outside this repository. Link from them to files that do not ship, such as `.github/` or `.agents/`, with an absolute `https://github.com/altertable-ai/data-app/blob/main/...` URL. Relative links between shipped files stay relative (lint: `check:links`).
