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
  data={rows}
  x={row => row.day}
  series={[{ id: 'revenue', label: 'Revenue', value: row => row.revenue }]}
  valueFormat={{ kind: 'currency', currency: 'USD' }}
/>;
```

Every chart and data list lives here: `Chart`, its `LineChart`, `AreaChart`
and `BarChart` shorthands, `PieChart`, `ScatterChart`, `Breakdown`,
`RankedList`, `FunnelFlow`, `FunnelChart`, `RetentionChart` and
`JourneyChart`. `@altertable/data-app-react` draws none of its own; its
deprecated `Ranking` and `ComposedChart` only adapt earlier props to these.

Data apps get these charts from `@altertable/data-app-react/ui`, with
warnings reported as app diagnostics. Other hosts can receive warnings with
`WarningReporterContext`.

## License

[MIT](LICENSE). Vendored code is covered by [third-party notices](THIRD_PARTY_NOTICES).
