# Fast by default

Every app inherits the SDK's costs, per sample, per render, and per pointer move. Design the data first, then the code that walks it, and keep only what measurements justify.

- Know the sizes and the frequency before writing code: how many rows, samples, or series, and whether the code runs per load, per render, or per interaction. Write them in the PR when they shaped a decision.
- Shape data for its hottest read. Build a `Map`, `Set`, or sorted array once where the data enters, so each lookup is direct instead of a `find` inside a loop. Read in one pass where you can.
- Do work at the least frequent moment: load over render, render over interaction. Hoist work out of loops and renders. Defer work nobody asked for yet, such as building a CSV before an export. Reuse costly objects: `numberFormat` and `dateTimeFormat` from `@altertable/data-app/internal` instead of `new Intl.*` per call (lint: `data-app/no-uncached-intl-formatter`).
- Bound work by what is visible, not by data size: render only the visible window, and use one tooltip, highlight, or listener per chart, not one per sample.
- Re-render only what changed. Split contexts and subscriptions by how often they update, keep props passed to memoized children stable, and render non-urgent updates as transitions.
- Keep hot loops lean: no spreads, copies, or new closures per item, and no layout reads per item.
- Every module and dependency ships in every app's bundle. Do not add a dependency for what a few lines do. Importing a module must not do work. Shipped bundles have gzip budgets (lint: `check:size`).
- Load heavy code that a page can start without, such as a popup and its library, with `onDemand` and `useOnDemand` from the visualization package's `src/on-demand.ts`, never with a bare `import()`. `ActionMenu` and the `WorldMap` renderer are examples.
- Keep an optimization only if it measurably helps the workload ([`performance`](../playbooks/performance.md)). Simpler code wins a tie.
- Guard a fix with a work count in a test, such as cell reads or renders, when wall-clock time would be flaky.
