# Direct UI composition

Import from `@altertable/data-app-react/ui` for charts, custom controls, or a
deliberately custom shell. For data-backed content, prefer declared views
and bound widgets from `@altertable/data-app-react`.

`<DataApp>` from `@altertable/data-app-react` renders a setup or static screen
when it has a `dataContext` and no `view`. `<DataWidget>` supplies a generic
frame for deliberately custom content. Use `<GettingStarted>` for
connection setup. Fetched data belongs to a declared view; avoid inventing
request states to populate a shell.

Custom controls own values and change handlers; use `useAppFilters()` for
custom URL state. Use `<DataTable>` for custom tables and `<Tabs>`, `<Sheet>`,
and `<HelpPopover>` for navigation and overlays.

Standalone `<AboutData>`, glossary components, and `<PresentStory>` support
custom inspection and presentation. Supply registered context and evidence, and
derive findings from the displayed data. Standard widgets and `<DataApp>`
already own these experiences.

For framework mounting, `<DataAppProvider app={dataApp}>` supplies app identity, shared requests and one inspection sheet. Wrap custom shells in it; app components inherit identity and appearance.
`mountDataApp()` installs styles. For a custom root using `DataAppProvider`, call
`injectDataAppStyles()` before mounting; imports do not install styles.

## External links

Use `<ExternalLink>` for HTTPS destinations in widget content:

```tsx
import { ExternalLink } from '@altertable/data-app-react';

function ReportLink() {
  return (
    <ExternalLink href="https://example.com/report">
      View full report
    </ExternalLink>
  );
}
```

For programmatic navigation, import `navigateNewTab`, `navigateNewWindow`, or
`navigateNewWindowOrTab` from `@altertable/data-app/client`.

## Tooltips and explanations

Use `<Tooltip>` for a short, supplemental description of an already labeled
control. Pass one child that forwards `aria-describedby` to its focusable DOM
element. Keep the accessible name on the control itself. `<IconButton>` already
includes a tooltip; use its `tooltip` prop to customize the hint.

```tsx
import { Button } from '@altertable/data-app-react';
import { Tooltip, TooltipProvider } from '@altertable/data-app-react/ui';

function ExportActions({ exportRows }: { exportRows: () => void }) {
  return (
    <TooltipProvider>
      <Tooltip content="Download the rows in the current view">
        <Button onClick={exportRows}>Export CSV</Button>
      </Tooltip>
      <Tooltip
        content="Available after data loads"
        tabIndex={0}
        role="group"
        aria-label="Export all rows unavailable"
      >
        <Button disabled>Export all rows</Button>
      </Tooltip>
    </TooltipProvider>
  );
}
```

A standalone `<Tooltip>` works
without a provider; wrap adjacent custom controls in `<TooltipProvider>` to share
the first-hover delay and open subsequent hints immediately. Keyboard focus opens
hints immediately. The pointer can move onto the hint to keep it visible; Escape
or pressing the control dismisses it. Existing descriptions, child handlers, and
refs are preserved. Native span props and `ref` target the wrapper; make that
wrapper focusable for disabled controls or plain text.

Keep tooltip content non-interactive. Use `<HelpPopover>` for links, actions,
longer explanations, or information users must be able to open on touch devices.
Use `content={null}` to suppress an unavailable hint. Portals escape clipping
containers and stay inside a surrounding native dialog automatically; use
`portalRoot` only when a custom overlay needs a specific destination.

## Custom activity labels

For a custom activity label, wrap `<ShimmerText>` in `<output>`:

```tsx
import { ShimmerText } from '@altertable/data-app-react/ui';

function LoadingLabel() {
  return (
    <output>
      <ShimmerText>Loading results</ShimmerText>
    </output>
  );
}
```

## Keyboard actions

Use `isPlainKeyEvent()` from `@altertable/data-app-react/ui` in custom key handlers so local actions
leave shortcut modifiers and IME composition untouched:

```tsx
function SearchInput() {
  // ... submit handler
  return (
    <input
      aria-label="Search"
      onKeyDown={event => {
        if (event.key === 'Enter' && isPlainKeyEvent(event.nativeEvent)) {
          event.preventDefault();
          submit();
        }
      }}
    />
  );
}
```

Pass `{ allowShift: true }` when the handler also supports Shift gestures.

## Choose a selection control

Use `<DimensionPicker>` for typed field filters and `<ChoicePicker>` for searchable
values.

Use `<MenuTrigger>`, `<MenuButton>`, `<MenuPopover>`, `<Menu>`, and `<MenuItem>`
for commands or short choice menus
such as sort order or display mode. Actions use `onAction`. Set
`selectionMode="single"` for mutually exclusive choices (radio menu items), or
`selectionMode="multiple"` for independent toggles (checkbox menu items). Keep search fields and form inputs outside menus.

```tsx
<MenuTrigger>
  <MenuButton>Sort order</MenuButton>
  <MenuPopover>
    <Menu
      aria-label="Sort order"
      selectionMode="single"
      selectedKeys={[sortOrder]}
      onSelectionChange={keys => {
        if (keys !== 'all') setSortOrder(String([...keys][0]));
      }}
    >
      <MenuItem id="highest">Highest first</MenuItem>
      <MenuItem id="lowest">Lowest first</MenuItem>
    </Menu>
  </MenuPopover>
</MenuTrigger>
```

`<MenuButton>` accepts text or icons; give icon-only buttons an accessible name.
`<MenuPopover>` owns placement and popup styling.

Use `<MenuSection>` for grouped choices and `<MenuSeparator>` between groups.
Selection indicators derive from `selectionMode`; do not add checkbox markup.

## Charts

Choose a chart using the [visualization guide](widgets.md#choose-a-visualization).
Import `<Chart>`, `<PieChart>`, or `<ScatterChart>` from
`@altertable/data-app-react/ui`. `<Chart>` draws lines, areas, and bars over time
or categories; see [time series and category charts](#time-series-and-category-charts).
Compose the visual inside `<VisualizationWidget dataset={dataset} source={result}>`
so rows, loading state, evidence, and inspection come from that dataset.
Label a null dimension, such as `'Unknown'`, in the query. Charts skip rows they
cannot draw, report a diagnostic warning, and their widget tells viewers how
many items are not shown; fix the query or mapping that produced them.

Match `valueFormat` to the measure: `{ kind: 'count' }`, `{ kind: 'ratio' }`
(fractions displayed as percentages), or `{ kind: 'currency', currency: 'USD' }`.
The format applies consistently to the axis, tooltips, and callouts. For other
units, pass a function, such as `` value => `${value.toFixed(2)}s` ``.

`<LineChart>`, `<AreaChart>`, and `<BarChart>` are deprecated: they draw one
series of `{ id, label, value, time? }` items with `<Chart>`. `<ComposedChart>`
is deprecated too: it reads its `XAxis`, `YAxis`, `Line`, `Area`, `Bar`, and
`ReferenceLine` parts into `<Chart>` series, and ignores layout props that
`<Chart>` now owns, such as margins, tick lists, and bar sizes. Move to
`<Chart>` when you next change a chart.

Pie slices represent mutually exclusive parts of one total; shares
use the sum of supplied items, so include Other when showing a subset of the
whole. Scatter points represent independent X/Y observations.

Pie slices, scatter points, and journey events take `itemActions` and `menu`,
like bars and ranked rows. A sole or `primary` action runs on press; other
actions open on press. The context menu, by right-click, Shift+F10, or the Menu
key, always opens and adds copying. Keyboard users reach a pie's parts through
its legend rows.

Use `useSvgId()` for stable IDs when composing custom SVG definitions.

### Time series and category charts

`<Chart>` plots rows directly: no item mapping. `x` names a field, or returns,
a `Date` or ISO date for a time axis, or a category name. Every accessor here,
and in `RankedList` and `FunnelFlow`, takes a field name such as `'revenue'`,
checked against the row type, or a function for anything computed. Each series reads one measure and
draws a `line` (default), `area`, or `bar`; bars and areas with the same
`stack` add up, and `axis: 'end'` draws a second unit on its own axis with
its own `valueFormat`. Return `null` for a missing value: the line breaks
instead of dropping to zero. Samples keep their real time spacing, so fill
missing periods only where zero is the true value.

```tsx
// ... dailyLoad dataset with { day, p50, previousP50 } rows
<VisualizationWidget dataset={dailyLoad} source={result}>
  {rows => (
    <Chart
      ariaLabel="Median page load, by day"
      rows={rows}
      x="day"
      valueFormat={seconds => `${seconds.toFixed(2)}s`}
      series={[
        {
          id: 'p50',
          label: 'Median load',
          mark: 'area',
          value: 'p50',
          previous: 'previousP50',
          callouts: ['max', 'last'],
        },
      ]}
    />
  )}
</VisualizationWidget>
```

- `previous` reads the same measure in the comparison period, aligned to the
  row, such as from a `dateTimeRangeFilter()` with `comparison`. The chart
  draws it dashed and shows the change in its tooltip; name the period with
  `comparisonLabel`.
- `callouts` label the series' `'min'`, `'max'`, or `'last'` value on the plot.
- `references` draw labeled horizontal lines, such as a target.
- Pass one `useChartLink()` to charts that should move together: inspecting a
  time or category, highlighting a series ID, and zooming show in all of them.
- Dragging across a time chart zooms in; pass `onRangeSelect` to apply the
  range instead, such as to a date filter.
- To keep what the reader chose, such as in the URL, pass `zoom` with
  `onZoomChange`, and `hiddenSeries` with `onHiddenSeriesChange`. Without them,
  each chart keeps its own.
- `itemActions` run on the inspected row, by click or Enter. Every sample also
  has a context menu, by right-click, Shift+F10, or the Menu key, which lists
  the actions and copying: the sample's name, a summary of every series with
  its comparison, and the samples in view as a table.
- `menu` adds entries to that menu: sections of actions with an `icon`,
  `href`, or `detail`, `kind: 'submenu'` entries, and
  `kind: 'checkboxes'` sections. Mark one action `primary` to run it on click.
- `tooltip` draws the inspected sample's reading; the chart still places it.
  Render `<ChartTooltipContent reading={reading} />` inside to add to the default.

To draw every menu another way, wrap charts in `<VisualizationProvider
renderMenu={request => …}>`. The request names the menu, its sections, and its
anchor; call `request.onClose()` once it closes. Extend the default by
rendering `<ActionMenu {...request} sections={…} />`.

### Ranked lists

Use `<RankedList>` for top pages, sources, countries, and other rankings. Bars
scale by square root so the long tail stays visible; pass `previous` to show
the change and `rise="bad"` when a rise is bad news. Rows take `itemActions`
and `menu` like charts: a press runs the primary action, and `selected` marks
the active filter. `limit` shows that many rows with a button for more.

### Funnel flows

Use `<FunnelFlow>` for people moving through ordered steps toward a goal, such
as pages before a signup. Each step shows how many reached it, the share that
continued, and the drop-off, with the biggest one marked. `exits` fills the
space below each step, such as with a `<RankedList>` of where people went
instead. Step headings take `itemActions` and `menu`. `columns` pads shorter
funnels so several line up. Use `<FunnelChart>` instead to compare populations.

### Product analytics charts

Use `<FunnelChart>`, `<RetentionChart>`, and `<JourneyChart>` from `@altertable/data-app-react/ui`
inside `<VisualizationWidget>`. Derive inputs from the displayed rows; the
binding owns loading, evidence, CSV, and story content. The query owns counting,
conversion windows, and cohort definitions; these components visualize results.

- `<FunnelChart>`: ordered steps and aligned, nonincreasing counts per population.
- `<RetentionChart>`: numeric offsets, fractional rates (`0.25`, not `25`), retained
  counts, and cohort size. Distinguish unobserved (`null`), observed zero, and
  observed but still accumulating (`incomplete`) periods. Offset labels come from
  supplied points; numeric spacing preserves elapsed distance.
- `<JourneyChart>`: full ordered paths with counts and outcomes; preserve repeated
  events and mark cut-off paths as `truncated`.

Search [REFERENCE.md](../REFERENCE.md) for `FunnelChartSeries`,
`RetentionChartPoint`, and `JourneyChartPath` before adapting displayed rows.

### Loading and empty states

Every visualization takes `loading` and `empty`. While `loading`, it draws its own
shape at its final size, pulsing, so nothing moves when data arrives; a `Chart`
keeps its legend, since that comes from `series`. With no data, the same shape
recedes behind `empty`, which defaults to "No data". Say why it is empty and what
to try instead:

```tsx
<RankedList
  ariaLabel="Referrers"
  loading={referrers.loading}
  rows={referrers.value ?? []}
  id={row => row.host}
  label={row => row.host}
  value={row => row.visits}
  empty={
    <>
      <p>No referrers yet</p>
      <p>Visits from other sites show up here.</p>
    </>
  }
/>
```

The first paragraph reads as the title.

### Legends

`<Chart>` and the product analytics charts include a legend when they draw more
than one series: hovering a name highlights its series, and clicking hides or
shows it. To label another visual, compose `<ChartLegend>` with
`<ChartLegend.Item>`, `<ChartLegend.Marker>`, and `<ChartLegend.Label>`, using the
same names and colors as the plot. `<PieChart>` includes a legend by default;
`showLegend={false}` omits it.

## Filter controls

Direct controls own accessible input and call the supplied change handler;
filter declarations own URL state, validation, and operation meaning.

| Control                            | Use                                                               |
| ---------------------------------- | ----------------------------------------------------------------- |
| `<SearchField>`                    | Search text                                                       |
| `<Select>`                         | One choice from a small fixed list                                |
| `<ChoicePicker>`                   | Searchable choices with explicit `selectionMode`                  |
| `<RadioGroup>` and `<Radio>`       | Visible exclusive choices                                         |
| `<CheckboxGroup>` and `<Checkbox>` | Visible independent choices                                       |
| `<SegmentedControl>`               | Compact radio choices                                             |
| `<NumberField>`                    | Localized numeric input; empty is `null`                          |
| `<NumberRangeField>`               | Exact, inclusive minimum/maximum; omitted bounds are unrestricted |
| `<DateTimeRangePicker>`            | Datetime ranges with an exclusive end                             |
| `<DimensionPicker>`                | Typed categorical predicates with fixed or facet options          |

```tsx
function FilterChoices() {
  // ... metric, statuses, and their change handlers
  return (
    <>
      <RadioGroup label="Metric" value={metric} onChange={setMetric}>
        <Radio value="orders">Orders</Radio>
        <Radio value="revenue">Revenue</Radio>
      </RadioGroup>

      <CheckboxGroup label="Statuses" values={statuses} onChange={setStatuses}>
        <Checkbox value="paid" label="Paid" />
        <Checkbox value="pending" label="Pending" />
      </CheckboxGroup>
    </>
  );
}
```

A standalone `<Checkbox>` uses `checked` and `onChange`; group items use `value`.

Use `<FilterBar>` to arrange predicates and `<ControlBar>` for a row of mixed
search, filter, and display controls. Use `<FilterActions>` for Clear or paired Apply/Cancel actions on
app-owned drafts; provide the handlers for your applied state.

Use `<NumberFilterPicker>` for a numeric predicate popover or numeric fields
for inline forms.

Use `<Button variant="primary">` for the main committing action, such as Apply.
Use outline and ghost buttons for secondary actions.
Use `<Button variant="inline">` for actions within text or table cells. Use buttons for opening sheets and links for URL navigation.

## Datetime selection

Prefer a [datetime filter](filters.md#date-ranges)
for generated controls and URL state. For custom screens, `<DateTimeRangePicker>`
accepts the same `DateTimeRange` and preset sets, with calendar and natural-language
entry. Pass `policy={period.policy}` to apply a date filter's coverage and time
zone. See its props in [REFERENCE.md](../REFERENCE.md).
