# Widgets and narrative

## Choose a widget

Metrics, tables, and visualizations from `@altertable/data-app-react` consume a
view's datasets or metrics and a source. For static displays, use
[direct UI composition](ui.md). Manage requests in [views](views.md).

| Need                                             | Component               |
| ------------------------------------------------ | ----------------------- |
| Metric with formatting, comparison, and evidence | `<MetricWidget>`        |
| Custom chart or alternate chart views            | `<VisualizationWidget>` |
| Records to sort, filter, search, and page        | `<TableWidget>`         |
| Narrative panel                                  | `<TextWidget>`          |
| Borderless explanatory prose                     | `<TextContent>`         |
| One data-dependent phrase within static prose    | `<DataValue>`           |

Use `<Stack>` for reading order and `<Grid>` for peers. Read [layout](layout.md)
to join rows, change spans, or separate topics.
`<Skeleton>` supports custom fallback content.

A widget with evidence has a menu that shows its `description`, opens its details,
and copies its SQL. Its button appears on hover or focus, and always on touch. Keep what readers must see at a glance, such as a scope or a
caveat, in the title or the content. Name `queryNames` in the evidence when a widget
reads only some of its glossary terms' queries; otherwise the menu lists them all.

## Choose a visualization

Choose the component by the user's question. Compose dataset visuals inside
`<VisualizationWidget>`; use `<MetricWidget>` for a headline value. Charts and
lists come from `@altertable/data-app-react/ui`; `<Comparison>` comes from the
root `@altertable/data-app-react` entry.

| Question                                  | Component and constraint                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------- |
| Show a time trend                         | `<Chart>` with a `line` series; `previous` compares periods                |
| Show volume over time                     | `<Chart>` with an `area` series, or `bar` for counts per interval          |
| Compare a few categories                  | `<Chart>` with a `bar` series, in rank or the categories' own order        |
| Compare categories with long names        | `<Chart orientation="horizontal">` with `bar` series                       |
| Rank many items, or items with long names | `<RankedList>`: top pages, sources, countries; `previous` adds the change  |
| Split a measure by a few groups           | `<Chart>` with stacked `bar` or `area` series that add up to the total     |
| Show parts of a whole                     | `<PieChart>` for up to about five exclusive parts; include Other           |
| Show shares of an observed total          | `<Breakdown>` with an explicit total                                       |
| Combine measures in different units       | `<Chart>` with several series; `axis: 'end'` for the second unit           |
| Relate two numeric measures               | `<ScatterChart>` with independent X/Y observations                         |
| Show a value across two categories        | `<Heatmap>`: weekday by hour, team by week; a calendar is a `<ChartFrame>` |
| Show a distribution of individual values  | `<BeeswarmChart>` for employee start dates or delivery times               |
| Show an amount per country                | `<WorldMap>`, flat or as a globe; rank countries with a `<RankedList>`     |
| Draw a chart no component covers          | `<ChartFrame>` with scales, `<ChartAxis>`, and `<PlotLabel>`               |
| Follow people toward one goal             | `<FunnelFlow>` with step counts; `exits` lists where people went           |
| Compare groups across the same steps      | `<FunnelChart>` with a row per step and group                              |
| Show return by elapsed interval           | `<RetentionChart>` with a row per cohort and period                        |
| Explore event paths                       | `<JourneyChart>` with a row per path, its count, and its outcome           |
| Compare periods                           | `<Comparison>` with a bound metric                                         |
| Inspect exact values                      | `<TableWidget>` with a dataset binding                                     |

Avoid a pie with more than about five parts, stacks whose parts do not add up
to a meaningful total, and a second axis for the same unit: use bars or a
`<RankedList>`, separate series, or one axis. A bar chart whose category names
do not fit turns horizontal on its own; `orientation="vertical"` keeps columns
for ordered categories, such as hours. Bars keep lengths proportional to their
values; `<RankedList>` compresses them so a long tail stays visible.

Use widget `views` for alternate representations of one dataset. Check
[chart input constraints](ui.md#charts) before adapting rows, and keep exact
values available in a table when they matter.

## Declare datasets and metrics

The sample-count example below uses the views from [views](views.md). Use
`<Chart>` from `@altertable/data-app-react/ui`. Bind reusable selections to the
view whose operation returns them. Declare evidence references directly; the
view validates them against its own context. A dataset's columns supply
formatted table cells and the raw values that CSV export, sorting, and column
filters use. Order rows in the operation; pass `defaultSort` to `<TableWidget>`
only when the table should open in another order. Widgets derive their readings,
evidence, and empty fallback from the binding. Declare at least one dataset
column. Metric selectors may return `previous` only when the view's operation
reads a `dateTimeRangeFilter()` with `comparison`.

```tsx
// ... sampleCountsView, sampleTotalView, and imports
const sampleCounts = sampleCountsView.dataset({
  name: 'Sample counts',
  rowKey: row => row.groupName,
  evidence: { id: 'counts-by-group', glossaryIds: ['sampleCount'] },
  columns: {
    groupName: { label: 'Group' },
    sampleCount: { format: { kind: 'count' } },
  },
});
const totalSamples = sampleTotalView.metric(
  {
    id: 'total-samples',
    glossaryId: 'sampleCount',
    label: 'Total samples',
    format: { kind: 'count', compact: true },
  },
  total => ({ current: total.sampleCount })
);
const totalContent = sampleTotalView.content(result => (
  <MetricWidget metric={totalSamples} source={result} />
));
// The table and chart are two representations of the same rows.
const countsContent = sampleCountsView.content(result => (
  <Grid columns={2}>
    <TableWidget dataset={sampleCounts} source={result} />
    <VisualizationWidget dataset={sampleCounts} source={result}>
      {rows => (
        <Chart
          ariaLabel="Sample counts by group"
          rows={rows}
          x="groupName"
          series={[
            {
              id: 'sampleCount',
              label: 'Samples',
              mark: 'bar',
              value: 'sampleCount',
            },
          ]}
        />
      )}
    </VisualizationWidget>
  </Grid>
));
```

Render each content in its own `<DataSection>`.

Column keys supply IDs and default labels; set `label` for a different header. A
column named after a row field reads that field. Set `value` for a computed
column, such as `{ value: row => row.revenue / row.orders }`, and `select` when
the operation returns an object rather than its rows, such as
`select: summary => summary.rows`. Keep row keys stable and unique. A column with a metric
format can also set `bar`, `previous` with `favorableDirection`, and
`total: 'sum'` or `'average'`. Metric comparisons require
that reporting period.

Other column options:

- `cell: (row, cell) => ...` renders custom content; CSV exports the raw
  value. Wrap text in `cell.mark(cell.text)` to keep search marks.
- `format: { kind: 'category' }` gives each value the color it has in charts.
- `glossaryId` shows that glossary entry's definition on the column header.
- `filter` names the filter this column's values narrow, for
  [drilling into a row](#explore-a-widget).
- `priority: 'low'` hides the column on narrow tables until the person shows it.
- `search: true` marks the page search only in the columns it reads.

People can hide columns, sort, and filter from each header's menu, and show
hidden columns again from any header or the marker left in their place. A dataset
table keeps those choices in the URL unless the app controls them.

A table's `search` adds a field above it that searches the supplied rows. Start
with a `label`, which searches every text column, and add only what differs:

- `attributes` chooses the fields to search, and `mode: 'fuzzy'` ranks
  approximate matches.
- `find: (rows, query) => rows` replaces the matching. Return the supplied rows,
  best first; `searchItems()` can do part of the work.
- `mark: (text, { query, column }) => match` changes what cells highlight.
- `value` and `onChange` control the query; `defaultValue` only starts it.

```tsx
// ... orders and result; `status:open lamp` finds open orders for a lamp
<TableWidget
  dataset={orders}
  source={result}
  search={{
    label: 'Search orders',
    find: (rows, query) => {
      const { status, words } = parseOrderQuery(query);
      return searchItems(rows, words, {
        attributes: [{ name: 'product', getter: row => row.product }],
      })
        .map(hit => hit.item)
        .filter(row => !status || row.status === status);
    },
    mark: (text, { query }) =>
      matchSearchText(text, parseOrderQuery(query).words),
  }}
/>
```

The field, result count, empty state, column filters, and sorting work the same
with any `find`. Import `searchItems` and `matchSearchText` from
`@altertable/data-app-react/ui`.

Tables search and paginate only supplied rows. Use query-backed pagination with
a stable sort and total `count` for larger datasets. Provide useful
`emptyFallback` and `noMatchesFallback` copy. Supply `onClearFilters` only while
relevant server filters are active, preserving unrelated selections. A table
emptied by the page search offers to clear the search.

## Narrative text

Use `<TextContent>` for prose within a page or custom layout, and `<TextWidget>`
when the explanation belongs in a titled panel alongside other widgets.

Give text a purpose: frame the question, explain how to interpret a comparison,
qualify a finding, or suggest what to explore next. Choose the content for the
user's question.

For data-dependent text, pass `metric` or `dataset` and `source` to
`<TextWidget>`. It derives its title and evidence. A metric formats its current
value by default; use a child renderer for authored prose. Dataset renderers
receive displayed rows, including an empty selection, so they can explain zero
activity.

Use `<DataValue metric={totalSamples} source={result} />` for a formatted value
inside static prose, or pass a dataset and row renderer. Its default loading
fallback is an inline skeleton. Use `<DataValue scope={result.scope} />` for a
scope label. Use `<TextContent>` for static instructions; local filters should
feed the same filtered data to the text and its related visualization.

## Custom visuals and controls

Render [built-in charts](ui.md#charts), `<RankedList>` and `<Breakdown>`
included, inside `<VisualizationWidget dataset={dataset} source={result}>`;
`<Comparison>` composes inside any authored widget. The dataset owns evidence
and empty copy, and an empty row selection shows that fallback. A
visualization's `views` keep the chosen view in its inspection sheet: give
views stable IDs, and keep interactive state above the widget, since
inspection may render it again.

## Explore a widget

A widget's title opens its Explore panel. The panel starts from the page's
filters and keeps its own: changing them reruns the widget's operation and leaves
the page alone. The path at the bottom undoes steps, the URL holds them for Back
and shared links, and **Apply to page** gives the page the panel's filters.

Its tabs are the page's other tables and visualizations on the same view whose
evidence shares a glossary term, each drawn from the panel's result. Metrics that
share one stay above them. So a "Sales" metric beside "Sales by country" and "Sales
by day" breaks down by both, and picking a country moves on to its days. In
`glossaryIds`, name every term a widget measures and no other; a widget that shares
none stands alone. The **About** tab holds the description, glossary, and SQL.

To let people drill into a row, name the filter that a column's values narrow:

```ts
// ... salesView, whose operation reads { country, period }
const salesByCountry = salesView.dataset({
  name: 'Sales by country',
  rowKey: row => row.country,
  evidence: { id: 'sales-by-country', glossaryIds: ['sales'] },
  columns: {
    country: { filter: 'country' },
    sales: { format: { kind: 'count' } },
  },
});
```

- Tables need nothing else. Pass a chart the `actions` its callback receives, as
  `itemActions={actions}`; the widget needs no `actions` of its own.
- A column can narrow a dimension, choice, multi-choice, or date filter. Its
  `value` is the filter's own value, not a label. A date filter takes one
  calendar day, such as `2026-03-09`; use `action.filter()` for weeks or months.
- Read rows, metrics, and scope from the binding or callback. Content that reads
  `result.data` or `result.input` directly keeps showing the page's.
- Widgets of a [detail destination](views.md#detail-destinations) have no page
  filters to change, so their panel shows the data as displayed.

## Exploration actions

Declare actions on their dataset or metric and pass them to its widget. A detail
mapping receives the row and the displayed operation input. It returns the
destination's own fields and any filter it narrows, such as the clicked group;
the other filters the destination's operation reads carry over from the
displayed scope.
Narrow a dimension filter to the clicked member with an include selection, and
use `when` to offer an action only on the rows it applies to:

```ts
// ... breakdown rows with { kind, id }, and an ordersView reading { country }
action.detail({
  label: 'View orders',
  target: ordersView,
  when: row => row.kind === 'country',
  input: row => ({
    country: { kind: 'include', members: [{ kind: 'value', value: row.id }] },
  }),
});
```

Both `children` and alternate-view `render` callbacks receive the displayed rows
and the same action resolver.

```tsx
// ... sampleCountsView, sampleCounts, and groupView
const groupActions = sampleCounts.actions(
  action => ({
    group: action.detail({
      label: 'View group',
      target: groupView,
      input: row => ({ groupName: row.groupName }),
    }),
  }),
  { primary: 'group' }
);

const sampleContent = sampleCountsView.content(result => (
  <VisualizationWidget
    dataset={sampleCounts}
    source={result}
    actions={groupActions}
  >
    {(rows, actions) => (
      <Chart
        ariaLabel="Sample counts by group"
        rows={rows}
        x="groupName"
        series={[
          {
            id: 'sampleCount',
            label: 'Samples',
            mark: 'bar',
            value: 'sampleCount',
          },
        ]}
        itemActions={actions}
      />
    )}
  </VisualizationWidget>
));
```

`groupView` is the destination from the detail-view example.
Pass dataset actions to `<TableWidget>` or `<VisualizationWidget>`;
metric actions use `metric.actions()` and `<MetricWidget>`. Actions must belong
to the binding rendered by the widget. Metric mappings receive `undefined` for
the row and displayed input as their second argument.

`view.filter()` targets filters, not display choices; an optional `breakdown`
updates one chart's display choice in the same history entry. Filters keep
unrelated selections. Declare a chart's breakdown choices apart from scope
filters.

A day drill passes its day. A value-band drill passes a stable band ID; validate
it in the destination operation and derive bounds there. Query matching
records rather than filtering a capped dashboard preview. See
[detail destinations](views.md#detail-destinations).
