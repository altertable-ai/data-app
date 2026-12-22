# @altertable/data-app-visualization

Linked, comparable charts for Altertable data apps and any React 19 host.

## Installation

```fish
bun add @altertable/data-app-visualization react react-dom
```

## Usage

Load the stylesheet once, then plot rows as series:

```tsx
import '@altertable/data-app-visualization/styles.css';
import { Chart } from '@altertable/data-app-visualization';

<Chart
  ariaLabel="Revenue"
  rows={rows}
  x="day"
  series={[{ id: 'revenue', label: 'Revenue', value: 'revenue' }]}
  valueFormat={{ kind: 'currency', currency: 'USD' }}
/>;
```

Every chart and data list lives here: `BeeswarmChart`, `Chart`, `PieChart`, `ScatterChart`,
`Breakdown`, `Heatmap`, `RankedList`, `Table`, `FunnelFlow`, `FunnelChart`,
`RetentionChart`, `JourneyChart`, and `ChartFrame` for drawings no component
covers. `@altertable/data-app-react` draws none of its own.

Data apps get these charts from `@altertable/data-app-react/ui`, with
warnings reported as app diagnostics. Other hosts can receive warnings with
`WarningReporterContext`.

## Render a JSON spec

Keep the description separate from query results. An agent can choose the
chart before running a query, and a host can reuse it when filters change.

```tsx
import { Visualization } from '@altertable/data-app-visualization';
import { type VisualizationSpec } from '@altertable/data-app-visualization/spec';

const rows = [
  { day: 'Mon', visits: 42, goal: 50 },
  { day: 'Tue', visits: 56, goal: 50 },
];

const spec = {
  type: 'chart',
  x: 'day',
  series: [
    { id: 'visits', label: 'Visits', value: 'visits', mark: 'bar' },
    { id: 'goal', label: 'Goal', value: 'goal', mark: 'line' },
  ],
} satisfies VisualizationSpec<(typeof rows)[number]>;

<Visualization spec={spec} rows={rows} ariaLabel="Daily visits against goal" />;
```

With a known row type, `VisualizationSpec<Row>` checks column names and
their types, including inside series. Use `VisualizationSpec` when column
names are dynamic. For decoded JSON, use the React-free `/spec` entry.

```tsx
import {
  parseVisualization,
  parseVisualizationSpec,
} from '@altertable/data-app-visualization/spec';

// Before running the query, check the shape, options and series constraints.
const savedSpec = parseVisualizationSpec(input);

// Validate against each new result, including after a refresh.
const visualization = parseVisualization({ spec: savedSpec, rows });
<Visualization {...visualization} ariaLabel="Daily visits against goal" />;
```

If both inputs are available, call `parseVisualization({ spec, rows })`
directly. It performs both checks and requires nonempty rows. Both parsers
throw a Valibot error on invalid input. Keep the title, query and data
outside the spec. The table lists required fields in addition to `type`.

| Type          | Required spec fields                                        |
| ------------- | ----------------------------------------------------------- |
| `chart`       | `x`, `series` (lines, bars, areas or a combination)         |
| `ranked-list` | `id`, `label`, `value`                                      |
| `pie`         | `id`, `label`, `value`                                      |
| `beeswarm`    | `label`, `x`, `xLabel`, `unit`                              |
| `scatter`     | `id`, `label`, `x`, `y`, `xLabel`, `yLabel`                 |
| `breakdown`   | `id`, `label`, `value`, `total`                             |
| `heatmap`     | `x`, `y`, `value`, `valueLabel`                             |
| `funnel-flow` | `id`, `label`, `value`                                      |
| `funnel`      | `id`, `value`, `unit`                                       |
| `retention`   | `group`, `cohortSize`, `offset`, `rate`, `retained`, `unit` |
| `journey`     | `path`, `count`, `unit`                                     |
| `table`       | `id`, `columns` (each with `id`, `label` and `value`)       |

For `chart`, give each series a unique ID. A series with `partOf` shares
the legend entry of another series, which must have no `partOf` of its own.
The order of the series does not affect these references.

When a query returns one row per x value and group, as
`GROUP BY day, plan` does, pass one measure instead of a list. Each group
becomes a series, so the rows need no pivot:

```ts
const revenueByPlan = {
  type: 'chart',
  x: 'day',
  series: { group: 'plan', value: 'revenue', mark: 'bar', stack: 'plans' },
} satisfies VisualizationSpec;
```

A group without a row at an x value has a gap there, not a zero. Pass
`groupOrder` to keep each group's color when a filter removes others. The
parser accepts at most 10 groups, one per palette color.

Set `orientation: 'horizontal'` to draw bars across, for long names or many
categories. A single series of bars turns on its own when its names do not
fit; set `vertical` to keep columns for ordered categories, such as hours.
`xLabel` and `yLabel` name the axes, and `xFormat` formats a numeric `x`.

For `beeswarm`, use one row per observation. The `x` column must contain
either finite numbers or ISO dates throughout. Calendar dates use UTC
midnight, and timestamps without a time zone are read as UTC. JSON keeps
dates as strings. The React adapter converts them to `Date` values.

For `table`, a column without a `type` is text. Set `type` to `number` for
`valueFormat`, `bar`, `previous` and `total`, or to `datetime` for ISO dates.
In static mode a table draws every row, without pages.

The parser rejects unknown props and checks referenced columns against
the rows. It also rejects rows that repeat a mark, such as two rows for one
day, because the chart could draw only one of them. Chart and heatmap
measures may have gaps but must occur in at least one row. Journey paths are
nonempty arrays of event names. Use null for both retention measurements in an unobserved period. The components
still report data warnings, such as counts increasing between funnel steps.
Deprecated React inputs such as `paths` are unavailable in JSON.

Parse once at the host boundary. The host supplies the accessible name,
title and resource limits. Use the components directly for callbacks,
computed fields, dates, React content or custom formatters. Importing the
components alone keeps Valibot out of the rendering bundle. The package
still declares React peers. Valibot validates the input at runtime. The
public types expose the checked values without importing Valibot.

To have an agent write the spec, give it the JSON files that the package ships,
which a backend in any language can serve:

1. `@altertable/data-app-visualization/visualizations/index.schema.json` says when
   to use each type and refers to its schema.
2. `@altertable/data-app-visualization/visualizations/<type>.schema.json`, such as
   `chart.schema.json`, says what each field means.

The refs are relative file names, so serve the files side by side under their own
names. A validator given all of them checks a spec of any type through the index.

The build derives them from the parser's definitions, so they cannot drift.
Still parse the answer: checks across fields, such as unique series IDs, and
against columns have no JSON Schema equivalent.

### Accept Vega-Lite

The React-free `/vega-lite` entry draws common Vega-Lite specs with these
charts. It does not load Vega. Save the Vega-Lite spec itself and parse it
again for each result, because its series and categories come from the rows.

```tsx
import {
  parseVegaLite,
  parseVegaLiteSpec,
} from '@altertable/data-app-visualization/vega-lite';

// Before running the query. `ignored` lists the styling the SDK replaces.
const { spec, ignored } = parseVegaLiteSpec(input);

// Once the query returns rows. Show an empty state when it returns none.
const visualization = parseVegaLite({ spec, rows });
<Visualization {...visualization} ariaLabel="Revenue by plan" />;
```

This is a subset of Vega-Lite, not its whole grammar:

| Part         | Drawn                                                                                                                 | Declined                                                                                                    |
| ------------ | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Marks        | `line`, `area`, `bar`, `arc`, `rect`, `point`, `circle`, and `rule` at a constant `y`                                 | `text`, `tick`, `trail`, `square`, `image`, `geoshape`, `boxplot`, `errorbar`, `errorband`, and other rules |
| Channels     | `x`, `y`, `color`, `xOffset`, `yOffset`, `theta`, and `tooltip` to name a point                                       | `size`, `shape`, `opacity` and `detail` by a field, `x2`, `y2`, `text`, `order`, `href`, and maps           |
| Composition  | One view, or `layer`, with up to two `y` scales                                                                       | `facet`, `row`, `column`, `repeat`, `concat`, `hconcat`, `vconcat`, and nested layers                       |
| Aggregates   | `count`, `sum`, `mean`, `average`, `median`, `min`, `max`                                                             | The rest, such as `distinct`, `stdev` and `q1`                                                              |
| Time units   | `year`, `yearquarter`, `yearmonth`, `yearmonthdate`, `yearmonthdatehours`, `quarter`, `month`, `day`, `date`, `hours` | The rest, such as `week` and `minutes`                                                                      |
| Bins         | `x` of vertical bars, with `maxbins` or `step`                                                                        | Other channels and options                                                                                  |
| Scales       | Linear, time, and category                                                                                            | `log`, `pow`, `sqrt`, `symlog`, color thresholds, and an axis `domain`                                      |
| Stacking     | Stacked, layered, or side by side                                                                                     | `normalize` and `center`                                                                                    |
| Data         | The rows the host passes, with dates read as UTC                                                                      | `data.url`, `data.values`, and every `transform`: compute them in SQL                                       |
| Interactions | The SDK's own tooltips, zoom and legend                                                                               | `params`, selections and conditions                                                                         |

Titles of the `x` and `y` axes are drawn. Colors, fonts, sizes, and other styling
come from the SDK: `ignored` lists each one the spec sets. Nothing is dropped
without being listed.

Some valid combinations have no matching chart either, such as points placed over
time.

Both parsers throw an error for anything declined. Its message has one line per
problem, with the path in the spec and usually a fix, so an agent can correct its
own output.

### Add a visualization

1. Add one entry to `visualizations` in `src/spec.ts`. For example,
   `visualization('example', null, field => combine(base, { value: prop(field('number')) }))`
   requires a numeric column. Use `optional` for optional props. The parser
   calls only the selected entry's factory with the current rows. Each
   referenced column takes a pass over those rows. The argument before the
   factory checks what one field alone cannot show, such as `oneRowPer('id')`
   for rows that must be unique; pass `null` when nothing does.
2. Start the component props with `SharedProps<Row, SpecProps<'your-type'>>`
   and add the React-only props. Column kinds determine which keys and
   accessors React accepts. Keep component-specific overrides local, as
   `Chart` does for its series tuple.
3. Add a case to `Visualization` and cover parsing, type inference and
   rendering through the public entries. Check the generated reference.

## Render a page for a screenshot

Turn a lakehouse result and a spec into one HTML page on a server, for a
browser to screenshot into a message, an email or a report. The page carries
the charts, their styles and the data, and loads nothing else.

```ts
import { renderVisualizationHtml } from '@altertable/data-app-visualization/html';
import { AltertableLakehouseClient } from '@altertable/lakehouse';

const lakehouse = new AltertableLakehouseClient({ username, password });
const result = await lakehouse.queryAll({ statement });
const html = renderVisualizationHtml(result, spec, {
  title: 'Daily revenue',
  width: 640,
  theme: 'dark',
});
```

The spec can be unchecked JSON: it is parsed against the result, and an invalid
spec or an empty result throws.

The page holds and draws every row, including all rows of a table, so limit the
query to what fits in an image.

The page contains only the visualization. Wait until
`window.__altertableScreenshotReady` is true, then capture the full page from a
viewport no larger than the visualization, because a larger one adds blank
space around it. With [Gotenberg](https://gotenberg.dev), send the page to
`/forms/chromium/screenshot/html` with:

| Field                     | Value                                         |
| ------------------------- | --------------------------------------------- |
| `width`, `height`         | `1`                                           |
| `clip`                    | `false`                                       |
| `deviceScaleFactor`       | `2`                                           |
| `waitForExpression`       | `window.__altertableScreenshotReady === true` |
| `failOnConsoleExceptions` | `true`                                        |

If the page crashes, it becomes ready too and leaves the error uncaught.
`failOnConsoleExceptions` then fails the capture at once with that error. In
another browser, check for page errors before you use the image.

Text uses the fonts installed where the browser runs.

To capture your own React content instead, use static capture.

## Static capture

Load the stylesheet and render the visualizations with their final data in a
container with a positive width. The default mode is `interactive`.

Set `mode="static"` to expand journeys, legends and ranked lists, remove
internal scrolling and edge fades, and disable motion. This also draws
still funnel canvases below the viewport. The mode works independently
of `onReady`.

```tsx
import { VisualizationProvider } from '@altertable/data-app-visualization';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';

function renderForCapture(root: Root, children: ReactNode) {
  return new Promise<void>(resolve => {
    root.render(
      <VisualizationProvider mode="static" onReady={resolve}>
        {children}
      </VisualizationProvider>
    );
  });
}
```

Await `renderForCapture(root, children)` before taking the screenshot. The
callback runs after document fonts settle, measured charts commit their
current layout and still canvases draw. It runs again when the rendered
content or measurements change. Replacing the callback alone leaves the
current capture unchanged. Keep capture status outside the provider so
updating it does not change the content being captured.
If the content overflows the root container, widen the page by
`container.scrollWidth - container.clientWidth` and await the function again
on the same root. The host handles data loading, external assets, render
errors and timeouts for containers that never become measurable.

## License

[MIT](LICENSE). Vendored code is covered by [third-party notices](THIRD_PARTY_NOTICES).
