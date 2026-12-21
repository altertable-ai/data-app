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

Every chart and data list lives here: `Chart`, `PieChart`, `ScatterChart`,
`Breakdown`, `Heatmap`, `RankedList`, `FunnelFlow`, `FunnelChart`,
`RetentionChart`, `JourneyChart`, and `ChartFrame` for drawings no component
covers. `@altertable/data-app-react` draws none of its own.

Data apps get these charts from `@altertable/data-app-react/ui`, with
warnings reported as app diagnostics. Other hosts can receive warnings with
`WarningReporterContext`.

## Render a JSON spec

Hosts can parse decoded JSON with the React-free `/spec` entry. The parser
returns a `VisualizationSpec` or throws a Valibot error. Pass the result to
`Visualization` inside the same providers as a hand-written chart.

```tsx
import { Visualization } from '@altertable/data-app-visualization';
import { parseVisualization } from '@altertable/data-app-visualization/spec';

const spec = parseVisualization({
  type: 'chart',
  props: {
    rows: [
      { day: 'Mon', visits: 42, goal: 50 },
      { day: 'Tue', visits: 56, goal: 50 },
    ],
    x: 'day',
    series: [
      { id: 'visits', label: 'Visits', value: 'visits', mark: 'bar' },
      { id: 'goal', label: 'Goal', value: 'goal', mark: 'line' },
    ],
  },
});

<Visualization spec={spec} ariaLabel="Daily visits against goal" />;
```

The two supported types are `chart` and `ranked-list`. A ranked list takes
`props` such as `{ rows, id: 'day', label: 'day', value: 'visits' }`.
Use column names and metric format descriptors in JSON. The parser checks
each referenced column against the nonempty rows. A measure may have gaps
but must occur in at least one row. Unknown props fail validation.

Parse once at the host boundary. The host supplies the accessible name,
title and resource limits. Use the components directly for callbacks,
computed fields, dates, React content or custom formatters. Importing the
components alone keeps Valibot out of the rendering bundle. The package
still declares React peers. Valibot validates the input at runtime. The
public types expose the checked values without importing Valibot.

### Add a visualization

1. Declare the props once in `fields` in `src/spec.ts` with `prop` and
   `optional`. Register the variant in `parseVisualization`. Use `field`
   for column names.
   Its brand connects the checked name to the cell type without changing
   the JSON. Each referenced column takes a pass over the rows.
2. Start the component props with `SharedProps<Row, SpecProps<'your-type'>>`
   and add the React-only props. Extend `Cell` only when React accepts richer
   values than JSON, as it does for labels and dates.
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
