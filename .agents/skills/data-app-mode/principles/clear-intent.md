# Clear intent

A reader should see what the code is for before seeing how it works.

- Name values, functions, and components after the domain concept, not the mechanism: `comparisonWindow`, not `rangeB`.
- Name public APIs after what an app author declares or receives, not after how the SDK computes it.
- Keep data flowing one way: the host and client load data, components receive it, and events flow back. Do not reach sideways through context to change what a sibling renders.
- Prefer the obvious control flow: an early return beats a nested ternary.
- Write a comment only for a constraint the code cannot show: a workaround, an ordering requirement, a browser quirk.

```ts
// Unclear: what is this list, and why these items?
const list = series.filter(s => s.points.length > 0 && !s.hidden);

// Clear
const plottedSeries = series.filter(isPlotted);
```
