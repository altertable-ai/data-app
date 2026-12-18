# Views and displayed results

Keep the starter's client and hooks. Define one view per operation. Widgets may
share a view when they show the same rows or related metrics from one summary.
The examples below use sample-count operations and bindings to illustrate the
contracts; keep the selected starter's domain names when adapting its source.

## Bind a view

```tsx
import {
  createDataHooks,
  DataApp,
  DataSection,
  TableWidget,
} from '@altertable/data-app-react';

// ... client, operations, and sampleDataContext
const { defineView } = createDataHooks(client);

const sampleCountsView = defineView({
  dataContext: sampleDataContext,
  operation: 'sampleCountsByGroup',
  emptyFallback: { title: 'No matching groups' },
});
// ... sampleCounts dataset and countsFinding
const sampleContent = sampleCountsView.content(result => (
  <TableWidget dataset={sampleCounts} source={result} />
));

function App() {
  return (
    <DataApp
      view={sampleCountsView}
      story={[countsFinding]}
      datasets={[sampleCounts]}
    >
      <DataSection content={sampleContent} />
    </DataApp>
  );
}
```

The view's filters, reporting period, metric comparisons, and scope come from
the [filters](filters.md) its operation declares. Set `describeInput` only when
the derived scope needs specific copy.

## Give each independent result its own view

In this example, the total and group counts are independent results with separate
operations and views. `<DataApp view>` loads with the page; other views load when
their sections near the viewport unless listed in `summaryViews`. Both operations
read the same `groupName` filter, and `<DataApp>` renders its control once:

```tsx
// ... client, operations, sampleDataContext, and section contents
const { defineView } = createDataHooks(client);

const sampleCountsView = defineView({
  dataContext: sampleDataContext,
  operation: 'sampleCountsByGroup',
  emptyFallback: { title: 'No matching groups' },
});
const sampleTotalView = defineView({
  dataContext: sampleDataContext,
  operation: 'sampleTotal',
});

function App() {
  return (
    <DataApp view={sampleCountsView}>
      <Stack>
        <DataSection content={totalContent} />
        <DataSection content={countsContent} />
      </Stack>
    </DataApp>
  );
}
```

Define every view rendered inside one `<DataApp>` from the same
`createDataHooks()` result; its client owns their filter controls.

Share one [data context](data-context.md) across the app's views. Group widgets
in one view when they show the same result, such as a chart and the table
of its rows, or related metrics derived from one summary. A story or export that
reads other views lists them in [`summaryViews`](stories-and-export.md).

## Preserve displayed results

- **One source**: pass the source from `view.content()` to every widget, and
  derive narrative, story, export, and scope from it and its displayed input,
  including during refresh or failure. Use `result.scope` in content and
  `view.scope(snapshot)` in stories.
- **Loading**: views and bound widgets own request state and loading feedback.
  Keep static introductions outside loading boundaries.
- **Refresh**: a page refresh runs `view`, `summaryViews`, sections near the
  viewport, and an open detail right away. Others refresh when a reader next
  needs them; list a view in `summaryViews` if it must always match.
- **Empty results**: a measured zero is valid data. A view whose operation
  returns no rows is empty; give it useful `emptyFallback` copy. Set `isEmpty`
  for another result that can be empty, such as a summary with no
  observations, and omit both for one that never is.

## Detail destinations

Add `defineDetailView()` only when readers need a scoped population or entity.
The destination owns its input parser, operation, datasets, context, and content.
Pass its content to `<DataApp details={[groupDetail]}>`:

```tsx
// ... operations, sampleDataContext, main view, datasets, and countsFinding
// ... defineDetailView from the main view's createDataHooks() result
const groupView = defineDetailView({
  id: 'group',
  title: 'Group counts',
  operation: 'sampleCountsByGroup',
  dataContext: sampleDataContext,
  parseInput: operations.sampleCountsByGroup.input,
  describeInput: ({ groupName }) => `group ${groupName}`,
  emptyFallback: { title: 'No matching group' },
});
const groupCounts = groupView.dataset({
  name: 'Group counts',
  rowKey: row => row.groupName,
  columns: {
    groupName: {},
    sampleCount: { format: { kind: 'count' } },
  },
  evidence: { id: 'group-counts', glossaryIds: ['sampleCount'] },
});
const groupDetail = groupView.content(result => (
  <TableWidget dataset={groupCounts} source={result} />
));

function App() {
  return (
    <DataApp
      view={sampleCountsView}
      datasets={[sampleCounts]}
      story={[countsFinding]}
      details={[groupDetail]}
    >
      <DataSection content={sampleContent} />
    </DataApp>
  );
}
```

- The destination's operation lists the displayed filters it reads in
  `filters` and parses only its own fields, such as a record ID, with `input`.
- An action or `metric.records()` returns those own fields and any filter it
  narrows, such as the clicked group; the other filters carry over.
- Pass serializable IDs, never records or credentials. `parseInput` can reuse
  the operation's `input`.
- Detail content receives `result.scope`; `describeInput` defaults to the
  filters' description.

### Contributing metric records

Use `metric.records()` when a detail shows the records behind that metric, then
pass it to `<MetricWidget records={...}>`. Match record inclusion to the metric
and explain non-additive measures or completeness limits. Query matching records
rather than filtering a capped dashboard preview; use server pagination for
larger populations.
