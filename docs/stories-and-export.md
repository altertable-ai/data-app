# Stories and CSV export

The bound `<DataApp>` from `@altertable/data-app-react` accepts an optional `story`
list of findings and an optional nonempty `datasets` list. Omit either prop to omit its
toolbar control, or the matching [page action](embed.md#page-actions) when embedded.
Supplied features use the displayed snapshot, including during refresh or failure.
Set `showToolbar={false}` to omit page actions together; data loading, error states,
and declared filters remain available. Setup and static screens omit `view`.

These are component contracts. The app brief determines the
intended presentation and export coverage. A presentation story is distinct from
explanatory prose in the app body.

## Present data with stories

This example adds a story to the sample-count bindings in [widgets](widgets.md).
Declare each finding on the view that owns its metric or dataset, and reference that
binding as `evidence`. `present()` receives that view's displayed snapshot. Return a
headline and visual, or `null` when the result doesn't support the finding, such as
a trend without a comparison period. Derive scope from the same snapshot:

```tsx
// ... sampleCountsView, sampleTotalView, sampleCounts, totalSamples, and contents
const totalFinding = sampleTotalView.finding({
  id: 'total-samples',
  evidence: totalSamples,
  present(snapshot) {
    const { value } = totalSamples.read(snapshot);
    return {
      headline: `Total samples: ${formatMetric(value.current, totalSamples.definition.format)}`,
      context: sampleTotalView.scope(snapshot),
      visual: <MetricWidget metric={totalSamples} source={snapshot} />,
    };
  },
});

function App() {
  return (
    <DataApp
      view={sampleCountsView}
      summaryViews={[sampleTotalView]}
      datasets={[sampleCounts]}
      story={[totalFinding]}
    >
      <DataSection content={totalContent} />
      <DataSection content={countsContent} />
    </DataApp>
  );
}
```

List findings in presentation order, and keep a story to eight or fewer. To combine
data from several views in one finding, return it from one operation.

List a view in `summaryViews` only when the story or export reads it: summary
views load with the page instead of when their sections near the viewport.

Import `formatMetric()` from `@altertable/data-app/format` for formatted headlines.

## Export displayed data as CSV

Declare [datasets](widgets.md#declare-datasets-and-metrics) once and pass
`datasets={[sampleCounts]}`. List datasets from `view` or a summary view; each
exports its bound rows and columns. Preserve the displayed grain; reuse a dataset
for visuals sharing the same rows.

One dataset downloads as CSV; multiple datasets offer individual downloads and
**Export all** as ZIP. Filenames use the displayed scope. Accessors must return
raw values: null and undefined export as empty cells, and measured zero stays
zero. Export handles quoting and spreadsheet formula protection.
