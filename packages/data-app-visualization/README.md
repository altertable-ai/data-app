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

| Type          | Required spec fields                                          |
| ------------- | ------------------------------------------------------------- |
| `chart`       | `x`, `series` (lines, bars, areas or a combination)           |
| `ranked-list` | `id`, `label`, `value`                                        |
| `pie`         | `id`, `label`, `value`, `unit`                                |
| `beeswarm`    | `label`, `x`, `xLabel`, `unit`                                |
| `scatter`     | `id`, `label`, `x`, `y`, `xLabel`, `yLabel`, `xUnit`, `yUnit` |
| `breakdown`   | `id`, `label`, `value`, `total`                               |
| `heatmap`     | `x`, `y`, `value`, `valueLabel`                               |
| `funnel-flow` | `id`, `label`, `value`                                        |
| `funnel`      | `id`, `value`, `unit`                                         |
| `retention`   | `group`, `cohortSize`, `offset`, `rate`, `retained`, `unit`   |
| `journey`     | `path`, `count`, `unit`                                       |
| `table`       | `id`, `columns` (each with `id`, `label` and `value`)         |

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
midnight and timestamps require a time zone. JSON keeps dates as strings.
The React adapter converts them to `Date` values.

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
