# Compose, don't configure

An app author should build something new by combining exports they already know, not by waiting for a new option. Design small pieces that each do one job and fit together.

- Pass content as `children` or a render function, not as props that describe it (`title`, `showFooter`, `footerLabel`). `VisualizationWidget` hands rows to its children; the chart inside knows nothing about the widget.
- Let each declaration return a value the next one consumes, so types flow from the operation to the rendered rows: `defineView`, then `view.dataset`, then `view.content`. An author never restates a type the SDK already knows.
- Give the same concept the same name and shape everywhere. A format descriptor such as `{ kind: 'count' }` works for columns and charts alike, and controlled state pairs a value with its change event: `open` and `onOpenChange`, `selection` and `onSelectionChange`.
- A component that renders one native element accepts that element's props and `ref`, so authors use standard attributes instead of new options.
- Build SDK components from the same public pieces authors get. If a component needs private access to do its job, a public piece is missing.
- Make the common case short through defaults the SDK derives, and the rare case possible through composition, not through mode flags ([`earn-the-abstraction`](earn-the-abstraction.md)).
- Test the design by writing two different call sites. If the second one needs a new option, look for the missing piece instead.

```tsx
// Configured: every new layout needs another prop
<Widget title="Revenue" chart="bar" showLegend legendPosition="bottom" />

// Composed: the widget owns the frame, the author picks what goes inside
<VisualizationWidget dataset={revenue} source={result} title="Revenue">
  {rows => <Chart ariaLabel="Revenue" rows={rows} x="month" series={[{ id: 'revenue', label: 'Revenue', mark: 'bar', value: 'revenue' }]} />}
</VisualizationWidget>
```
