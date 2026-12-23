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
and `<HelpPopover>` for navigation and overlays; `useViewTab()` keeps a page's
tab in the URL. `searchItems()` finds items in a complete local list, and
`matchSearchText()` highlights a query in text, for `<SearchMatch>`.

Use standalone `<AboutData>` and glossary components for custom inspection.
Supply registered context and evidence. Standard widgets and `<DataApp>` already
provide inspection.

For framework mounting, `<DataAppProvider app={dataApp}>` supplies app identity,
shared requests and one inspection sheet. Wrap custom shells in it; app
components inherit identity and appearance. `mountDataApp()` installs styles.
For a custom root using `DataAppProvider`, call `injectDataAppStyles()` before
mounting; imports do not install styles.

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

A standalone `<Tooltip>` works without a provider; wrap adjacent custom controls
in `<TooltipProvider>` to share the first-hover delay and open subsequent hints
immediately. Keyboard focus opens hints immediately. The pointer can move onto
the hint to keep it visible; Escape or pressing the control dismisses it.
Existing descriptions, child handlers, and refs are preserved. Native span props
and `ref` target the wrapper; make that wrapper focusable for disabled controls
or plain text.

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

Use `isPlainKeyEvent()` from `@altertable/data-app-react/ui` in custom key
handlers so local actions leave shortcut modifiers and IME composition
untouched:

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

Use `<DimensionPicker>` for typed field filters and `<ChoicePicker>` for
searchable values.

Use `<MenuTrigger>`, `<MenuButton>`, `<MenuPopover>`, `<Menu>`, and `<MenuItem>`
for commands or short choice menus such as sort order or display mode. Actions
use `onAction`. Set `selectionMode="single"` for mutually exclusive choices
(radio menu items), or `selectionMode="multiple"` for independent toggles
(checkbox menu items). Keep search fields and form inputs outside menus.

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

Pick a chart with the [visualization guide](widgets.md#choose-a-visualization),
import it from `@altertable/data-app-react/ui`, and render it inside
`<VisualizationWidget dataset={dataset} source={result}>`, which supplies rows,
loading, evidence, and inspection. The query owns counting, windows, and
cohorts; label null dimensions in it, such as `'Unknown'`. Rows a chart cannot
draw are skipped and counted in the widget. For rows that come from no query,
such as fixed reference data, pass them to the chart in a
`<DataWidget title="…">` instead.

Check [REFERENCE.md](../REFERENCE.md) for the inputs each chart accepts.

- **Fields**: `x`, `id`, `label`, `value`, and each series accessor take a
  field name, checked against the row type, or a function of the row.
  Row actions and menus receive the original row. See [Slots](#slots) for
  each chart's tooltip input.
- **`valueFormat`**: `{ kind: 'count' }` (`compact: true` for `1.2K`),
  `{ kind: 'ratio' }` for fractions
  shown as percentages (`signed: true` for a change, as `+2.4%`),
  `{ kind: 'currency', currency: 'USD' }` (`compact: true` for `$1.2K`), or a
  function such as `` value => `${value.toFixed(2)}s` ``. Value axes shorten
  thousands, as `2K`, unless a count sets `compact: false` or a function writes
  the text.
- **`unit`**: a plural such as `'visits'`, or
  `{ one: 'visit', other: 'visits' }`; readings and menus add it to values.
  On each `<Chart>` series, omit `unit` when the format already names the
  quantity, as currency does.
- **`loading` and `empty`**: see
  [Loading and empty states](#loading-and-empty-states).
- **`itemActions` and `menu`**: see [Actions and menus](#actions-and-menus).
- **Right-to-left pages**: charts follow the nearest `dir`. Lists, legends,
  tables, funnel flows, and journeys mirror; plots with axes keep them in place.

### Time series and categories

`<Chart>` plots rows on a time axis when `x` gives a `Date` or ISO date, and
on categories otherwise. Dates without a time zone are read as UTC. Each series draws a `line` (default), `area`, or
`bar`; series with the same `stack` add up, and `axis: 'end'` puts a second
unit on its own axis. Return `null` for a missing value so the line breaks;
fill missing periods with zero only where zero is true.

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

- **`group`** splits one measure when each row holds one group, as
  `GROUP BY day, plan` returns: pass
  `series={{ group: 'plan', value: 'revenue', mark: 'bar', stack: 'plans' }}`
  instead of a list. A group without a row at an x value has a gap there.
  `groupOrder` keeps each group's color when a filter removes others. Actions
  and menus receive the first row and every row of the sample.
- **`orientation="horizontal"`** draws bars across, one row per category, with
  room for long names.
- **`xLabel` and `yLabel`** name what each axis measures, and `xFormat` formats
  its values.
- **`previous`** reads the comparison period's value from the same row, so
  the query or operation lines up each row with its counterpart, such as the
  first day of each period. Name that period with `comparisonLabel`.
- **`callouts`** label a series' `'min'`, `'max'`, or `'last'` value.
- **`references`** draw labeled horizontal lines, such as
  `[{ value: 500, label: 'Target' }]`; `axis: 'end'` measures one against the
  second axis.
- **Dragging** across a time chart narrows the widget's date filter, so the
  query reruns and Back undoes it. Without a date filter, the drag zooms.
  Only time charts select a range: other charts show the arrow, or the
  action cursor when their marks have `itemActions`.
- **`useChartLink()`**: pass one to charts that inspect, highlight, and zoom
  together, to a `<Table>` whose rows share the chart's categories or days, and
  to a `<WorldMap>` and `<RankedList>` of the same countries. For other content
  that follows the pointer, read `useChartLinkPosition(link)`: the category or
  the time in epoch milliseconds, or `null`. To point the link while no reader
  does, such as at each step of a replay, pass `useChartLink({ resting })`.
- **`timeZone`** sets whose hours and days a time axis and its readings follow,
  UTC by default. Pass it when `x` holds instants. Leave it out for buckets from
  an SDK date range, which already carry the reporting zone's clock.
- **Controlled state**: to keep zoom or hidden series, such as in the URL,
  pass `zoom` with `onZoomChange`, or `hiddenSeries` with
  `onHiddenSeriesChange`.

### Other charts

Each takes `rows`, one per item below, and field names for what it reads.

- **`<PieChart>`**, a part of one total. Shares use the rows' sum, so include
  Other when showing a subset.
- **`<Breakdown>`**, a part of an observed `total`. What the rows leave shows
  hatched, named by `remainderLabel`.
- **`<ScatterChart>`**, an observation with independent X and Y. `xFormat`
  and `yFormat` write each axis, and `group` colors points by category.
- **`<BeeswarmChart>`**, an observation with a `Date` or number for `x`.
  For delivery times, pass one row per order with `x="daysToDeliver"`,
  `xUnit="days"`, `unit="orders"`, and `group="carrier"`. Crowded dots can
  combine orders from the same carrier. Only single-row dots support
  `itemActions` and custom `menu` entries.
- **`<WorldMap>`**, a `country`, as its ISO 3166-1 alpha-2 code such as `FR`,
  and an amount that adds up across countries. Crowded countries share a bubble
  with their total until people zoom in, so rank averages and rates in a
  `<RankedList>` instead. `projection="globe"` wraps the map around a globe.
  `selected` marks the active filter, and `pulses` show what happens right now.
  Rows without a known country count toward the total as an unknown location.
  In static mode the map lists its largest countries itself, unless it has a
  `link`. To list countries beside an interactive map, pass both one
  `useChartLink()`, and use the country code as the list's `id`. To show one
  moment at a time, pass its instant as `daylightAt`, and the largest amount of
  all moments as `maxValue`.
  Without WebGL, the map draws as a `<RankedList>` of the same rows.
- **`<Heatmap>`**, a value at a pair of categories, such as weekday and hour.
  `xOrder` and `yOrder` order them, `xFormat` and `yFormat` write their keys,
  and `midpoint` colors either side of a value. A cell without a row is
  hatched, never zero. Set `cellLabels={false}` when cells are too small for
  their values, such as 7 × 24.
- **`<RankedList>`**, an item such as a page, source, or country. `previous`
  shows the change, `favorableDirection` colors it as good or bad news,
  `selected` marks the active filter, and `limit` shows more on request.
- **`<FunnelFlow>`**, a step toward one goal, the goal last. Use it for a
  single funnel. `exits` fills the
  space under each step, such as with a `<RankedList>` of where people went;
  `columns` lines up several funnels.
- **`<FunnelChart>`**, a step and a `group`, to compare funnels side by side.
  Counts in `value` never grow from step to step.
- **`<RetentionChart>`**, a cohort `group` at a numeric `offset`, with its
  `cohortSize`, its `rate` as a fraction (`0.25`, not `25`), and its
  `retained` count. Give each cohort a row per offset: leave `rate` and
  `retained` `null` for a period not yet observed, and set `partial` on the
  one still accumulating, usually each cohort's latest.
- **`<JourneyChart>`**, a path: its events in order as `path`, repeats kept,
  its `count`, and its `outcome`: `converted`, `dropped`, or `truncated` when
  the path is cut off. Shares are of all rows, so when the query keeps only the
  top paths, sum the rest into one row with the path `['Other paths']` and the
  outcome `truncated`.

- **`<Table>`**, a record whose exact values matter. A `type: 'number'`
  column takes `valueFormat` and `unit`, and can draw a `bar`, the change
  from `previous`, and a `total` row; `type: 'datetime'` formats instants and
  calendar days. A text column with `category` shows its value's chart color,
  `description` explains the header, `priority: 'low'` steps aside on narrow
  tables, and `cell(row, { text, mark })` renders custom content; `highlight`
  marks search terms. Placed directly in a `<DataWidget>`, its rows run to the
  card's edges; inside another element they keep a small margin. A dataset's
  `<TableWidget>` adds search and column filters.

FunnelChart and RetentionChart actions, menus, and tooltips receive the step
or the period. Search [REFERENCE.md](../REFERENCE.md) for each chart's props.

### Loading and empty states

Every chart takes `loading` and `empty`. Loading draws the chart's shape at its
final size, so nothing moves when data arrives. With no data, the shape
recedes behind `empty` ("No data" by default). Say why it is empty and what to
try; the first paragraph reads as the title:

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

A chart with several series has a legend that highlights a series on hover
and hides it on click. `<PieChart showLegend={false}>` hides its key from
sight but keeps it for keyboards and screen readers. To key another visual,
compose `<ChartLegend>` from `.Item`, `.Marker`, and `.Label` with the plot's
names and colors.

### Actions and menus

`itemActions` returns a row's `MenuAction`s, and `menu` returns more entries.
A press runs the sole action, or the one marked `primary`; otherwise it opens
the menu. Right-click, Shift+F10, or the Menu key always opens it, with copy
entries for the item, its reading, and the whole table. An entry runs
`onSelect`, follows `href`, or both, and may have an `icon` or `detail`;
`kind: 'submenu'` nests entries and `kind: 'checkboxes'` toggles them.

```tsx
<Chart
  // ... ariaLabel, rows, x, and series
  itemActions={row => [
    {
      id: 'open-report',
      label: 'Open channel report',
      href: `/channels/${row.channel}`,
    },
  ]}
/>
```

To draw menus yourself, wrap charts in
`<VisualizationProvider renderMenu={request => …}>` and call
`request.onClose()` when the menu closes.
Render `<ActionMenu {...request} sections={…} />` to extend the default.
`WorldMap` and `RankedList` also take `renderMenu={(row, request) => …}` for their
own rows.

### Slots

A slot takes typed state and returns content; the chart keeps placement,
hover, and accessibility. Wrap the exported default to extend it, or return
`null` to leave the slot empty.

| Slot      | On                       | Receives                      | Default                                                               |
| --------- | ------------------------ | ----------------------------- | --------------------------------------------------------------------- |
| `tooltip` | Chart, Funnel, Retention | the reading, values formatted | `ChartTooltipContent`                                                 |
| `tooltip` | Pie, Scatter, Heatmap    | the reading, values formatted | `PieTooltipContent`, `ScatterTooltipContent`, `HeatmapTooltipContent` |
| `tooltip` | Beeswarm                 | reading for one or more rows  | `BeeswarmTooltipContent`                                              |
| `tooltip` | WorldMap                 | one country, or a crowd       | `WorldMapTooltipContent`                                              |
| `tooltip` | ChartFrame               | the row                       | its label over its reading                                            |
| `center`  | Pie                      | `{ totalText, unit, active }` | `PieCenter`                                                           |
| `toolbar` | Chart                    | `{ zoom, resetZoom }`         | `ChartToolbarContent`                                                 |
| `card`    | Journey                  | the step, values formatted    | `JourneyCardContent`                                                  |
| `overlay` | WorldMap                 | nothing                       | `WorldMapZoomControls`, or your own with `useWorldMapZoom()`          |

A Journey `card` renders inside a button, so keep it text.

### Draw a chart no component covers

Use `<ChartFrame>`, not raw SVG: it gives the drawing every chart's loading
and empty states, tooltips, menus, keyboard navigation, hover, and focus
rings. Add no hover or focus styles of your own. Give it `rows`, one per mark,
with a `label` and a `reading` (a line per value): they make the tooltip and
accessible name. Its child draws inside an `<svg>` of the frame's size;
`height` is a number, or a function of the width.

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

- **Marks**: spread `mark(row)` on the shape, or `<g>`, that draws each row.
  A `<g>` answers the pointer only where it paints, so give a thin mark, such
  as a line or a short bar, a transparent `<rect>` over its whole band. When
  marks form a grid, pass `cell` as zero-based `{ row, column }`, so arrow
  keys follow it.
- **Scales**: `scaleLinear`, `scaleBand`, and `scaleTime` place marks. For a
  vertical value axis, reverse the range, as `range: [plotBottom, plotTop]`.
- **Paths**: `linePath(points)` and `areaPath(points, plotBottom)` draw as
  `<Chart>` does; `areaPath(high, low)` fills a range between two lines.
- **Axes**: `<ChartAxis>` labels a scale. `at` is the plot's edge on that
  `side`, `grid` the gridline length, and `format` gets a number, a band key,
  or a `Date`. A time axis picks round dates in the scale's `timeZone` and skips labels that
  would overlap. Leave room: the widest left label's `measure` plus 8, half
  the first and last bottom labels on each side, and about 28 pixels below.
- **Text**: write it with `<PlotLabel>`, which stays readable over marks and
  inside the plot; other `<text>` is reported. Pass a mark's fill as `inside`
  for text on it, a series' `color` for its name, and `variant="note"` for
  names of places.
- **Fitting labels**: `measure(text, variant)` gives a label's width as
  `<PlotLabel>` draws it. To place labels that may collide, such as values at
  line ends, use
  `spreadLabels(rows, row => y(row.value), { within: [plotTop, plotBottom] })`.
- **Reference lines**: draw a target or now with `<ChartReferenceLine>`
  (scale, `side`, `value`, `span`, `label`) after the marks.
- **Legend**: pass a `<ColorLegend>` or `<ChartLegend>` as `legend`. To let an
  entry pick out its marks, give the frame `group` and the entry
  `<ChartLegend.Item group={key}>`; focusing a mark picks out its group too.
  Spread `inGroup(key)` on a line that is no mark, so it recedes with its
  group. A `hollow` line marker is dashed, for a forecast.
- **Loading**: pass `loading` with the nearest `shape`: `columns` (default),
  `rows`, `lines`, or `cells`.
- **IDs**: `useSvgId()` gives stable IDs, such as for a gradient.
- **Evidence**: a drawing whose data is not a query result needs no
  `evidence` in its `<DataWidget>`.

Fill through `style`, so themes apply:

| For                                        | Use                                                                            |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| Open-ended series                          | `chartColor(id)`                                                               |
| A fixed set                                | `var(--atbl-chart-1)` to `var(--atbl-chart-10)`, or `chartPaletteColor(index)` |
| Intensity                                  | `colorScale({ domain })`; `midpoint` splits it in two                          |
| Ordered answers either side of neutral     | `divergingColors(count)`                                                       |
| Gains and losses                           | `var(--atbl-positive)`, `var(--atbl-negative, var(--atbl-danger))`             |
| What needs attention, without being a loss | `var(--atbl-warning)`                                                          |
| Text, ticks, and markers drawn on the plot | `var(--atbl-text)`, or `var(--atbl-muted)` for secondary marks                 |
| Backgrounds such as ranges or bands        | `var(--atbl-border)`, or a series color at `fillOpacity: 0.2`                  |
| No data                                    | `missingFill`, keyed by `<ColorLegend missing="No data">`                      |
| A mark still open, such as an incident     | `ongoingFill(color)`                                                           |
| Text on a fill                             | `<PlotLabel inside={fill}>`; in HTML, `color: textColorOn(fill)`               |

### Deprecated

| Instead of                                                    | Use                   |
| ------------------------------------------------------------- | --------------------- |
| `<LineChart>`, `<AreaChart>`, `<BarChart>`, `<ComposedChart>` | `<Chart>`             |
| `<Ranking>`                                                   | `<RankedList>`        |
| `steps` and `series` on `<FunnelChart>`                       | `rows`                |
| `series` on `<RetentionChart>`, and `incomplete`              | `rows`, and `partial` |
| `paths` on `<JourneyChart>`                                   | `rows`                |
| `ExplorationAction`                                           | `MenuAction`          |
| `useChartCursorGroup()`                                       | `useChartLink()`      |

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

A standalone `<Checkbox>` uses `checked` and `onChange`; group items use
`value`.

Use `<FilterBar>` to arrange predicates and `<ControlBar>` for a row of mixed
search, filter, and display controls. Use `<FilterActions>` for Clear or paired
Apply/Cancel actions on app-owned drafts; provide the handlers for your applied
state.

Use `<NumberFilterPicker>` for a numeric predicate popover or numeric fields
for inline forms.

Use `<Button variant="primary">` for the main committing action, such as Apply.
Use outline and ghost buttons for secondary actions, and
`<Button variant="inline">` for actions within text or table cells. Use buttons
for opening sheets and links for URL navigation.

## Datetime selection

Prefer a [datetime filter](filters.md#date-ranges) for generated controls and
URL state. For custom screens, `<DateTimeRangePicker>` accepts the same
`DateTimeRange` and preset sets, with calendar and natural-language entry. Pass
`policy={period.policy}` to apply a date filter's coverage and time zone. See
its props in [REFERENCE.md](../REFERENCE.md).
