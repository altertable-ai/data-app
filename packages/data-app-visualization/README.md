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

## Static capture

Load the stylesheet, disable CSS transitions and animations in the capture
document, and mount the report with its data in a container with a positive
width. Use `still` on each `FunnelFlow`. A single provider covers the report,
including canvases below the viewport.

```tsx
import { VisualizationProvider } from '@altertable/data-app-visualization';
import type { ReactNode } from 'react';
import type { Root } from 'react-dom/client';

function renderForCapture(root: Root, report: ReactNode) {
  return new Promise<void>(resolve => {
    root.render(
      <VisualizationProvider onReady={resolve}>{report}</VisualizationProvider>
    );
  });
}
```

Await `renderForCapture(root, report)` before taking the screenshot. The
callback runs after document fonts settle, measured charts commit their
current layout and still canvases draw. It can run again after updates.
If the host widens the page to include scrollable content, call and await
the function again on the same root. The host owns data loading, external
assets, render errors and the timeout for a report that never becomes measurable.

## License

[MIT](LICENSE). Vendored code is covered by [third-party notices](THIRD_PARTY_NOTICES).
