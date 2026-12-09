# Derive, don't store

Store the smallest set of source data. Compute everything else from it.

- Do not ask app authors for a value the SDK can derive from the query, the data, or the displayed source. Configure only meaning the platform cannot infer, such as which filters affect a dataset.
- Do not copy props or query results into state; name a prop `initialX` or `defaultX` when it only seeds state (lint: `data-app/no-state-from-props`). Do not keep a derived value in sync with an effect (lint: `react/no-deriving-state-in-effects`, `react/set-state-in-effect`).
- Store identifiers, not copies of entities: `selectedKey`, then look the entry up. A copy goes stale when the data refreshes.
- Pick data structures that make the common computation a plain expression. If every consumer rebuilds the same index, build it once where the data enters.
- When state must reset with an input, key the component by that input instead of resetting in an effect.

```tsx
// Two sources of truth
const [selected, setSelected] = useState(options[0]);

// One source of truth
const [selectedKey, setSelectedKey] = useState(options[0]?.key);
const selected = options.find(option => option.key === selectedKey);
```
