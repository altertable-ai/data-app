# Accept Vega-Lite specs

Status: approved, 2026-12-22

Items marked **(call)** were settled while writing, not discussed. Check those first.

## Intent

Agents and users already write Vega-Lite. A host should be able to take such a spec, check it, and draw it with our charts, without rewriting it as a `VisualizationSpec` and without shipping Vega.

### Goals

- Draw common Vega-Lite specs with the SDK's own charts: same theme, readings, menus, accessibility, and static mode.
- Show the values Vega would show. A chart may look different; it may not say something different.
- Explain every rejection well enough for an agent to fix its spec.

### Non-goals

- Raw Vega specs, maps, selections, and animation.
- Matching Vega-Lite's appearance.
- Exporting a `VisualizationSpec` as Vega-Lite.
- Use inside hosted data apps. Like `/spec`, this entry is for hosts and backends, and is not added to `data-app-runtime`. **(call)**

### What would make this a failure

- A chart that draws but misreads the spec.
- Vega, or any Vega package, in a published dependency.
- A second set of rendering components.

## Constraints

- Translation needs rows. `color: plan` becomes one series per plan, and the plans are only known from the result. The saved artifact is therefore the Vega-Lite spec, translated again for each result.
- The entry stays React-free, as `/spec` is.
- Hosted apps run without `unsafe-eval` or network access. Translation needs neither.

## Approaches

| Approach                             | Trade-off                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| **Translate to `VisualizationSpec`** | One visual language, about 3 kB gzip beyond the spec parser. Covers a subset. **Chosen.** |
| Bundle the Vega runtime              | Draws everything. Adds 278 kB gzip and a second look, and needs the CSP-safe interpreter. |
| Translate, else fall back to Vega    | Same size cost, and similar specs can look different. Can be added later behind this API. |

A prototype compared the first two on 12 specs: 7 translated, and all 12 drew in Vega. Its sizes are the ones above. The prototype is throwaway and is not the starting code.

## API

A new entry, `@altertable/data-app-visualization/vega-lite`:

```ts
import {
  parseVegaLite,
  parseVegaLiteSpec,
} from '@altertable/data-app-visualization/vega-lite';

// Before running SQL. Throws when no result could make this drawable.
const { spec, ignored } = parseVegaLiteSpec(input);

// Once the query returns, and again after each refresh.
const visualization = parseVegaLite({ spec, rows });

<Visualization {...visualization} ariaLabel="Revenue by plan" />;
```

- `parseVegaLiteSpec(input: unknown)` returns `spec`, plain JSON that can be saved and parsed again, and `ignored`, the paths of the styling the SDK replaces, such as `mark.color`.
- `parseVegaLite(input: unknown)` takes `{ spec, rows }`, checks the spec again, and returns exactly what `parseVisualization` returns. The translated result passes through `parseVisualization`, so nothing reaches a chart unchecked.
- The proposal said ignored styling would go through `reportWarning`. That exists only inside React, so `ignored` is returned instead. **(call)**
- `VegaLiteSpec` is exported as the type of `spec`. It is our own type for the supported subset, not Vega-Lite's. **(call)**

### Empty results

`parseVegaLite` rejects an empty result, as `parseVisualization` does. The host shows its own empty state before calling it. The error says that the query returned no rows, so an agent does not try to fix a valid spec. **(call)**

### Errors

Both functions throw, as the current parsers do. The message holds the path, the reason, and the fix when there is one:

```text
data.url: data comes from the host. Remove it and pass rows.
encoding.x.scale.type: "log" scales are not supported.
encoding.y: several rows share a mark for "revenue". Add an aggregate, or group in SQL.
```

Rows can also break a chart's rules, such as a negative pie share. These are errors too, never dropped rows, and name the path in the author's spec (`encoding.theta`), not a generated column. **(call)**

Report every independent problem in one error, so an agent does not fix them one at a time. **(call)**

## Translation

### Marks

| Vega-Lite                                                | Drawn as                                  |
| -------------------------------------------------------- | ----------------------------------------- |
| `line`, `area`, `bar` with a quantitative `y`            | `chart`, one series per `color` value     |
| `bar` or `area` with `color`                             | Stacked, unless `stack` is `null`/`false` |
| `bar` with `xOffset` or `yOffset` on the `color` field   | Grouped bars                              |
| `bar` with a discrete `y` and quantitative `x`           | `chart` with horizontal bars              |
| `layer` of the above sharing one `x`                     | One `chart`; series in layer order        |
| `rule` with only a constant `y` in a `layer`             | A reference line                          |
| `arc` with `theta` and `color`                           | `pie`                                     |
| `rect` with discrete `x`, `y` and a quantitative `color` | `heatmap`                                 |
| `point`, `circle` with raw quantitative `x`, `y`         | `scatter`, with one group per `color`     |

- A rule that also has an `x`, its own or inherited from the parent, is declined: Vega draws one tick per row there, not a line across.
- `color: { datum: "Target" }` names a layer's series, as Vega-Lite authors do to get a legend entry. **(call)**
- `resolve.scale.y: "independent"` with two data layers draws the second on the end axis. **(call)**
- On horizontal bars, a `color` that repeats the `y` field only decorates, so it is ignored and listed. **(call)**
- `stack: "normalize"` and `"center"` are declined.
- Series IDs are the `color` values, or the measure's field when there is no `color`, so linked charts highlight together. Duplicate IDs across layers get the layer's index appended. **(call)**
- Stack order is ours: the first series sits at the bottom, where Vega puts it on top. **(call)**

### Axes and data types

- Temporal `x` draws a time axis. Accept ISO dates and datetimes, a space in place of `T`, and epoch milliseconds; normalize them to ISO. Everything is read and shown in UTC, where Vega uses the viewer's time zone. **(call)**
- Quantitative `x` on `line` and `area` draws the numeric axis `Chart` already has. On `bar` it needs `bin`. **(call)**
- Nominal and ordinal `x` draw categories. A null category is labeled "null", as in Vega.
- A missing `type` follows Vega-Lite's defaults: quantitative with `bin` or an aggregate, temporal with `timeUnit`, else nominal.

### Aggregates

`sum`, `mean`, `average`, `median`, `min`, `max`, and `count`. Nulls are skipped, a group with no values is null, and `count` counts rows, all as in Vega. Group rows in one pass; do not filter all rows for each mark.

Without an aggregate, two rows on one mark are an error. Vega overdraws or stacks them, which hides a mistake in the query. **(call)**

### Missing values

A series may have no row at some `x`. Vega connects a line across an absent row, breaks it at an explicit null, and fills an area with zero.

- **Lines:** both cases leave a gap, because our charts never draw a value the data lacks. If a series has several values but no two next to each other, it would vanish into dashes: decline it, with the advice to align the dates in SQL. **(call)**
- **Areas:** fill with zero, as Vega does.
- **Bars:** draw nothing.

### Time units

- `year`, `yearquarter`, `yearmonth`, `yearmonthdate`, `yearmonthdatehours`, and their `utc` forms truncate and keep a time axis.
- `quarter`, `month`, `day`, `date`, and `hours` become categories in calendar order, labeled as Vega labels them. **(call)**
- Others are declined, with the advice to truncate in SQL.

### Bins

`bin: true`, `maxbins`, and `step` on the `x` of a bar chart. Use Vega's bin boundaries. Bins become ordered categories such as "50–100", and empty bins between the first and last are kept, with a count of 0, so gaps in the data stay visible. Bins on other channels are declined. **(call)**

### Sorting

Unset or `ascending`, `descending`, `null` for row order, an array, and `x`, `y`, `-x`, `-y`. Vega-Lite sorts discrete values by default and our charts keep row order, so the translation always orders them itself. The palette follows that order. A `scale.domain` list on a discrete `color` sets its order too, since authors write one next to their colors. Other sorts are declined. **(call)**

### Formats and names

- Labels come from the channel `title`, else the axis or legend title, else Vega-Lite's own default, such as `revenue` or "Mean of revenue". **(call)**
- d3 formats map to `MetricFormat`: `%` to ratio and `$` to US dollars, with `s` making dollars compact. Any other format, such as `.2f` or `.2s`, falls back to the default number format and appears in `ignored`. Never map to `count`: it shows negative values as missing. **(call)**
- A `y` title names the axis, unless it names a layer that a legend already shows. Layers that share an axis join their titles. **(call)**
- An `x` title names the axis. When only one of two value axes has a title, the other takes Vega-Lite's default, because our charts name both or neither. **(call)**
- Bins and calendar units stay on `x` when their labels do not fit, because rows would hide their order. Other bars may become rows. **(call)**
- A reference line's label is its `title`, else its formatted value. **(call)**
- A scatter point's label is the first `tooltip` field, else "Row 12". A longer `tooltip` list draws a `plot`, whose readings follow the spec. **(call)**

### Ignored or declined

The test is whether removing the property changes what the chart says.

- **Ignored and listed:** `$schema` for Vega-Lite, sizes, `config`, `background`, `title`, `description`, mark styling, color schemes and ranges, axis and legend styling, `scale.zero`.
- **Declined:** `data` other than a `name`, `transform`, `params`, a `$schema` for raw Vega, `scale.type` other than the default, `scale.domain` on an axis, conditions, and any property not named in this document.

`$schema` itself is expected, so it is not listed in `ignored`.

## Changes to our charts

All are additive and need no migration.

- **Optional units.** `xUnit` and `yUnit` on `ScatterChart`, and `unit` on `PieChart`, become optional, in the components and in the spec. Vega-Lite has no units, and the prototype showed "spend (spend)". Without a unit, readings and headings show the label or value alone. The pie change was added after the proposal. **(call)**

Horizontal bars, grouped points, and axis titles came from [#251](https://github.com/altertable-ai/data-app/pull/251), so the translation uses them as they are.

## Verification

- **Values against Vega.** For each supported spec, compile it with Vega-Lite, run Vega headless, and compare its computed data with the translated rows: categories and their order, series, and values. `vega` and `vega-lite` are root dev dependencies only.
- **Drawing.** Matching values do not prove a matching picture. Check gaps, zero-filled areas, and bar lengths in the browser as well.
- **Rejections.** One case per declined group, checking the path and message, plus one with several problems at once.
- **Fixtures.** Specs written by real agents and users are the most useful set. None have been collected yet. Until then, use common examples from the Vega-Lite gallery and record how many translate.
- **Rendering.** Beyond the drawing checks, one interactive and one static browser check is enough, since the components already exist.
- **Packaging.** The entry imports no React and no Vega package.

## Left to the builder

- Internal structure, and whether to share helpers with `spec.ts`.
- The exact wording of messages.
- How the spec is typed, provided the emitted declarations stay independent of Valibot.

## Extension: the rest of the grammar

Added 2026-12-22, after a decision to draw everything Vega-Lite can describe with our own charts, without a Vega fallback. Where this section and the ones above disagree, this one holds.

- **Two steps.** A spec that fits one of our charts still becomes that chart, as above. Any other is read whole into a tree of views, its rows are transformed and stacked, and the result is a new `plot` visualization.
- **One reading of the data.** Both steps take their values, categories, and orders from the same code, so a spec means the same whichever step draws it.
- **Scales.** Views share a color, size, or shape scale only when they put the same kind of value on it: numbers, dates, or categories. A heatmap colored by amount beside bars colored by plan keeps its own colors and key.
- **`plot`.** One row is one drawn mark, with its place, color, size, and reading already worked out. The component only draws, so everything that decides a value is React-free and can be compared with Vega. It uses `ChartFrame`, so tooltips, keyboard, legend, and static mode are the ones other charts have.
- **Expressions.** Vega expressions are parsed and evaluated by our own small interpreter. It reads only the row and named `params`, calls only a fixed list of functions, and never builds code, so it works without `unsafe-eval`.
- **Safety.** Colors, links, and images can come from data. Colors are checked, links are limited to `http`, `https`, and relative ones, and images to `https` and inline images.
- **Limit.** A plot draws at most 20,000 marks, since each is an element with its own reading.
- **Still declined.** Maps, selections, animation, and data other than the host's rows. Maps need projections and geographic shapes, and selections need shared state between views, so each is a project of its own.

Differences from Vega that are deliberate: the stack order and UTC dates above, repeating time units as ordered categories, gaps where values are missing, evenly spaced samples for density curves, and the SDK's own mark styling.
