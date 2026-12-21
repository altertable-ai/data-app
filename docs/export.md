# CSV export

Pass a nonempty `datasets` list to the bound `<DataApp>` from
`@altertable/data-app-react` to offer CSV export in the toolbar or as an
embedded [page action](embed.md#page-actions). Omit `datasets` to omit export.
Set `showToolbar={false}` to hide all page actions while keeping declared filters
and request feedback.

Use the [dataset bindings](widgets.md#declare-datasets-and-metrics) that
supply the displayed widgets. For datasets from other views, include those
views in `summaryViews` so they load with the page.

```tsx
// ... sampleCountsView, sampleCounts, and countsContent
function App() {
  return (
    <DataApp view={sampleCountsView} datasets={[sampleCounts]}>
      <DataSection content={countsContent} />
    </DataApp>
  );
}
```

Export uses the displayed rows, columns, and scope, including during refresh
or after a failed update. Preserve the displayed grain and reuse a dataset
for visuals sharing the same rows.

One dataset downloads as CSV. Multiple datasets offer individual downloads and
**Export all** as ZIP. Filenames use the displayed scope. Accessors must return
raw values. Null and undefined export as empty cells. Measured zero stays
zero. Export handles quoting and spreadsheet formula protection.
