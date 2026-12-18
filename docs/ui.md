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

Choose a chart with the [visualization guide](widgets.md#choose-a-visualization),
import it from `@altertable/data-app-react/ui`, and render it inside
`<VisualizationWidget dataset={dataset} source={result}>`: the widget supplies
rows, loading, evidence, and inspection. Label null dimensions in the query,
such as `'Unknown'`; rows a chart cannot draw are skipped and counted in the
widget.

Charts take the rows as they come. Each field, such as `id`, `label`, `value`,
`x`, or `y`, is a field name, checked against the row type, or a function of
the row; actions, menus, and tooltips receive the original row.

Match `valueFormat` to the measure: `{ kind: 'count' }`, `{ kind: 'ratio' }`
for fractions shown as percentages, `{ kind: 'currency', currency: 'USD' }`, or
a function such as `` value => `${value.toFixed(2)}s` ``. A scatter takes
`xFormat` and `yFormat` instead. A `unit` names what values count, such as
`'visits'`, or `{ one: 'visit', other: 'visits' }` so a count of one reads in
the singular.

`<LineChart>`, `<AreaChart>`, `<BarChart>`, and `<ComposedChart>` are
deprecated; use `<Chart>`. `<Ranking>` is deprecated; use `<RankedList>`.

### Actions and menus

Every visualization's items (samples, bars, slices, points, rows, steps, and
journey events) take `itemActions` from the widget and `menu` for more
entries. A press runs the sole action, or the one marked `primary`, and
otherwise opens the menu. Right-click, Shift+F10, or the Menu key always opens
it, with copying added: the item, its reading, and every item as a table.
Each entry runs `onSelect`, follows `href`, or both, and can have an `icon` or
`detail`; use `kind: 'submenu'` and `kind: 'checkboxes'` for nested and toggled
entries.

To draw menus another way, wrap charts in `<VisualizationProvider
renderMenu={request => …}>` and call `request.onClose()` once the menu closes.
Render `<ActionMenu {...request} sections={…} />` to extend the default.

### Slots

Slots take typed state and return content; the chart keeps placement, hover,
and accessibility. Wrap the exported default to extend it, or return `null` to
leave the slot empty.

| Slot      | On                       | Receives                      | Default                                                               |
| --------- | ------------------------ | ----------------------------- | --------------------------------------------------------------------- |
| `tooltip` | Chart, Funnel, Retention | the reading, values formatted | `ChartTooltipContent`                                                 |
| `tooltip` | Pie, Scatter, Heatmap    | the reading, values formatted | `PieTooltipContent`, `ScatterTooltipContent`, `HeatmapTooltipContent` |
| `tooltip` | ChartFrame               | the item                      | its label over its reading                                            |
| `center`  | Pie                      | `{ totalText, unit, active }` | `PieCenter`                                                           |
| `toolbar` | Chart                    | `{ zoom, resetZoom }`         | `ChartToolbarContent`                                                 |
| `card`    | Journey                  | the step, values formatted    | `JourneyCardContent`                                                  |

A Journey `card` renders inside a button, so keep it text.

### Time series and category charts

`<Chart>` plots rows directly. `x` and every series accessor take a field name,
checked against the row type, or a function. `x` gives a `Date` or ISO date for
a time axis, or a category name. Each series draws a `line` (default), `area`,
or `bar`. Series with the same `stack` add up, and `axis: 'end'` puts a second
unit on its own axis. Return `null` for a missing value so the line breaks
instead of dropping to zero; fill missing periods only where zero is true.

```tsx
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

- `previous` reads the measure in the comparison period, aligned to the row;
  name the period with `comparisonLabel`.
- `callouts` label a series' `'min'`, `'max'`, or `'last'` value; `references`
  draw labeled lines, such as a target.
- Dragging across a time chart narrows the widget's date filter, so the query
  reruns and Back undoes it. Without a date filter, the drag zooms.
- Pass one `useChartLink()` to charts that inspect, highlight, and zoom together.
- To keep the zoom or hidden series, such as in the URL, pass `zoom` with
  `onZoomChange`, or `hiddenSeries` with `onHiddenSeriesChange`.

### Parts, points, rankings, and flows

- `<PieChart>`: mutually exclusive parts of one total. Shares use the sum of
  the rows, so include Other when showing a subset.
- `<Breakdown>`: shares of an observed `total`, in one bar. What the rows
  leave of the total shows hatched, named by `remainderLabel`.
- `<ScatterChart>`: independent X/Y observations.
- `<Heatmap>`: a value at each pair of two categories, such as visits by
  weekday and hour. Set `xOrder` and `yOrder` for ordered categories, and
  `midpoint` for values either side of one, such as a change. Cells without a
  row are hatched, never zero.
- `<RankedList>`: top pages, sources, or countries. Pass `previous` for the
  change, `rise="bad"` when a rise is bad news, `selected` for the active
  filter, and `limit` to show more on request.
- `<FunnelFlow>`: people moving through ordered steps toward a goal. `exits`
  fills the space under each step, such as with a `<RankedList>` of where
  people went; `columns` lines up several funnels.
- `<FunnelChart>`: populations compared across ordered steps, with aligned,
  nonincreasing counts. Its actions, menus, and tooltips receive the step.
- `<RetentionChart>`: numeric offsets and fractional rates (`0.25`, not `25`).
  Use `null` for unobserved periods and `incomplete` for ones still
  accumulating. Its actions, menus, and tooltips receive the period.
- `<JourneyChart>`: full ordered paths with counts and outcomes. Keep repeated
  events, and mark cut-off paths `truncated`.

The query owns counting, windows, and cohorts; derive inputs from the displayed
rows. Search [REFERENCE.md](../REFERENCE.md) for each chart's input type.

### Draw a chart no component covers

Build it with `<ChartFrame>`, not raw SVG, so it gets every chart's loading
and empty states, tooltips, menus with copying, and keyboard navigation. Give
it `rows`, one per mark, and for each a `label` and a `reading`, a line per
value: the tooltip shows the label over the reading, and the accessible name
joins them. Its child draws inside an `<svg>` of the frame's size, which
defaults to the height other charts take; `height` may instead be a function
of that width. Spread `mark(row)` on the element that draws each row, passing
the row itself: a shape, or a `<g>` around several. Pass `cell` when marks form
rows and columns, as zero-based `{ row, column }`, so arrow keys follow them and
skip empty places. The frame draws every state of a mark: hovering one fades
the rest, and keyboard focus gets a ring with the theme's radius. Add no hover
or focus styles of your own.

- Place marks with `scaleLinear`, `scaleBand`, `scaleTime`, and `colorScale`.
  Band keys can be the labels themselves. For a vertical value axis, reverse
  the range, as `range: [plotBottom, plotTop]`, so larger values sit higher.
- Fill a mark without data with `style={{ fill: missingFill }}`, never as zero,
  and pass `<ColorLegend missing="No data">` to key it.
- Fill a mark that has not ended, such as an open incident, with
  `ongoingFill(color)`: it fades out to the right, or upward with
  `ongoingFill(color, 'up')`.
- Mark a target or the current time with `<ChartReferenceLine>`: give it the
  scale and `side` as for `<ChartAxis>`, the `value`, the `span` across the
  plot (its top and bottom for a bottom scale), and a `label`. Draw it after
  the marks, so none covers it.
- Give `loading` and a `shape` that matches the drawing: `columns` (the
  default), `rows` for bars or spans across, or `cells` for a grid.
- Pass a `<ColorLegend>` or `<ChartLegend>` as `legend`: the frame draws it
  above the plot at the spacing every chart keeps.
- Leave room for axes yourself: measure the widest tick label with `measure`
  for a left axis, and keep about 28 pixels under the plot for a bottom one.
- Label scales with `<ChartAxis>`: for `side="left"`, `at` is the plot's left
  edge and labels sit left of it. `grid` draws gridlines that long, the plot's
  width or height; omit it for none. A bottom axis on a `scaleTime` labels
  round dates, such as days or months, and draws a gridline at each.
  `format` gets what the scale places: a number, a band's key, or a `Date`.
- Write every other text inside the `<svg>` with `<PlotLabel>`, which keeps it
  readable over marks; any other `<text>` is reported as a warning. For text
  inside a mark, pass the mark's fill as `inside`, and the text takes the ink
  that reads on it. Its `note`
  variant suits names of places, such as months over a calendar.
- `itemActions` returns `{ id, label, onSelect, primary }` entries, and the
  primary one runs on press. For a link, pass `menu` with an entry's `href`.
- Key series with `<ChartLegend>`: give `ChartLegend.Marker` its `color`, and `hollow` for a mark the plot draws open. To let an entry pick out its marks, give the frame `group={row => key}` and the entry `<ChartLegend.Item group={key}>`: pointing at the entry, or focusing one of its marks, fades the other groups.

```tsx
<ChartFrame
  ariaLabel="Quota attainment by rep"
  rows={reps}
  label={rep => rep.name}
  reading={rep => `Won: ${usd(rep.won)}\nTarget: ${usd(rep.target)}`}
  height={reps.length * 40 + 28}
>
  {({ width, height, mark }) => {
    const x = scaleLinear({ domain: [0, maxTarget], range: [96, width] });
    const y = scaleBand({
      keys: reps.map(rep => rep.id),
      range: [0, height - 28],
    });
    return (
      <>
        <ChartAxis
          scale={x}
          side="bottom"
          at={height - 28}
          grid={height - 28}
        />
        {reps.map(rep => (
          <rect
            key={rep.id}
            {...mark(rep)}
            x={x(0)}
            y={y(rep.id)}
            width={x(rep.won) - x(0)}
            height={y.bandwidth}
            style={{ fill: 'var(--atbl-chart-1)' }}
          />
        ))}
      </>
    );
  }}
</ChartFrame>
```

Fill marks through `style`, so themes apply: `chartColor(id)` for open-ended
series, `var(--atbl-chart-1)` through `var(--atbl-chart-10)` for a fixed set
such as severities, a `colorScale` for intensity, and `var(--atbl-positive)`
and `var(--atbl-negative, var(--atbl-danger))` for gains and losses. A hand-drawn chart needs no
`evidence` in its `<DataWidget>` when its data is not a query result.

### Loading and empty states

Every visualization takes `loading` and `empty`. Loading draws the chart's own
shape at its final size, so nothing moves when data arrives. With no data, that
shape recedes behind `empty`, which defaults to "No data". Say why it is empty
and what to try; the first paragraph reads as the title:

```tsx
<RankedList
  ariaLabel="Referrers"
  loading={referrers.loading}
  rows={referrers.value ?? []}
  id="host"
  label="host"
  value="visits"
  empty={
    <>
      <p>No referrers yet</p>
      <p>Visits from other sites show up here.</p>
    </>
  }
/>
```

### Legends

Charts with more than one series include a legend that highlights a series on
hover and hides it on click. `<PieChart showLegend={false}>` omits its key. To
label another visual, compose `<ChartLegend>` with `<ChartLegend.Item>`,
`<ChartLegend.Marker>`, and `<ChartLegend.Label>`, using the plot's names and
colors. Use `useSvgId()` for stable IDs in custom SVG.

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
