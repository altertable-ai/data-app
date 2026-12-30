# Data app API reference

Search an export or method to find its import paths, signature, and props:

```sh
rg '(^|\.)LineChart\b' REFERENCE.md
rg '(^|\.)defineView\b' REFERENCE.md
```

Each export and field has its own line. `?` marks optional fields;
`[variant 2 of 3]` identifies union-specific fields.
`= props listed as Name.*` points to a component's prop definitions.
A field typed with an exported name, such as `AppIconName`, has its
values on that name's line.
Methods are listed under the function that returns them, such as
`createDataHooks().defineView().dataset`.

```text
AboutData (component, @altertable/data-app-react/ui): (props: AboutDataProps)
AboutData.empty?: AboutEmpty
AboutData.id?: string
AboutData.title?: ReactNode [variant 1 of 4]
AboutData.description?: ReactNode
AboutData.visual?: ReactNode
AboutData.visualKind?: 'chart' | 'metric' | 'widget'
AboutData.dataContext?: DataContext
AboutData.references?: { kind: 'ids'; glossaryIds?: readonly string[] | undefined; queryNames?: readonly string[] | undefined; } | { kind: 'entries'; entries: readonly GlossaryEntry[]; }
AboutData.queries?: DisclosedQuery[]
AboutData.records?: InspectionRecords
AboutData.variant?: 'elevated' | 'ghost' | 'inline' | 'outline' | 'primary'
AboutData.shortcut?: boolean — Register the global inspect shortcut. Defaults on for existing toolbar triggers; local triggers set false.
AboutData.tooltip?: ReactNode
AboutData.children?: ReactNode
AboutData.footer?: ReactNode
AboutData.portalRoot?: RefObject<HTMLElement | null>
AboutData.sheetProps?: SheetDialogProps
AboutData.headerActions?: ReactNode
AboutData.open?: boolean
AboutData.onOpenChange?: ((open: boolean) => void)
AboutData.tab?: AboutTab — Initial inspect tab. While open, the URL's `tab` parameter tracks selection.
AboutData.trigger?: boolean
AboutData.iconOnly?: false [variant 1 of 4]
AboutData.title?: string | (Iterable<ReactNode> & string) | (Promise<AwaitedReactNode> & string) | (ReactElement<unknown, string | JSXElementConstructor<any>> & string) | (ReactPortal & string) [variant 2 of 4]
AboutData.iconOnly: true [variants 2, 3, 4 of 4]
AboutData.title: ((string | number | bigint | boolean | Iterable<ReactNode> | Promise<AwaitedReactNode> | ReactElement<unknown, string | JSXElementConstructor<any>> | ReactPortal) & (number | ... 5 more ... | ReactPortal)) | null | undefined [variants 3, 4 of 4]
AboutData.aria-label: string [variant 3 of 4] — Defines a string value that labels the current element.
AboutData.…: plus props inherited from React
AboutDataProps (type, @altertable/data-app-react/ui): = props listed as AboutData.*
AboutEmpty (type, @altertable/data-app-react/ui)
AboutEmpty.glossary: { title: string; description?: string | undefined; }
AboutEmpty.queries: { title: string; description?: string | undefined; }
AboutSubject (type, @altertable/data-app-react/ui)
AboutSubject.empty?: AboutEmpty
AboutSubject.id?: string
AboutSubject.title?: ReactNode
AboutSubject.description?: ReactNode
AboutSubject.visual?: ReactNode
AboutSubject.visualKind?: 'chart' | 'metric' | 'widget'
AboutSubject.dataContext?: DataContext
AboutSubject.references?: { kind: 'ids'; glossaryIds?: readonly string[] | undefined; queryNames?: readonly string[] | undefined; } | { kind: 'entries'; entries: readonly GlossaryEntry[]; }
AboutSubject.queries?: DisclosedQuery[]
AboutSubject.records?: InspectionRecords
AboutTab (type, @altertable/data-app-react/ui): = 'glossary' | 'queries' | 'records'
AbsoluteOrRelativeDateTime (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract, @altertable/data-app/format): Frontend-compatible range values. Absolute dates encode wall-clock fields as UTC, not instants converted from a reporting timezone. The backend interprets that zone.
AbsoluteOrRelativeDateTime.anchor: RelativeAnchor [variant 2 of 2]
AbsoluteOrRelativeDateTime.offset: RelativeOffset[] [variant 2 of 2]
AbsoluteOrRelativeDateTime.…: plus props inherited from built-in
ActionBuilder (class, @altertable/data-app-react): <Row, Input>
ActionBuilder.detail: <DestinationInput, Own>(config: DetailAction<Row, Input, DestinationInput, Own>) => ActionDeclaration<Row, Input>
ActionBuilder.filter: <Patch extends object, const Values extends NoInfer<Patch>, Value extends string = never>(config: ActionCondition<Row> & { label: string; target: FilterTarget<Patch>; values: (row: Row) => Values & NoInfer<Patch>; breakdown?: { ...; } | undefined; }) => ActionDeclaration<...>
ActionMenu (component, @altertable/data-app-react/ui): (request: MenuRequest) — The package's menu, for hosts that wrap or extend it. It loads when first needed, so a host that draws its own menus never downloads it.
ActionMenu.label: string — Names what the menu is for, such as the inspected sample.
ActionMenu.description?: ReactNode — Text to show above the entries, such as what a widget measures.
ActionMenu.sections: MenuSections
ActionMenu.anchor: MenuAnchor
ActionMenu.onClose: () => void
AnnotationTarget (component, @altertable/data-app-react): (props: AnnotationTargetProps) — A stable feedback target for app-owned content outside the built-in widgets.
AnnotationTarget.annotationId: string
AnnotationTarget.label: string
AnnotationTarget.evidence?: WidgetEvidence
AnnotationTarget.…: plus props inherited from React
AnnotationTargetProps (type, @altertable/data-app-react): = props listed as AnnotationTarget.*
AppearanceOptions (type, @altertable/data-app/appearance): App-authored overrides; omitted fields use the package defaults.
AppearanceOptions.theme?: ThemePreference
AppearanceOptions.baseColor?: 'neutral' | 'slate' | 'warm' — Palette for surfaces, text, and borders; independent of the accent.
AppearanceOptions.accentColor?: string — Emphasis color for checked controls and selected dates; options use the base palette.
AppearanceOptions.darkAccentColor?: string
AppearanceOptions.chartColors?: string[]
AppearanceOptions.density?: 'comfortable' | 'compact' | 'spacious'
AppearanceOptions.cornerRadius?: 'large' | 'medium' | 'none' | 'small'
AppearanceOptions.elevation?: 'flat' | 'raised' | 'subtle' — Shadows of controls, menus, and overlays; widgets stay flat.
AppearanceOptions.typography?: Partial<{ body: string; heading: string; }>
AppearanceSettings (type, @altertable/data-app/appearance)
AppearanceSettings.theme: ThemePreference
AppearanceSettings.baseColor: 'neutral' | 'slate' | 'warm' — Palette for surfaces, text, and borders; independent of the accent.
AppearanceSettings.accentColor: string — Emphasis color for checked controls and selected dates; options use the base palette.
AppearanceSettings.darkAccentColor?: string
AppearanceSettings.chartColors: string[]
AppearanceSettings.density: 'comfortable' | 'compact' | 'spacious'
AppearanceSettings.cornerRadius: 'large' | 'medium' | 'none' | 'small'
AppearanceSettings.elevation: 'flat' | 'raised' | 'subtle' — Shadows of controls, menus, and overlays; widgets stay flat.
AppearanceSettings.typography: { body: string; heading: string; }
AppFilter (type, @altertable/data-app/contract): <Value, Kind> — An app-owned value with one URL representation. Controls never parse or write routes.
AppFilter.kind: Kind
AppFilter.label?: string
AppFilter.presentation?: (FilterPresentation & { group?: 'display' | 'scope' | undefined; }) — Display options (`displayChoice()`) change how results are shown, not which data is included.
AppFilter.urlKeys: readonly string[]
AppFilter.defaultValue: Value
AppFilter.clearValue?: Value — Unrestricted value, when this filter can be cleared.
AppFilter.describe?: ((value: Value) => string)
AppFilter.history: HistoryMode
AppFilter.read: (params: URLSearchParams) => Value
AppFilter.write: (value: Value) => Record<string, string | null>
AppFilter.valid: (value: unknown) => value is Value — Narrow an untrusted value, such as a URL, host, or request field, to this filter's value.
AppFilter.same: (left: Value, right: Value) => boolean
AppIcon (function, @altertable/data-app-react/ui): (options: AppIconProps): FunctionComponentElement<ControlIconProps> — Defaults to the shared control icon size so icons follow density tokens.
AppIcon.options.name: AppIconName
AppIcon.options.size?: string | number
AppIcon.options.…: plus props inherited from lucide-react, React
AppIconName (type, @altertable/data-app-react/ui): = 'annotate' | 'breakdown' | 'calendar' | 'cancel' | 'check' | 'clearFilters' | 'clock' | 'close' | 'columns' | 'copy' | 'darkTheme' | 'disclosure' | 'displayOptions' | 'error' | 'explore' | 'export' | 'filters' | 'goal' | 'hiddenColumns' | 'hide' | 'info' | 'inspect' | 'lightTheme' | 'live' | 'loading' | 'moreActions' | 'next' | 'nextMonth' | 'openDetails' | 'previous' | 'previousMonth' | 'refresh' | 'reset' | 'search' | 'show' | 'sortAscending' | 'sortDescending' | 'sql' | 'stop' | 'table' | 'trendDown' | 'trendFlat' | 'trendUp' | 'wrap' | 'zoomIn' | 'zoomOut' | 'zoomToFit'
AppIconProps (type, @altertable/data-app-react/ui): = props listed as AppIcon.options.*
AreaChart (component, @altertable/data-app-react/ui): <Row extends AreaChartItem>(props: AreaChartProps<Row>) — Deprecated: Use `<Chart>` with `mark: 'area'`, which reads rows directly and draws several series, comparisons, and callouts. One measure filled to zero over items with times, or over item labels.
AreaChart.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
AreaChart.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
AreaChart.items: readonly Row[] — Ordered samples. Items with blank or repeated IDs or values the chart cannot draw are skipped and reported as diagnostic warnings.
AreaChart.itemActions?: ItemActions<Row> — Actions available for each displayed item. Domain fields remain available to this callback.
AreaChart.unit: string
AreaChart.ariaLabel: string
AreaChart.formatValue?: ((value: number) => string)
AreaChart.horizontalGrid?: boolean — Draw horizontal grid lines behind the plotted values.
AreaChart.cursorGroup?: ChartCursorGroup — Share mouse-hover timestamps with charts receiving the same handle. Matches each item's time exactly.
AreaChartItem (type, @altertable/data-app-react/ui)
AreaChartItem.id: string
AreaChartItem.label: string
AreaChartItem.value: number
AreaChartItem.time?: number — Optional timestamp in epoch milliseconds for cursor linking; whole days also label the axis, naming the month at both ends and where it changes. Omit for category samples.
AreaChartProps (type, @altertable/data-app-react/ui): <Row> = props listed as AreaChart.*
areaPath (function, @altertable/data-app-react/ui): (points: readonly PathPoint[], baseline: number | readonly PathPoint[]): string — An SVG path filling down from a `linePath` to `baseline`: a y, such as the plot's bottom, or a second line's points, such as a range's low end, paired with `points` by index.
BandScale (type, @altertable/data-app-react/ui): <Key> = ((key: Key) => number) & { readonly keys: readonly Key[]; readonly range: readonly [number, number]; readonly bandwidth: number; readonly step: number; } — Maps each key to the start of its band, in the keys' order.
BandScaleOptions (type, @altertable/data-app-react/ui): <Key> = props listed as scaleBand.options.*
BarChart (component, @altertable/data-app-react/ui): <Row extends BarChartItem>(props: BarChartProps<Row>) — Deprecated: Use `<Chart>` with `mark: 'bar'`, which reads rows directly and draws grouped or stacked series. Nonnegative values as bars over items with times, or over item labels.
BarChart.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
BarChart.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
BarChart.items: readonly Row[] — Ordered samples. Items with blank or repeated IDs or values the chart cannot draw are skipped and reported as diagnostic warnings.
BarChart.itemActions?: ItemActions<Row> — Actions available for each displayed item. Domain fields remain available to this callback.
BarChart.unit: string
BarChart.ariaLabel: string
BarChart.formatValue?: ((value: number) => string)
BarChart.horizontalGrid?: boolean — Draw horizontal grid lines behind the plotted values.
BarChart.cursorGroup?: ChartCursorGroup — Share mouse-hover timestamps with charts receiving the same handle. Matches each item's time exactly.
BarChart.showYAxis?: boolean — Deprecated: Bar charts always show their value axis.
BarChart.scrollToEnd?: boolean — Deprecated: Bar charts fit every item without scrolling.
BarChart.valueFormat?: MetricFormat — Formats the vertical axis and, unless overridden, inspected values.
BarChartItem (type, @altertable/data-app-react/ui)
BarChartItem.id: string
BarChartItem.label: string
BarChartItem.value: number
BarChartItem.time?: number — Optional timestamp in epoch milliseconds for cursor linking; whole days also label the axis, naming the month at both ends and where it changes. Omit for category samples.
BarChartProps (type, @altertable/data-app-react/ui): <Row> = props listed as BarChart.*
BeeswarmChart (component, @altertable/data-app-react/ui): <Row>(props: BeeswarmChartProps<Row>) — Shows the distribution of individual observations on a date or numeric axis, combining nearby rows within each group when dots cannot fit.
BeeswarmChart.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
BeeswarmChart.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
BeeswarmChart.className?: string — A CSS class, for a page with its own styles.
BeeswarmChart.label: RowField<Row, string> — The item's name, as shown in its tooltip.
BeeswarmChart.x: RowField<Row, number | Date> — The item's position on the axis. The whole column holds either numbers or dates, never both.
BeeswarmChart.xLabel: string — Names what `x` measures, such as "Duration" or "Joined".
BeeswarmChart.timeZone?: string — The IANA time zone whose hours and days a time axis follows, such as "Europe/Paris". Defaults to UTC.
BeeswarmChart.xUnit?: ChartUnit — The unit of a numeric `x`, such as "ms". Leave it out for dates.
BeeswarmChart.xFormat?: ChartValueFormat — How to write a numeric `x`, without its unit.
BeeswarmChart.unit: ChartUnit — What one row is, such as `{ one: 'person', other: 'people' }`.
BeeswarmChart.group?: RowField<Row, string> — The item's category, which sets its color.
BeeswarmChart.rows: readonly Row[] — Rows to draw, in display order except on time axes.
BeeswarmChart.ariaLabel: string
BeeswarmChart.height?: number | ((width: number) => number) — The drawing's height in pixels, or a function of its width. Dots shrink to fit, then combine rows within each group. The plot grows if even one dot per group cannot fit.
BeeswarmChart.itemActions?: ItemActions<Row> — Actions for a dot of one row. A sole action, or the one marked `primary`, runs on press; every dot has a menu that copies it.
BeeswarmChart.menu?: ((row: Row) => MenuSections) — More entries for the menu of a dot of one row.
BeeswarmChart.tooltip?: ((reading: BeeswarmReading<Row>) => ReactNode) — Draws the tooltip for a dot; the chart places it. Render `<BeeswarmTooltipContent reading={reading} />` inside to extend it.
BeeswarmChartProps (type, @altertable/data-app-react/ui): <Row> = props listed as BeeswarmChart.*
BeeswarmReading (type, @altertable/data-app-react/ui): <Row> — A dot as its tooltip reads it: one row, or several when the chart groups rows to fit its height.
BeeswarmReading.label: string — The row's label or the number of records in the dot, such as "4 people".
BeeswarmReading.xLabel: string
BeeswarmReading.xText: string — The formatted value or range of values, such as "180 ms – 196 ms".
BeeswarmReading.group: string | undefined
BeeswarmReading.kind: 'row' [variant 1 of 2]
BeeswarmReading.row: Row [variant 1 of 2]
BeeswarmReading.kind: 'rows' [variant 2 of 2]
BeeswarmReading.rows: readonly Row[] [variant 2 of 2]
BeeswarmReading.names: string [variant 2 of 2] — The first rows' labels, then how many more, such as "Ada, Ben, Chloé and 1 more".
BeeswarmTooltipContent (component, @altertable/data-app-react/ui): (props: BeeswarmTooltipContentProps) — The beeswarm's own tooltip content, for custom tooltips that add to it.
BeeswarmTooltipContent.reading: BeeswarmReading<unknown>
BeeswarmTooltipContentProps (type, @altertable/data-app-react/ui): = props listed as BeeswarmTooltipContent.*
booleanFilter (function, @altertable/data-app/contract): (options: FilterOptions<BooleanSelection>): BooleanFilter — Boolean predicate with a distinct unrestricted state.
booleanFilter.options.key: string
booleanFilter.options.label: string
booleanFilter.options.defaultValue?: BooleanSelection
booleanFilter.options.history?: HistoryMode
booleanFilter.options.presentation?: FilterPresentation
BooleanFilter (type, @altertable/data-app/contract): = props listed as parseBooleanSelection.filter.*
BooleanSelection (type, @altertable/data-app/contract)
BooleanSelection.kind: 'all' [variant 1 of 2]
BooleanSelection.kind: 'is' [variant 2 of 2]
BooleanSelection.value: boolean [variant 2 of 2]
Breakdown (component, @altertable/data-app-react/ui): <Row>(props: BreakdownProps<Row>) — Mutually exclusive parts of one observed whole. Every share uses the supplied total, and whatever the parts leave of it shows as the rest.
Breakdown.className?: string — A CSS class, for a page with its own styles.
Breakdown.valueFormat?: ChartValueFormat — How to write the values. Defaults to plain numbers.
Breakdown.total: number — The whole, as a number rather than a column. The parts may add up to less, and the rest is drawn hatched.
Breakdown.id: RowField<Row, string> — Identifies the part. Unique per row.
Breakdown.label: RowField<Row, ReactNode> — The part's name.
Breakdown.value: RowField<Row, number> — The part's amount, in the same unit as `total`.
Breakdown.unit?: ChartUnit — What the values count, such as "visitors" or `{ one: 'page', other: 'pages' }`.
Breakdown.remainderLabel?: string — Names what the parts leave of `total`. Defaults to "Rest".
Breakdown.rows: readonly Row[] — Rows to draw, in display order except on time axes.
Breakdown.ariaLabel: string
Breakdown.itemActions?: ItemActions<Row> — Actions for an item. A sole action, or the one marked `primary`, runs when its row is pressed.
Breakdown.menu?: ((row: Row) => MenuSections) — More entries for an item's menu, after its actions and before copying.
Breakdown.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
Breakdown.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
BreakdownProps (type, @altertable/data-app-react/ui): <Row> = props listed as Breakdown.*
Button (component, @altertable/data-app-react): (props: ButtonProps)
Button.variant?: 'elevated' | 'ghost' | 'inline' | 'outline' | 'primary' — Inline actions retain button semantics without a padded control surface.
Button.size?: 'compact' | 'default' [variant 1 of 4]
Button.aria-label?: string [variants 2, 3 of 4] — Defines a string value that labels the current element.
Button.aria-labelledby?: string [variants 2, 3 of 4] — Identifies the element (or elements) that labels the current element.
Button.size: 'icon' | 'icon-compact' [variants 2, 3, 4 of 4]
Button.…: plus props inherited from React
ButtonProps (type, @altertable/data-app-react): = props listed as Button.*
Chart (component, @altertable/data-app-react/ui): <Row>(props: ChartProps<Row>) — Lines, areas, and bars over time or categories, computed in one pass from rows.
Chart.className?: string — A CSS class, for a page with its own styles.
Chart.valueFormat?: ChartValueFormat — How to write the values. Defaults to plain numbers.
Chart.horizontalGrid?: boolean — Draws horizontal grid lines behind the values.
Chart.x: RowField<Row, ChartXValue> — Where each row sits on the horizontal axis. All dates make a time axis, all numbers a numeric axis, and text one category per row, in row order.
Chart.xLabel?: string — Names what `x` holds, such as "Response time (ms)", beside its axis.
Chart.xFormat?: ChartXFormat — How to write a numeric `x`. Dates and categories label themselves.
Chart.yLabel?: string | { start: string; end: string; } — Names what the values measure, beside their axis: one name, or one per axis when some series use `axis: 'end'`.
Chart.orientation?: 'horizontal' | 'vertical' — `horizontal` draws bars across, a row per x value, for long names, and draws only bars. `vertical` keeps columns, for ordered categories such as hours.
Chart.categorical?: boolean — Treats dates and numbers as categories: evenly spaced, in row order.
Chart.timeZone?: string — The IANA time zone whose hours and days a time axis follows, such as "Europe/Paris". Defaults to UTC.
Chart.series: readonly [ChartSeries<Row>, ...ChartSeries<Row>[]] | ChartGroupedSeries<Row> — The measures to draw, in legend order. When each row holds one group, as `GROUP BY day, plan` returns, pass one measure with its `group` column instead of a list: each group becomes a series.
Chart.comparisonLabel?: string — Names what the series' `previous` values are, such as "Previous month", "Plan" or "Control group".
Chart.references?: readonly { value: number; label: string; axis?: 'end' | 'start' | undefined; }[] — Horizontal lines at meaningful values, such as a target or a limit.
Chart.hiddenSeries?: readonly string[] — IDs of series to hide. They stay in the legend. If every series is listed, all of them show.
Chart.height?: number — Plot height in pixels, without the legend. By default it follows the width, from 220px to 420px, and horizontal bars grow with their rows.
Chart.rows: readonly Row[] — Rows to draw, in display order except on time axes.
Chart.ariaLabel: string — Names the measures and scope for assistive technology.
Chart.link?: ChartLink — Moves with other charts given the same link: hover, highlight, and zoom. Read where it points with `useChartLinkPosition`.
Chart.itemActions?: ((row: Row, rows: readonly Row[]) => readonly (ExplorationAction | MenuAction)[]) — Actions for the row under the reader's pointer or keyboard focus. A sole action, or the one marked `primary`, runs when the reader clicks the sample.
Chart.tooltip?: ((reading: ChartReading<Row>) => ReactNode) — Draws the tooltip's content for the inspected sample; the chart places it. Wrap `ChartTooltipContent` to add to the default.
Chart.toolbar?: ((state: ChartToolbarState) => ReactNode) — Draws controls over the plot's top end, such as Reset zoom.
Chart.menu?: ((row: Row, rows: readonly Row[]) => MenuSections) — More entries for a row's menu, after its actions and before copying: icons, links, submenus, and checkboxes. An entry may be `primary` too.
Chart.zoom?: ChartRange | null — The time window shown, to keep it in the URL or share it: `null` shows every row. Without it, the chart zooms on its own, with its `link`.
Chart.onZoomChange?: ((range: ChartRange | null) => void) — Called when the reader zooms in or resets, with the new window.
Chart.onHiddenSeriesChange?: ((ids: string[]) => void) — Called when the reader shows or hides a series, with every hidden ID.
Chart.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
Chart.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
ChartAxis (component, @altertable/data-app-react/ui): <Scale extends ChartAxisScale>(props: ChartAxisProps<Scale>) — Labels a scale's ticks or bands along one side of a ChartFrame drawing.
ChartAxis.scale: Scale — The scale the axis labels: ticks for a linear scale, every band's key for a band scale, and round dates for a time scale, such as days or months.
ChartAxis.side: 'bottom' | 'left' — `bottom` labels horizontal positions; `left` labels vertical ones.
ChartAxis.at: number — Where the axis sits across: the y of a bottom axis, whose labels hang below it, or the x of a left one, whose labels end a small gap left of it.
ChartAxis.format?: ((value: ChartAxisValue<Scale>) => string) — Formats a tick, a key, or a time scale's date. A date's default label names what changed since the last tick, such as the month or the day.
ChartAxis.grid?: number — Draws gridlines from each tick this far across the plot, as its height for a bottom axis or its width for a left one.
ChartAxisProps (type, @altertable/data-app-react/ui): <Scale> = props listed as ChartAxis.*
ChartAxisScale (type, @altertable/data-app-react/ui): = BandScale<string> | LinearScale | TimeScale — A scale an axis or a reference line can be drawn along.
ChartAxisValue (type, @altertable/data-app-react/ui): <Scale> = Scale extends TimeScale ? Date : Scale extends BandScale<string> ? string : number — A value on a scale: a number on a linear scale, a band's key, or a date on a time scale.
ChartCallout (type, @altertable/data-app-react/ui): = 'last' | 'max' | 'min' — A value label drawn on the plot: the lowest, highest, or latest value.
chartColor (function, @altertable/data-app-react, @altertable/data-app-react/ui): (id: LiteralUnion<'other'>): string — Resolve a stable category ID to a color, reserving silver for "other". Different IDs can hash to the same palette slot.
ChartCursorGroup (type, @altertable/data-app-react/ui): Deprecated: Use `ChartLink`. Cursor groups are chart links, so old and new charts link together.
ChartFrame (component, @altertable/data-app-react/ui): <Row>(props: ChartFrameProps<Row>) — Draws a chart that no built-in chart covers, with what every chart has: loading and empty states, tooltips, item menus with copying, and keyboard navigation.
ChartFrame.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
ChartFrame.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
ChartFrame.ariaLabel: string
ChartFrame.rows: readonly Row[] — What the chart draws: each row is one mark that people can inspect.
ChartFrame.label: RowField<Row, string> — A row's name: it starts its accessible name, tooltip, and menu.
ChartFrame.reading: RowField<Row, string> — A row's values as text, a line per value, such as "Visits: 1,200". It completes the accessible name and fills the tooltip and copies.
ChartFrame.tooltip?: ((row: Row) => ReactNode) — Replaces the tooltip's content. Defaults to the label over the reading.
ChartFrame.itemActions?: ItemActions<Row> — Actions for a row. A sole action, or the one marked `primary`, runs on press; every row also has a menu that copies it and every row.
ChartFrame.menu?: ((row: Row) => MenuSections) — More entries for a row's menu, after its actions and before copying.
ChartFrame.cell?: ((row: Row) => { row: number; column: number; }) — Where a mark sits when marks form rows and columns, so arrow keys move along them instead of through the rows in order.
ChartFrame.height?: number | ((width: number) => number) — The drawing's height in pixels, or a function of its width. Defaults to the height every other chart takes at that width.
ChartFrame.shape?: 'cells' | 'columns' | 'lines' | 'rows' | ReactElement<unknown, string | JSXElementConstructor<any>> — Drawn faint while loading or empty: `columns` (default), `rows` for bars across, `lines` for lines and areas, `cells` for a grid, or an SVG whose parts have the class `altertable-placeholder-shape`.
ChartFrame.children: (frame: ChartFrameState<Row>) => ReactNode — Draws the chart in an `<svg>` of the frame's size.
ChartFrame.legend?: ReactNode — A key to the marks, such as a `<ColorLegend>` or a `<ChartLegend>`, drawn above the plot at the gap every chart keeps; hidden while loading or empty.
ChartFrame.group?: RowField<Row, string> — The legend entry a row belongs to. Pointing at the `<ChartLegend.Item group>` with the same key picks out its marks.
ChartFrame.className?: string
ChartFrameProps (type, @altertable/data-app-react/ui): <Row> = props listed as ChartFrame.*
ChartFrameState (type, @altertable/data-app-react/ui): <Row> — What a chart draws with: its size, a text measure, and its marks' props.
ChartFrameState.width: number
ChartFrameState.height: number
ChartFrameState.measure: (text: string, variant?: 'note' | 'value' | undefined) => number — A text's width in pixels, to fit labels: in the axis font, or as a `<PlotLabel>` of that `variant` draws it.
ChartFrameState.mark: (row: Row) => ChartMarkProps — Props for the SVG element that draws `row`, such as a `<rect>`, a `<circle>`, or a `<g>` around several shapes: they give it its tooltip, menu, keyboard focus, and accessible name.
ChartFrameState.inGroup: (group: string) => ChartGroupProps — Props for a drawing that belongs to a `group` but is no mark, such as a line through a series' points: it recedes with the group's marks when another legend entry is pointed at or another group's mar…
ChartFrameState.missingFill: string — A hatched fill for a mark without data, as `style={{ fill: missingFill }}`, so missing values never read as zero; `<ColorLegend missing>` keys it.
ChartFrameState.ongoingFill: (color: string, toward?: 'right' | 'up' | undefined) => string — A fill for a mark that has not ended, such as an open incident: `color` that fades out toward the open end, `right` or `up`. Pair it with a `<PlotLabel variant="note">` that says so.
ChartGroupedSeries (type, @altertable/data-app-react/ui): <Row> — One measure split into a series per group, for rows with one group each.
ChartGroupedSeries.mark?: 'line' [variant 1 of 3] — How to draw the series: a line unless set to `bar` or `area`.
ChartGroupedSeries.previous?: RowField<Row, number | null | undefined> [variants 1, 2 of 3] — What to compare `value` with on the same row, such as the prior period or a plan. Drawn dashed, or as a second bar in horizontal charts, with the change in the tooltip.
ChartGroupedSeries.unit?: ChartUnit — What the values count, such as "requests" or `{ one: 'request', other: 'requests' }`. Shown in tooltips, not on the axis.
ChartGroupedSeries.value: RowField<Row, number | null | undefined> — The measure to draw. A null value leaves a gap, unlike zero.
ChartGroupedSeries.axis?: 'end' | 'start' — `end` draws the series against a second value axis, for a different unit or scale. Defaults to `start`.
ChartGroupedSeries.valueFormat?: ChartValueFormat — How to write this series' values, when it differs from the chart's `valueFormat`.
ChartGroupedSeries.callouts?: readonly ('last' | 'max' | 'min')[] — Which values to label on the plot.
ChartGroupedSeries.detail?: RowField<Row, string | null | undefined> — A second line in the tooltip, such as "120 of 400 users".
ChartGroupedSeries.partial?: RowField<Row, boolean> — True for values still accumulating, such as the current week. Lines turn dashed and bars hatched.
ChartGroupedSeries.group: RowField<Row, string> — The group a row belongs to, such as its plan. Each group becomes a series named after it. At most 10 groups. A group without a row at an x value has a gap there, not a zero.
ChartGroupedSeries.groupOrder?: readonly string[] — Groups in legend, stack and color order. Others follow in row order.
ChartGroupedSeries.mark: 'area' | 'bar' [variants 2, 3 of 3] — `bar` for separate amounts, `area` for a running volume.
ChartGroupedSeries.hatched?: boolean [variants 2, 3 of 3] — Fills with diagonal stripes, for a remainder or lost portion.
ChartGroupedSeries.stack: string [variant 3 of 3] — Series with the same `stack` text pile up into one total. The groups of one measure all share it.
ChartGroupProps (type, @altertable/data-app-react/ui)
ChartGroupProps.className: string
ChartGroupProps.data-dim: true | undefined
ChartLegend (component, @altertable/data-app-react/ui): (props: ChartLegendProps)
ChartLegend.children: ReactNode
ChartLegend.layout?: 'horizontal' | 'single-row' | 'vertical' — Single-row fits up to four cells before expansion, adapting to available width.
ChartLegend.align?: 'center' | 'end' | 'start'
ChartLegend.maxVisibleItems?: number — Optional cell cap, including expansion. Horizontal legends default to two rows.
ChartLegend.…: plus props inherited from React
ChartLegend.Item: (props: ChartLegendItemProps)
ChartLegend.Marker: (props: ChartLegendMarkerProps)
ChartLegend.Label: (props: ChartLegendLabelProps)
ChartLegendItemProps (type, @altertable/data-app-react/ui)
ChartLegendItemProps.inactive?: boolean
ChartLegendItemProps.group?: string — In a `<ChartFrame legend>`, the key its `group` gives this entry's marks: pointing at the entry picks them out.
ChartLegendItemProps.…: plus props inherited from React
ChartLegendLabelProps (type, @altertable/data-app-react/ui): <HTMLAttributes<HTMLSpanElement>, HTMLSpanElement>
ChartLegendLabelProps.…: plus props inherited from React
ChartLegendMarkerKind (type, @altertable/data-app-react/ui): = 'area' | 'bar' | 'line' | 'point' | 'slice' | 'square'
ChartLegendMarkerProps (type, @altertable/data-app-react/ui)
ChartLegendMarkerProps.color?: string — The mark's color, such as the fill its marks draw with.
ChartLegendMarkerProps.kind: ChartLegendMarkerKind
ChartLegendMarkerProps.hollow?: boolean — Draws the mark open, as the plot draws a forecast or a starting value: a `point`, `square`, `slice`, or `bar` as an outline, and a `line` or `area` dashed.
ChartLegendMarkerProps.…: plus props inherited from React
ChartLegendProps (type, @altertable/data-app-react/ui): = props listed as ChartLegend.*
ChartLink (type, @altertable/data-app-react/ui): Charts that move together. Create with `useChartLink` and pass to each chart's `link`.
ChartLinkOptions (type, @altertable/data-app-react/ui)
ChartLinkOptions.resting?: ChartXValue | null — Where the link points while no reader does, such as at each frame of a replay. On a time axis, pass a `Date` or epoch milliseconds: a string names a category, even one that reads as a date.
ChartMark (type, @altertable/data-app-react/ui): = 'area' | 'bar' | 'line'
ChartMarkProps (type, @altertable/data-app-react/ui)
ChartMarkProps.className: string
ChartMarkProps.role: 'button'
ChartMarkProps.tabIndex: number
ChartMarkProps.aria-label: string
ChartMarkProps.aria-haspopup: 'menu' | undefined
ChartMarkProps.data-dim: true | undefined
ChartMarkProps.onFocus: (event: FocusEvent<Element, Element>) => void
ChartMarkProps.onBlur: () => void
ChartMarkProps.onKeyDown: (event: KeyboardEvent<Element>) => void
ChartMarkProps.onClick: (event: MouseEvent<Element, MouseEvent>) => void
ChartMarkProps.onContextMenu: (event: MouseEvent<Element, MouseEvent>) => void
chartPaletteColor (function, @altertable/data-app-react, @altertable/data-app-react/ui): (index: number): string — Select a palette slot by zero-based position, wrapping after the last slot.
ChartProps (type, @altertable/data-app-react/ui): <Row> = props listed as Chart.*
ChartRange (type, @altertable/data-app-react/ui): A window of time on a chart, from `start` to `end`.
ChartRange.start: Date
ChartRange.end: Date
ChartReading (type, @altertable/data-app-react/ui): <Row> — What the reader is inspecting: one sample, read across the series they left on.
ChartReading.row: Row — The sample's row, or the first of its `rows`.
ChartReading.rows: readonly Row[] — Every row of the sample: one, or one per group with a grouped `series`.
ChartReading.index: number — The sample's position among the chart's rows.
ChartReading.label: string — The sample's name, such as "Mon, Nov 9, 2026" or a category.
ChartReading.comparisonLabel: string — Names the period that `previous` values come from.
ChartReading.values: readonly ChartReadingValue[] — One value per shown series, in chart order.
ChartReadingValue (type, @altertable/data-app-react/ui)
ChartReadingValue.id: string
ChartReadingValue.label: string
ChartReadingValue.color: string — The series color, as a CSS color.
ChartReadingValue.mark: ChartMark — How the series draws: `line`, `area`, or `bar`.
ChartReadingValue.value: number | null — The value, or null where the sample has none.
ChartReadingValue.text: string — The value formatted with its unit.
ChartReadingValue.previous: number | null — The comparison value, or null without one.
ChartReadingValue.previousText: string | null
ChartReadingValue.change: string | null — Change from `previous`, such as "+12.4%", or null when either is missing.
ChartReadingValue.detail: string | null — The series' `detail` for this sample, such as "120 of 400 users".
ChartReadingValue.partial: boolean — Whether the sample is still accumulating, as the current period does.
ChartReference (type, @altertable/data-app-react/ui): A labeled horizontal line, such as a goal or a limit.
ChartReference.value: number
ChartReference.label: string
ChartReference.axis?: 'end' | 'start'
ChartReferenceLine (component, @altertable/data-app-react/ui): <Scale extends LinearScale | TimeScale>(props: ChartReferenceLineProps<Scale>) — A dashed line at a value, such as a target or the current time, drawn and labeled as `Chart` draws its references. Values outside the scale draw nothing.
ChartReferenceLine.scale: Scale — The scale `value` is on: a bottom scale draws a vertical line, a left one a horizontal line, as with `<ChartAxis>`.
ChartReferenceLine.side: 'bottom' | 'left'
ChartReferenceLine.value: ChartAxisValue<Scale> — A number on a linear scale, or a date on a time scale.
ChartReferenceLine.span: readonly [number, number] — Where the line starts and ends across, in either order: the plot's top and bottom for a bottom scale, its left and right for a left one.
ChartReferenceLine.label?: string — Names the line, such as "Target" or "Now": at the top of a vertical line, on the side with room, or above the right end of a horizontal one.
ChartReferenceLineProps (type, @altertable/data-app-react/ui): <Scale> = props listed as ChartReferenceLine.*
ChartSeries (type, @altertable/data-app-react/ui): <Row> — One measure, read from each row and drawn as a line, filled area, or bars.
ChartSeries.mark?: 'line' [variant 1 of 3] — How to draw the series: a line unless set to `bar` or `area`.
ChartSeries.previous?: RowField<Row, number | null | undefined> [variants 1, 2 of 3] — What to compare `value` with on the same row, such as the prior period or a plan. Drawn dashed, or as a second bar in horizontal charts, with the change in the tooltip.
ChartSeries.unit?: ChartUnit — What the values count, such as "requests" or `{ one: 'request', other: 'requests' }`. Shown in tooltips, not on the axis.
ChartSeries.value: RowField<Row, number | null | undefined> — The measure to draw. A null value leaves a gap, unlike zero.
ChartSeries.axis?: 'end' | 'start' — `end` draws the series against a second value axis, for a different unit or scale. Defaults to `start`.
ChartSeries.valueFormat?: ChartValueFormat — How to write this series' values, when it differs from the chart's `valueFormat`.
ChartSeries.callouts?: readonly ('last' | 'max' | 'min')[] — Which values to label on the plot.
ChartSeries.detail?: RowField<Row, string | null | undefined> — A second line in the tooltip, such as "120 of 400 users".
ChartSeries.partial?: RowField<Row, boolean> — True for values still accumulating, such as the current week. Lines turn dashed and bars hatched.
ChartSeries.id: string — Identifies the series. Unique in the chart. Charts highlight series with the same ID together.
ChartSeries.label: string — The series' name, as shown in the legend.
ChartSeries.color?: string — A CSS color. By default, series take the palette's colors in order.
ChartSeries.partOf?: string — The ID of the series this one belongs to, such as a drop-off drawn on top of its step. They share one legend entry.
ChartSeries.mark: 'area' | 'bar' [variants 2, 3 of 3] — `bar` for separate amounts, `area` for a running volume.
ChartSeries.hatched?: boolean [variants 2, 3 of 3] — Fills with diagonal stripes, for a remainder or lost portion.
ChartSeries.stack: string [variant 3 of 3] — Series with the same `stack` text pile up into one total. The groups of one measure all share it.
ChartToolbarContent (component, @altertable/data-app-react/ui): (props: ChartToolbarState) — The chart's own toolbar: Reset zoom, while zoomed in.
ChartToolbarContent.zoom: ChartRange | null — The time window shown, or null when every row is.
ChartToolbarContent.resetZoom: () => void
ChartToolbarState (type, @altertable/data-app-react/ui): = props listed as ChartToolbarContent.*
ChartTooltipContent (component, @altertable/data-app-react/ui): (props: ChartTooltipContentProps) — The chart's own tooltip content, for custom tooltips that add to it. Many series read best as the largest values and a count of the rest.
ChartTooltipContent.reading: ChartReading<unknown>
ChartTooltipContentProps (type, @altertable/data-app-react/ui): = props listed as ChartTooltipContent.*
ChartUnit (type, @altertable/data-app-react/ui): = string | { one: string; other: string; } — What a chart's values count, such as "visits", or its singular and plural forms, such as `{ one: 'visit', other: 'visits' }`, for counts of one.
ChartValueFormat (type, @altertable/data-app-react/ui): = ((value: number) => string) | MetricFormat — How a chart formats values: a metric format, or a function for other units.
ChartXValue (type, @altertable/data-app-react/ui): = string | number | Date — What every chart row maps to on the horizontal axis: a time, a number such as a period offset, or a category name. ISO date strings read as times.
Checkbox (component, @altertable/data-app-react/ui): (props: CheckboxProps)
Checkbox.label: string
Checkbox.description?: ReactNode
Checkbox.disabled?: boolean
Checkbox.className?: string
Checkbox.value: string [variant 1 of 2]
Checkbox.checked: boolean [variant 2 of 2]
Checkbox.onChange: (checked: boolean) => void [variant 2 of 2]
CheckboxGroup (component, @altertable/data-app-react/ui): (props: CheckboxGroupProps)
CheckboxGroup.label: string
CheckboxGroup.values: readonly string[]
CheckboxGroup.onChange: (values: string[]) => void
CheckboxGroup.…: plus props inherited from React
CheckboxGroupProps (type, @altertable/data-app-react/ui): = props listed as CheckboxGroup.*
CheckboxProps (type, @altertable/data-app-react/ui): = props listed as Checkbox.*
choiceFilter (function, @altertable/data-app/contract): <const Options extends readonly ChoiceOption[]>(options: ChoiceOptions<Options>): ChoiceFilter<Options[number]['id']> — One choice that narrows the included data.
choiceFilter.options.label?: string
choiceFilter.options.key: string
choiceFilter.options.history?: HistoryMode
choiceFilter.options.presentation?: FilterPresentation
choiceFilter.options.defaultValue: NoInfer<Options[number]['id']>
choiceFilter.options.options: Options & CheckedChoiceOptions<Options>
ChoiceFilter (type, @altertable/data-app/contract): <Value>
ChoiceFilter.kind: 'choice'
ChoiceFilter.label?: string
ChoiceFilter.presentation?: (FilterPresentation & { group?: 'display' | 'scope' | undefined; }) — Display options (`displayChoice()`) change how results are shown, not which data is included.
ChoiceFilter.urlKeys: readonly string[]
ChoiceFilter.defaultValue: Value
ChoiceFilter.clearValue?: Value — Unrestricted value, when this filter can be cleared.
ChoiceFilter.describe?: ((value: Value) => string)
ChoiceFilter.history: HistoryMode
ChoiceFilter.read: (params: URLSearchParams) => Value
ChoiceFilter.write: (value: Value) => Record<string, string | null>
ChoiceFilter.valid: (value: unknown) => value is Value — Narrow an untrusted value, such as a URL, host, or request field, to this filter's value.
ChoiceFilter.same: (left: Value, right: Value) => boolean
ChoiceFilter.options: readonly ChoiceOption[]
ChoiceOption (type, @altertable/data-app/contract, @altertable/data-app-react/ui)
ChoiceOption.id: string
ChoiceOption.label: string
ChoiceOption.description?: string
ChoicePicker (component, @altertable/data-app-react/ui): (props: ChoicePickerProps) — Searchable selection picker with one focus and popup model for single and multiple values.
ChoicePicker.label: string
ChoicePicker.labelPlacement?: ControlLabelPlacement
ChoicePicker.options: readonly ChoiceOption[]
ChoicePicker.missingOption?: ChoiceOption — Separate source state, rendered last with a divider and the shared option component.
ChoicePicker.disabled?: boolean
ChoicePicker.placeholder?: string
ChoicePicker.emptyMessage?: string
ChoicePicker.loading?: boolean — Known options remain selectable while refreshing; unavailable selected IDs are retained.
ChoicePicker.error?: boolean — Shows failure feedback without removing known options or unavailable selections.
ChoicePicker.onOpen?: (() => void) — Runs each time the options open, such as to reload them.
ChoicePicker.onRetry?: (() => void)
ChoicePicker.selectionMode: 'multiple' [variant 1 of 2]
ChoicePicker.values: readonly string[] [variant 1 of 2]
ChoicePicker.onChange: (values: string[]) => void [variant 1 of 2]
ChoicePicker.maxSelected: number [variant 1 of 2] — Positive integer; at capacity, only unselected options are disabled. Other values allow every option and report an authoring warning.
ChoicePicker.emptySelectionLabel: string [variant 1 of 2] — Meaning of an empty selection belongs to the caller, e.g. All or Select a value.
ChoicePicker.selectionMode: 'single' [variant 2 of 2]
ChoicePicker.value: string [variant 2 of 2]
ChoicePicker.onChange: (value: string) => void [variant 2 of 2]
ChoicePickerProps (type, @altertable/data-app-react/ui): = props listed as ChoicePicker.*
ColorLegend (component, @altertable/data-app-react/ui): (props: ColorLegendProps) — The colors a ColorScale draws, from its lowest to its highest value.
ColorLegend.scale: ColorScale
ColorLegend.valueFormat?: ChartValueFormat — Formats the values at the legend's ends and midpoint, as every chart formats its values.
ColorLegend.label?: ReactNode — Names what the colors measure, before the scale.
ColorLegend.missing?: ReactNode — Keys the hatching of marks without data, after the scale, such as "No data". Pass it when a mark uses `missingFill`.
ColorLegend.className?: string
ColorLegendProps (type, @altertable/data-app-react/ui): = props listed as ColorLegend.*
colorScale (function, @altertable/data-app-react/ui): (options: ColorScaleOptions): ColorScale — Values to colors mixed from the subtle background, so every theme reads the same: faint for low values and full for high ones, or two colors either side of a midpoint.
colorScale.options.domain: readonly [number, number] — The lowest and highest values. Values outside take the nearest end.
colorScale.options.midpoint?: number — Splits the scale in two around a value, such as 0 for a change: values below it take `belowColor`.
colorScale.options.color?: string — The color of the highest values. Defaults to the first chart color.
colorScale.options.belowColor?: string — With `midpoint`, the color of the lowest values. Defaults to the fourth chart color.
ColorScale (type, @altertable/data-app-react/ui): = ((value: number) => string) & { readonly domain: readonly [number, number]; readonly midpoint: number | undefined; intensity(value: number): number; } — Maps a value to a fill color, as a CSS color that follows the theme.
ColorScaleOptions (type, @altertable/data-app-react/ui): = props listed as colorScale.options.*
ColumnIdentifier (type, @altertable/data-app-react): <TableId>
ColumnIdentifier.table: TableId
ColumnIdentifier.name: string
Comparison (component, @altertable/data-app-react): (props: ComparisonProps)
Comparison.metric: MetricDefinition [variant 1 of 2]
Comparison.reading: MetricReading [variant 1 of 2]
Comparison.current: { value: number; formattedValue: string; periodLabel?: string | undefined; } [variant 2 of 2]
Comparison.previous?: { value: number | null; formattedValue: string; periodLabel?: string | undefined; } [variant 2 of 2]
Comparison.favorableDirection?: 'down' | 'up' [variant 2 of 2]
Comparison.label: string [variant 2 of 2]
ComparisonProps (type, @altertable/data-app-react): = props listed as Comparison.*
ComposedChart (component, @altertable/data-app-react/ui): <Row>(props: ComposedChartProps<Row>) — Deprecated: Use `<Chart>`, which takes series as data and adds comparison and callouts. Lines, areas, and bars declared as parts over shared rows, drawn by `Chart`.
ComposedChart.horizontalGrid?: boolean — Draw horizontal grid lines behind the plotted values.
ComposedChart.layout?: unknown — Deprecated: Bars run vertically; use `BarChart` for horizontal bars.
ComposedChart.data: readonly Row[] — Displayed rows; parts select fields with `dataKey`.
ComposedChart.ariaLabel: string — Describes the measures and scope for assistive technology.
ComposedChart.valueFormat?: MetricFormat — Formats values on the axes, tooltip, and callouts. Axis `tickFormatter`s override it for their series.
ComposedChart.cursorGroup?: ChartCursorGroup — Moves with other charts given the same handle: hover, highlight, and zoom.
ComposedChart.height?: number — Plot height in pixels. By default it follows the chart's width, from 220px to 420px.
ComposedChart.className?: string
ComposedChart.children?: ReactNode — `XAxis`, `YAxis`, `Line`, `Area`, `Bar`, and `ReferenceLine` parts, in any order.
ComposedChart.XAxis: <Row = unknown, Value = unknown>(_props: XAxisProps<Row, Value>)
ComposedChart.YAxis: <Row = unknown, Value = number>(_props: YAxisProps & { dataKey?: DataKey<Row, Value>; })
ComposedChart.Line: <Row = unknown, Value = number | null>(_props: LineProps<Row, Value>)
ComposedChart.Area: <Row = unknown, Value = number | null>(_props: AreaProps<Row, Value>)
ComposedChart.Bar: <Row = unknown, Value = number | null>(_props: BarProps<Row, Value>)
ComposedChart.ReferenceLine: <X = unknown, Y = unknown>(_props: ReferenceLineProps<X, Y>)
ComposedChart.Tooltip: (_props: ComposedTooltipProps)
ComposedChart.Legend: (_props: ComposedChartLegendProps)
ComposedChart.CartesianGrid: (_props: CartesianGridProps)
ComposedChart.Scatter: <Row = unknown, Value = number>(_props: RechartsProps & { data?: readonly Row[]; dataKey?: DataKey<Row, Value>; })
ComposedChart.ZAxis: <Row = unknown, Value = unknown>(_props: RechartsProps & { dataKey?: DataKey<Row, Value>; })
ComposedChart.ReferenceArea: <X = unknown, Y = unknown>(_props: RechartsProps & { x1?: X; x2?: X; y1?: Y; y2?: Y; })
ComposedChart.ReferenceDot: <X = unknown, Y = unknown>(_props: RechartsProps & { x?: X; y?: Y; })
ComposedChart.Brush: (_props: RechartsProps)
ComposedChart.Cell: (_props: RechartsProps)
ComposedChart.Label: (_props: RechartsProps)
ComposedChart.LabelList: (_props: RechartsProps)
ComposedChart.ErrorBar: (_props: RechartsProps)
ComposedChart.Dot: (_props: RechartsProps)
ComposedChartLegendProps (type, @altertable/data-app-react/ui): Deprecated: Ignored: charts with several series always show a legend.
ComposedChartLegendProps.maxVisibleItems?: number
ComposedChartLegendProps.interactive?: boolean
ComposedChartLegendProps.formatter?: ((value: unknown, entry: RechartsEntry, index: number) => ReactNode)
ComposedChartLegendProps.itemSorter?: string | ((entry: RechartsEntry) => string | number) | null
ComposedChartProps (type, @altertable/data-app-react/ui): <Row> = props listed as ComposedChart.*
connectionCheck (function, @altertable/data-app/contract): <const Queries extends QueryDefinitions & { connection: QueryDefinitions[string]; }>(queries: CheckedQueries<Queries>): ConnectionOperation — A connectivity probe uses the app's registered connection query.
connectionCheck.queries.connection: QueryDefinition | (QueryDefinition & CheckedQuery<Queries['connection']>)
ConnectionOperation (type, @altertable/data-app/contract): The built-in connection operation shares one contract with setup clients.
ConnectionOperation.input: (value: unknown) => Record<string, never>
ConnectionOperation.run: (context: OperationContext, input: Record<string, never>) => Promise<true>
ConnectionOperation.checks: readonly [Record<string, never>, ...Record<string, never>[]]
ConnectionOperation.queries?: Readonly<Record<string, { readonly statement: string; }>> — The queries `run` may execute by ID. Their statements are disclosed as evidence.
ConnectionOperation.policy: { maxQueryRows: number; maxDurationMs: number; maxResponseBytes?: number | undefined; }
ConnectionOperation.filters: {}
ConnectionOperation.queryNames: { readonly connection: 'connection'; }
ControlBar (component, @altertable/data-app-react/ui): (props: ControlBarProps) — User-controlled inputs below the page header.
ControlBar.children: ReactNode
ControlBar.…: plus props inherited from React
ControlBarProps (type, @altertable/data-app-react/ui): = props listed as ControlBar.*
createDataClient (function, @altertable/data-app/client): <Operations extends DataOperations>(options: DataClientOptions<Operations>): DataClient<Operations> — Create a browser operation client.
createDataClient.options.operations: Operations
createDataClient.options.lakehouse?: HostedLakehouse
createDataContext (function, @altertable/data-app-react): <const Names extends Record<string, string>>(queryNames: Names): <const Context extends Omit<DataContext, 'glossary'> & { glossary: Record<string, Omit<GlossaryEntry, 'queryNames'> & { queryNames?: Names[keyof Names][]; }>; }>(context: Context) => Context & { ...; } — Bind glossary query references and card evidence to the same registry.
createDataHooks (function, @altertable/data-app-react): <Operations extends DataOperations>(client: DataClient<Operations>): { defineView: <Name extends ViewOperationName<Operations>, const Context extends AuthoringDataContext = AuthoringDataContext>(definition: { operation: Name; dataContext: DataContext; describeInput?: ((input: FilterInput<...>) => s… — Bind declared operations to URL filters, displayed readings, and request feedback. The client's operations declare their filters; `<DataApp>` renders their controls.
createDataHooks.client.filters: Readonly<Record<string, FilterCollection>> — Each operation's filters; views derive their inputs and controls from them.
createDataHooks.client.query: <Name extends keyof Operations & string>(this: void, name: Name & (true extends IsUnion<NoInfer<Name>, NoInfer<Name>> ? never : unknown), input: InputOf<Operations[NoInfer<Name>]>, options?: { ...; } | undefined) => Promise<...>
createDataHooks().defineView: <Name extends ViewOperationName<Operations>, const Context extends AuthoringDataContext = AuthoringDataContext>(definition: ViewDefinition<Name, FilterInput<FiltersOf<Operations[Name]>>, OutputOf<Operations[Name]>> & { operation: Name & (true extends IsUnion<NoInfer<Name>> ? never : unknown); dataC…
createDataHooks().defineView.definition.operation: Name & (true extends IsUnion<NoInfer<Name>> ? never : unknown)
createDataHooks().defineView.definition.dataContext: DataContext & Context
createDataHooks().defineView.definition.describeInput?: ((input: FilterInput<FiltersOf<Operations[Name]>>) => string) — Describe the displayed scope in prose. Defaults to the reporting period and each narrowed filter, such as `Mar 1–7, 2026 UTC · group Alpha`, or `all data`.
createDataHooks().defineView.definition.isEmpty?: ((data: OutputOf<Operations[Name]>) => boolean) — App-owned semantics: measured zero need not mean an empty result. Default: A result with no rows is empty; any other result never is.
createDataHooks().defineView.definition.emptyFallback?: EmptyContent — Inherited by DataSection unless it supplies its own copy.
createDataHooks().defineView().filter: (): FilterTarget<Partial<{ [Key in keyof FiltersOf<Operations[Name]>]: Extract<FiltersOf<Operations[Name]>[Key]['presentation'], { group: 'display'; }> extends never ? FilterValues<...>[Key] : never; }>>
createDataHooks().defineView().breakdown: <Key extends DisplayChoiceName<Filters>>(key: Key): FiltersOf<Operations[Name]>[Key] extends ChoiceFilter<infer Value extends string> ? BreakdownTarget<Value> : never
createDataHooks().defineView().dataset: <Row = DatasetRows<Data>, const Columns extends Record<string, object> = Record<string, object>>(definition: BoundDatasetDefinition<Data, FilterInput<Filters>, Row, Columns, Context, DrillFilterName<Filters>>): Dataset<OutputOf<Operations[Name]>, FilterInput<FiltersOf<Operations[Name]>>, Row>
createDataHooks().defineView().metric: (definition: Parameters<Context['metric']>[0], select: (data: Data, input: FilterInput<Filters>) => HasPeriod<Filters> extends true ? MetricValues : MetricValuesWithoutPrevious): Metric<OutputOf<Operations[Name]>, FilterInput<FiltersOf<Operations[Name]>>>
createDataHooks().defineView().scope: (snapshot: DisplayedSnapshot<Data, FilterInput<Filters>>): string
createDataHooks().defineView().content: (render: (state: DataContentState<Data, FilterInput<Filters>>) => ReactNode, options?: WidgetContentOptions): ViewContent<OutputOf<Operations[Name]>, FilterInput<FiltersOf<Operations[Name]>>> — Options are optional. For a read-only `?_widget=<id>` link, declare content at module scope with a stable `id`. Use `waitForReady` for custom asynchronous drawing.
createDataHooks().defineDetailView: <Name extends keyof Operations & string, const Context extends AuthoringDataContext = AuthoringDataContext>(definition: DetailViewDefinition<OutputOf<Operations[Name]>, InputOf<Operations[Name]>> & { operation: Name; dataContext: Context; }): BoundDetailView<OutputOf<Operations[Name]>, InputOf<Oper…
createDataHooks().defineDetailView.definition.id: string
createDataHooks().defineDetailView.definition.title: ReactNode
createDataHooks().defineDetailView.definition.parseInput: (input: unknown) => InputOf<Operations[Name]> — Validates untrusted navigation input before a detail operation can run.
createDataHooks().defineDetailView.definition.describeInput?: ((input: InputOf<Operations[Name]>) => string) — Describe the destination's scope. Defaults to the filters its operation reads; supply it to name the record, such as `orders for Customer 042`.
createDataHooks().defineDetailView.definition.isEmpty?: ((data: OutputOf<Operations[Name]>) => boolean) — App-owned semantics: measured zero need not mean an empty result. Default: A result with no rows is empty; any other result never is.
createDataHooks().defineDetailView.definition.emptyFallback?: EmptyContent — Inherited by DataSection unless it supplies its own copy.
createDataHooks().defineDetailView.definition.operation: Name
createDataHooks().defineDetailView.definition.dataContext: Context
createDataHooks().defineDetailView().useResult: (input: Input): ViewResult<OutputOf<Operations[Name]>, InputOf<Operations[Name]>>
createDataHooks().defineDetailView().content: (render: (state: DataContentState<Data, Input>) => ReactNode): DetailContent<OutputOf<Operations[Name]>, InputOf<Operations[Name]>> — Render like view content: displayed data, its input, and the derived scope.
createDataHooks().defineDetailView().dataset: <Row = DatasetRows<Data>, const Columns extends Record<string, object> = Record<string, object>>(definition: BoundDatasetDefinition<Data, Input, Row, Columns, Context>): Dataset<OutputOf<Operations[Name]>, InputOf<Operations[Name]>, Row>
createDataHooks().defineDetailView().metric: (definition: Parameters<Context['metric']>[0], select: (data: Data, input: Input) => MetricValuesWithoutPrevious): Metric<OutputOf<Operations[Name]>, InputOf<Operations[Name]>>
CsvCell (type, @altertable/data-app-react): = string | number | boolean | null | undefined
CsvExport (type, @altertable/data-app-react/ui): All distinct datasets in the displayed result; filename names the download.
CsvExport.filename: string
CsvExport.tables: readonly [CsvTable, ...CsvTable[]]
CsvTable (type, @altertable/data-app-react/ui): One named dataset with ordered columns and raw displayed values.
CsvTable.name: string
CsvTable.columns: readonly string[]
CsvTable.rows: readonly (readonly CsvCell[])[]
DataApp (component, @altertable/data-app-react): <Data = never, Input = never, const SummaryViews extends readonly AnyView[] = [ ], const Datasets extends ExportDatasets = [ AnyExportDataset ]>(props: DataAppScreenProps | (DataAppProps<Data, Input, SummaryViews, Datasets> & { dataContext?: never; })) — Without `view`, renders a setup or static screen from its `dataContext` and children. With `view`, executes it and its summary views, and owns controls, inspection, and exports.
DataApp.children: ReactNode
DataApp.dataContext: DataContext [variant 1 of 2]
DataApp.description?: ReactNode — Override the declared subtitle; null hides it.
DataApp.showToolbar?: boolean — Show page actions. Defaults to true; does not hide filters or data states. Embedded surfaces have no toolbar: the host runs page actions through its bridge.
DataApp.toolbarActions?: ReactNode — Standalone toolbar controls; embedded surfaces omit them.
DataApp.footerActions?: ReactNode — Standalone footer controls; embedded surfaces omit them.
DataApp.footer?: ReactNode — Optional source, coverage, or methodology note below the app content. Compose prose and inline components; typography and spacing are provided.
DataApp.showSearch?: boolean [variant 2 of 2] — Show declared search controls. Defaults to true; hiding preserves their values.
DataApp.showFilters?: boolean [variant 2 of 2] — Show declared filter controls, including display options. Defaults to true; hiding preserves their values.
DataApp.view: DataAppView<Data, Input> [variant 2 of 2] — The headline view. `<DataApp>` renders the controls for every filter its client's operations read and owns their URL state.
DataApp.summaryViews?: SummaryViews [variant 2 of 2] — Views that load with `view` and share its data context. Include any other views that own exported datasets.
DataApp.showSearchSuggestions?: boolean [variant 2 of 2] — Suggest matching filter values, such as an owner or country, on the first declared search. Defaults to true.
DataApp.datasets?: (Datasets & OwnedDatasets<Datasets, AppDataset<Data, Input, SummaryViews>>) [variant 2 of 2] — Omit to leave CSV export out of the toolbar. Datasets may belong to `view` or a summary view.
DataApp.explore?: readonly ExploreBinding[] [variant 2 of 2] — What people can explore from any widget: metrics, and datasets whose rows split them. A dataset splits a metric when one of its columns has the metric's `glossaryId`.
DataApp.details?: readonly AnyDetailContent[] [variant 2 of 2] — Detail destinations available to dataset actions and metric record inspection.
DataAppConfig (type, @altertable/data-app, @altertable/data-app/config): <Queries>
DataAppConfig.title: string
DataAppConfig.scope: { organization: string; environment: string; } — Display labels; scope does not grant data access.
DataAppConfig.description: string — Explain what the app helps readers explore.
DataAppConfig.appearance?: AppearanceOptions — Omit to use the standard appearance.
DataAppConfig.dateFormatting?: { locale?: string | undefined; timeZone?: string | undefined; } — Shared date display defaults. Reporting views and individual fields may override the time zone.
DataAppConfig.queries: Queries — Named SQL queries. Every query needs `params`; use `{}` when the SQL has none.
DataAppDefinition (type, @altertable/data-app, @altertable/data-app/config): <Queries> — An app declaration with operations bound to its query registry.
DataAppDefinition.title: string
DataAppDefinition.scope: { organization: string; environment: string; } — Display labels; scope does not grant data access.
DataAppDefinition.description: string — Explain what the app helps readers explore.
DataAppDefinition.appearance?: AppearanceOptions — Omit to use the standard appearance.
DataAppDefinition.dateFormatting?: { locale?: string | undefined; timeZone?: string | undefined; } — Shared date display defaults. Reporting views and individual fields may override the time zone.
DataAppDefinition.queries: QuerySnapshot<Queries>
DataAppDefinition.queryNames: { readonly [Name in keyof Queries & string]: Name; } — Every registered query name, keyed by itself. Pass it to `createDataContext()`, then cite the queries behind each glossary entry.
DataAppDefinition.defineDimension: <const Type extends 'string' | 'number'>(config: DimensionSourceConfig<Type> & { source: { query: DimensionSourceQueryName<Queries, NoInfer<Type>>; }; }) => SourceDimensionFilter<...>
DataAppDefinition.defineOperation: <Input, Output, const Filters extends FilterCollection = {}>(operation: InputOperationDefinition<Input, Output, Queries, Filters>): DefinedOperation<WithFilterInput<Filters, Input>, Output, Queries, keyof Filters extends never ? undefined : Filters> — Parse a destination's own input, such as a record id, and list valid `checks`. Declare `filters` too when it reads the displayed scope.
DataAppDefinition.defineOperation: <const Filters extends FilterCollection = {}, Output = unknown>(operation: FilterOperationDefinition<Filters, Output, Queries>): DefinedOperation<FilterInput<Filters>, Output, Queries, Filters>
DataAppDefinition.defineOperations: <const Operations extends DataOperations>(operations: Operations) => DataAppOperationRegistry<Operations> — Bind a named registry to these queries and derive its client and filters.
DataAppError (class, @altertable/data-app/client)
DataAppError.code: string
DataAppError.requestId?: string
DataAppError.…: plus props inherited from built-in
DataAppOperationRegistry (type, @altertable/data-app, @altertable/data-app/config): <Operations>
DataAppOperationRegistry.createDataClient: () => DataClient<Operations> — Run operations in the browser using its installed query bridge.
DataAppProps (type, @altertable/data-app-react): <Data, Input, SummaryViews, Datasets>
DataAppProps.children: ReactNode
DataAppProps.description?: ReactNode — Override the declared subtitle; null hides it.
DataAppProps.showToolbar?: boolean — Show page actions. Defaults to true; does not hide filters or data states. Embedded surfaces have no toolbar: the host runs page actions through its bridge.
DataAppProps.toolbarActions?: ReactNode — Standalone toolbar controls; embedded surfaces omit them.
DataAppProps.footerActions?: ReactNode — Standalone footer controls; embedded surfaces omit them.
DataAppProps.footer?: ReactNode — Optional source, coverage, or methodology note below the app content. Compose prose and inline components; typography and spacing are provided.
DataAppProps.showSearch?: boolean — Show declared search controls. Defaults to true; hiding preserves their values.
DataAppProps.showFilters?: boolean — Show declared filter controls, including display options. Defaults to true; hiding preserves their values.
DataAppProps.view: DataAppView<Data, Input> — The headline view. `<DataApp>` renders the controls for every filter its client's operations read and owns their URL state.
DataAppProps.summaryViews?: SummaryViews — Views that load with `view` and share its data context. Include any other views that own exported datasets.
DataAppProps.showSearchSuggestions?: boolean — Suggest matching filter values, such as an owner or country, on the first declared search. Defaults to true.
DataAppProps.datasets?: (Datasets & OwnedDatasets<Datasets, AppDataset<Data, Input, SummaryViews>>) — Omit to leave CSV export out of the toolbar. Datasets may belong to `view` or a summary view.
DataAppProps.explore?: readonly ExploreBinding[] — What people can explore from any widget: metrics, and datasets whose rows split them. A dataset splits a metric when one of its columns has the metric's `glossaryId`.
DataAppProps.details?: readonly AnyDetailContent[] — Detail destinations available to dataset actions and metric record inspection.
DataAppProvider (component, @altertable/data-app-react/ui): <const Queries extends QueryDefinitions>(props: {…}) — Provide one app identity and shared requests to a custom React root.
DataAppProvider.app: DataAppDefinition<Queries>
DataAppProvider.children: ReactNode
DataAppStyle (type, @altertable/data-app-react, @altertable/data-app-react/ui): React style properties with checked public Altertable custom properties.
DataAppStyle.{--atbl-accent, --atbl-annotation-accent, --atbl-annotation-accent-hover, --atbl-annotation-highlight, --atbl-annotation-on-accent, --atbl-backdrop, --atbl-background, --atbl-border, --atbl-chart-1, --atbl-chart-10, --atbl-chart-2, --atbl-chart-3, --atbl-chart-4, --atbl-chart-5, --atbl-chart-6, --atbl-chart-7, --atbl-chart-8, --atbl-chart-9, --atbl-chart-fill, --atbl-chart-other, --atbl-code-keyword, --atbl-code-surface, --atbl-code-text, --atbl-content-width, --atbl-control-compact-height, --atbl-control-disabled-opacity, --atbl-control-gap, --atbl-control-height, --atbl-control-hover-border, --atbl-control-hover-surface, --atbl-control-icon-size, --atbl-control-open-border, --atbl-control-open-surface, --atbl-control-padding-block, --atbl-control-padding-inline, --atbl-control-pressed-surface, --atbl-control-selected-surface, --atbl-control-selected-text, --atbl-control-text-size, --atbl-cursor-action, --atbl-cursor-busy, --atbl-cursor-disabled, --atbl-cursor-help, --atbl-danger, --atbl-danger-subtle, --atbl-dropdown-item-gap, --atbl-dropdown-item-padding-block, --atbl-dropdown-item-padding-inline, --atbl-dropdown-padding, --atbl-duration-fast, --atbl-duration-normal, --atbl-duration-slow, --atbl-ease-enter, --atbl-ease-standard, --atbl-focus-color, --atbl-focus-outline, --atbl-focus-ring-inset, --atbl-focus-ring-offset, --atbl-font, --atbl-font-heading, --atbl-layout-gap, --atbl-mono-font, --atbl-muted, --atbl-negative, --atbl-on-accent, --atbl-positive, --atbl-radius-control, --atbl-radius-overlay, --atbl-radius-surface, --atbl-shadow-control, --atbl-shadow-overlay, --atbl-shadow-surface, --atbl-space-lg, --atbl-space-md, --atbl-space-sm, --atbl-space-xl, --atbl-space-xs, --atbl-subtle, --atbl-surface, --atbl-surface-padding, --atbl-text, --atbl-text-measure, --atbl-type-body-leading, --atbl-type-body-size, --atbl-type-emphasis-weight, --atbl-type-heading-leading, --atbl-type-heading-weight, --atbl-type-label-leading, --atbl-type-label-size, --atbl-type-label-weight, --atbl-type-match-weight, --atbl-type-meta-size, --atbl-type-meta-weight, --atbl-type-metric-leading, --atbl-type-metric-size, --atbl-type-page-size, --atbl-type-section-size, --atbl-type-widget-size, --atbl-warning}?: string | number
DataAppStyle.…: plus props inherited from csstype
DataAppStyleHooks (type, @altertable/data-app-react, @altertable/data-app-react/ui)
DataAppStyleHooks.data-atbl-focus?: 'group' | 'inset' | 'ring'
DataAppStyleHooks.data-atbl-control?: 'action' | 'default' | 'help' | 'text'
DataAppStylesOptions (type, @altertable/data-app-react)
DataAppStylesOptions.document?: Document — Defaults to the current browser document.
DataAppStylesOptions.nonce?: string — Nonce permitted by the document's style-src CSP.
DataAppStyleToken (type, @altertable/data-app-react, @altertable/data-app-react/ui): = '--atbl-accent' | '--atbl-annotation-accent' | '--atbl-annotation-accent-hover' | '--atbl-annotation-highlight' | '--atbl-annotation-on-accent' | '--atbl-backdrop' | '--atbl-background' | '--atbl-border' | '--atbl-chart-1' | '--atbl-chart-10' | '--atbl-chart-2' | '--atbl-chart-3' | '--atbl-chart-4' | '--atbl-chart-5' | '--atbl-chart-6' | '--atbl-chart-7' | '--atbl-chart-8' | '--atbl-chart-9' | '--atbl-chart-fill' | '--atbl-chart-other' | '--atbl-code-keyword' | '--atbl-code-surface' | '--atbl-code-text' | '--atbl-content-width' | '--atbl-control-compact-height' | '--atbl-control-disabled-opacity' | '--atbl-control-gap' | '--atbl-control-height' | '--atbl-control-hover-border' | '--atbl-control-hover-surface' | '--atbl-control-icon-size' | '--atbl-control-open-border' | '--atbl-control-open-surface' | '--atbl-control-padding-block' | '--atbl-control-padding-inline' | '--atbl-control-pressed-surface' | '--atbl-control-selected-surface' | '--atbl-control-selected-text' | '--atbl-control-text-size' | '--atbl-cursor-action' | '--atbl-cursor-busy' | '--atbl-cursor-disabled' | '--atbl-cursor-help' | '--atbl-danger' | '--atbl-danger-subtle' | '--atbl-dropdown-item-gap' | '--atbl-dropdown-item-padding-block' | '--atbl-dropdown-item-padding-inline' | '--atbl-dropdown-padding' | '--atbl-duration-fast' | '--atbl-duration-normal' | '--atbl-duration-slow' | '--atbl-ease-enter' | '--atbl-ease-standard' | '--atbl-focus-color' | '--atbl-focus-outline' | '--atbl-focus-ring-inset' | '--atbl-focus-ring-offset' | '--atbl-font' | '--atbl-font-heading' | '--atbl-layout-gap' | '--atbl-mono-font' | '--atbl-muted' | '--atbl-negative' | '--atbl-on-accent' | '--atbl-positive' | '--atbl-radius-control' | '--atbl-radius-overlay' | '--atbl-radius-surface' | '--atbl-shadow-control' | '--atbl-shadow-overlay' | '--atbl-shadow-surface' | '--atbl-space-lg' | '--atbl-space-md' | '--atbl-space-sm' | '--atbl-space-xl' | '--atbl-space-xs' | '--atbl-subtle' | '--atbl-surface' | '--atbl-surface-padding' | '--atbl-text' | '--atbl-text-measure' | '--atbl-type-body-leading' | '--atbl-type-body-size' | '--atbl-type-emphasis-weight' | '--atbl-type-heading-leading' | '--atbl-type-heading-weight' | '--atbl-type-label-leading' | '--atbl-type-label-size' | '--atbl-type-label-weight' | '--atbl-type-match-weight' | '--atbl-type-meta-size' | '--atbl-type-meta-weight' | '--atbl-type-metric-leading' | '--atbl-type-metric-size' | '--atbl-type-page-size' | '--atbl-type-section-size' | '--atbl-type-widget-size' | '--atbl-warning'
DataAppView (type, @altertable/data-app-react): <Data, Input> — A declared data or time view that `<DataApp>` can run and describe.
DataAppView.scope: (snapshot: DisplayedSnapshot<Data, Input>) => string
DataClient (type, @altertable/data-app/client): <Operations> = props listed as createDataHooks.client.*
DataClientOptions (type, @altertable/data-app/client): <Operations> = props listed as createDataClient.options.* — Execute declared operations in the browser against registered query IDs.
DataContext (type, @altertable/data-app-react)
DataContext.description: ReactNode
DataContext.glossary: Record<string, GlossaryEntry>
DataContext.identifiers?: Readonly<Record<string, DataIdentifierDefinition>>
DataContext.queryNames?: Readonly<Record<string, string>>
DataIdentifierDefinition (type, @altertable/data-app-react)
DataIdentifierDefinition.kind: 'column' [variant 1 of 2]
DataIdentifierDefinition.tableId: `tables.${string}` [variant 1 of 2]
DataIdentifierDefinition.table: TableIdentifier [variant 1 of 2]
DataIdentifierDefinition.name: string
DataIdentifierDefinition.kind: 'table' [variant 2 of 2]
DataIdentifierDefinition.catalog: string [variant 2 of 2]
DataIdentifierDefinition.schema: string [variant 2 of 2]
DataOperation (type, @altertable/data-app/contract): <Input, Output> — The input parser runs in the browser. Browser validation does not replace backend authorization or query limits.
DataOperation.filters?: Readonly<FilterCollection> — The app filters the operation reads; its input has one field per filter.
DataOperation.input: (value: unknown) => Input
DataOperation.run: (context: OperationContext, input: Input) => Promise<Output>
DataOperation.checks: readonly [Input, ...Input[]]
DataOperation.queries?: Readonly<Record<string, { readonly statement: string; }>> — The queries `run` may execute by ID. Their statements are disclosed as evidence.
DataOperation.policy: { maxQueryRows: number; maxDurationMs: number; maxResponseBytes?: number | undefined; }
DataReading (type, @altertable/data-app-react/ui): <Value>
DataReading.loading: true [variant 1 of 2]
DataReading.loading: false [variant 2 of 2]
DataReading.value: Value [variant 2 of 2]
DataResponse (type, @altertable/data-app/client): <Output, Input> — Parsed operation data and query evidence.
DataResponse.data: Output
DataResponse.requestId: string
DataResponse.queriedAt: string — When the data was read from the lakehouse: the oldest cached result's time, or when the operation finished.
DataResponse.queryIds: string[]
DataResponse.queries?: DisclosedQuery[]
DataResponse.input: Input — The exact browser input that produced this response.
DataSection (component, @altertable/data-app-react): <Data, Input>(props: DataSectionProps<Data, Input>) — Sections of views that `<DataApp>` runs share its results; every other section requests its own view once it nears the viewport.
DataSection.content: ViewContent<Data, Input>
DataSection.emptyFallback?: EmptyContent
DataSection.error?: { title: ReactNode; description?: ReactNode; onRetry?: (() => void) | undefined; }
DataSection.label?: string
DataSection.…: plus props inherited from React
DataSectionProps (type, @altertable/data-app-react): <Data, Input> = props listed as DataSection.*
Dataset (class, @altertable/data-app-react): <Data, Input, Row>
Dataset.evidence: WidgetEvidence
Dataset.actions: <const Actions extends Record<string, ActionDeclaration<Row, Input>>>(build: (action: ActionBuilder<Row, Input>) => Actions, options?: { primary?: (keyof Actions & string) | undefined; } | undefined) => ExplorationActions<...>
Dataset.read: <Source extends ViewSource<Data, Input>>(source: Source) => SourceReading<Source, readonly Row[]>
Dataset.assertSource: (source: object) => void
Dataset.name: string
DatasetColumn (type, @altertable/data-app-react): <Row> — Keys supply IDs; accessors supply raw CSV values. Formats affect display only. A column named after a row field reads that field; set `value` for computed columns.
DatasetColumn.label?: string
DatasetColumn.glossaryId?: string — The glossary entry that defines the column: its header shows the definition.
DatasetColumn.filter?: string — The filter this column's values narrow. In the widget's Explore panel, people drill into a row by it. A date filter takes the calendar day, such as `2026-03-09`.
DatasetColumn.priority?: 'low' — A `low` column hides first when the table is narrow; its header menu shows it again.
DatasetColumn.search?: boolean — The view's search reads this column, so its cells mark the search's terms. Without any such column, every column marks them.
DatasetColumn.cell?: ((row: Row, cell: TableCellState) => ReactNode) — Draws the cell in place of the formatted value, such as a link or an icon. Mark the search's terms in text it draws with `cell.mark`. Copies, CSV, sorting, and filters keep the value.
DatasetColumn.value: (row: Row) => CsvCell [variant 1 of 4]
DatasetColumn.format?: CategoryFormat [variant 1 of 4] — `{ kind: 'category' }` marks each value in its chart color.
DatasetColumn.value: (row: Row) => number | null | undefined [variant 2 of 4]
DatasetColumn.format: MetricFormat [variant 2 of 4]
DatasetColumn.bar?: boolean [variant 2 of 4] — Draws each value as a bar behind it, against the column's largest value.
DatasetColumn.total?: 'average' | 'sum' [variant 2 of 4] — Adds the column's sum or average over every row that matches the search and filters, across pages, to a footer row.
DatasetColumn.previous?: ((row: Row) => number | null | undefined) [variant 2 of 4] — The value in the comparison period, to show the change beside each value.
DatasetColumn.favorableDirection?: 'down' | 'up' [variant 2 of 4] — Which way the change is good news; without it, changes stay neutral.
DatasetColumn.value: (row: Row) => string | number | null | undefined [variant 3 of 4]
DatasetColumn.format: { kind: 'dateTime'; } & DateFormatOptions & { timeZone?: string | undefined; precision?: 'minute' | 'second' | undefined; } [variant 3 of 4]
DatasetColumn.value: (row: Row) => string | null | undefined [variant 4 of 4]
DatasetColumn.format: { kind: 'date'; } & DateFormatOptions [variant 4 of 4]
DatasetDefinition (type, @altertable/data-app-react): <Data, Input, Row> — Authoring references are registered by the owning view.
DatasetDefinition.name: string
DatasetDefinition.select?: ((data: Data, input: Input) => readonly Row[]) — Rows to bind. Omit when the operation returns the rows themselves.
DatasetDefinition.columns: Record<string, DatasetColumn<NoInfer<Row>> | DatasetFieldColumn<NoInfer<Row>>>
DatasetDefinition.rowKey: (row: NoInfer<Row>) => string | number
DatasetDefinition.evidence: EvidenceDeclaration
DatasetDefinition.emptyFallback?: EmptyContent
DataStateProps (type, @altertable/data-app-react/ui): Every visualization's loading and empty states.
DataStateProps.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
DataStateProps.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
DataTable (component, @altertable/data-app-react/ui): (props: DataTableProps) — Scrollable native table. Mark quantitative th/td cells with data-type="number"; the runtime aligns them to the end and uses tabular digits.
DataTable.searchable?: DataTableSearch
DataTable.…: plus props inherited from React
DataTableEmptyRow (component, @altertable/data-app-react/ui): (props: DataTableEmptyRowProps)
DataTableEmptyRow.title: ReactNode
DataTableEmptyRow.description?: ReactNode
DataTableEmptyRow.action?: ReactNode — A relevant recovery action; omit when there is nothing the user can change.
DataTableEmptyRow.colSpan: number
DataTableEmptyRowProps (type, @altertable/data-app-react/ui): = props listed as DataTableEmptyRow.*
DataTableProps (type, @altertable/data-app-react/ui): = props listed as DataTable.*
DataTableSearch (type, @altertable/data-app-react/ui)
DataTableSearch.label: string
DataTableSearch.value: string
DataTableSearch.onChange: (value: string) => void
DataTableSearch.placeholder?: string
DataTableSearch.resetValue?: string
DataTableSearch.inputProps?: Omit<DetailedHTMLProps<InputHTMLAttributes<HTMLInputElement>, HTMLInputElement>, 'children' | 'type' | 'value'>
DataTableSearch.itemCount: number — Number of available records before filtering or a display limit.
DataTableShare (component, @altertable/data-app-react/ui): (props: DataTableShareProps) — Accepts a fraction of the stated whole, using `formatPercent` semantics. A finite value outside 0 to 1 shows as the nearer end.
DataTableShare.value: number
DataTableShareProps (type, @altertable/data-app-react/ui): = props listed as DataTableShare.*
DataTableTimestamp (component, @altertable/data-app-react/ui): (props: DataTableTimestampProps)
DataTableTimestamp.value: string | number | Date
DataTableTimestamp.children?: ReactNode
DataTableTimestamp.timeZone?: string
DataTableTimestamp.locale?: string
DataTableTimestamp.precision?: 'minute' | 'second'
DataTableTimestampProps (type, @altertable/data-app-react/ui): = props listed as DataTableTimestamp.*
DataValue (component, @altertable/data-app-react): <Data, Input, Row>(props: DataValueProps<Data, Input, Row>)
DataValue.loadingFallback?: ReactNode
DataValue.scope: DataReading<string> [variant 1 of 3]
DataValue.children?: ((scope: string) => ReactNode) [variant 1 of 3]
DataValue.metric: Metric<Data, Input> [variant 2 of 3]
DataValue.source: ViewSource<NoInfer<Data>, NoInfer<Input>> [variants 2, 3 of 3]
DataValue.children?: ((values: MetricValues) => ReactNode) [variant 2 of 3]
DataValue.dataset: Dataset<Data, Input, Row> [variant 3 of 3]
DataValue.children: (rows: readonly Row[]) => ReactNode [variant 3 of 3]
DataValue.…: plus props inherited from React
DataValueProps (type, @altertable/data-app-react): <Data, Input, Row> = props listed as DataValue.*
DataWidget (component, @altertable/data-app-react/ui): <Data>(props: DataWidgetProps<Data>)
DataWidget.title: ReactNode
DataWidget.headingLevel?: 2 | 3 | 4 | 5 | 6 — Document outline level. The widget title keeps the shared widget-heading appearance.
DataWidget.annotationId?: string — Unique stable target for persisted feedback; overrides automatic evidence identity.
DataWidget.count?: number — Result count beside the heading. Derive from the displayed result; zero is visible.
DataWidget.description?: ReactNode — What the widget shows. It opens from the widget's menu, or stays under the title of a widget without `evidence`, which has no menu.
DataWidget.evidence?: WidgetEvidence [variant 1 of 2]
DataWidget.records?: InspectionRecords — Lazy detail records rendered as the first inspection tab.
DataWidget.action?: ReactNode
DataWidget.status?: WidgetStatus — Reserved feedback slot; retain displayed content while refreshing or after failure.
DataWidget.footer?: ReactNode
DataWidget.bodyPadding?: 'flush' | 'inset'
DataWidget.emptyFallback?: EmptyContent
DataWidget.children: ReactNode [variant 1 of 2]
DataWidget.evidence: (WidgetEvidence | undefined) & WidgetEvidence [variant 2 of 2]
DataWidget.reading: DataReading<Data> [variant 2 of 2]
DataWidget.isEmpty: (data: Data) => boolean [variant 2 of 2]
DataWidget.skeleton?: SkeletonContent [variant 2 of 2]
DataWidget.children: (data: Data) => ReactNode [variant 2 of 2]
DataWidget.…: plus props inherited from React
DataWidgetProps (type, @altertable/data-app-react/ui): <Data> = props listed as DataWidget.* — Owns loading, empty content, actions, and inspection. Page and sheet mount the same body and footer; hold interactive child state above the widget to share it across mounts.
DateDisplay (component, @altertable/data-app-react, @altertable/data-app-react/ui): (props: DateDisplayProps) — Readable dates with exact-time disclosure for instants; invalid or ambiguous values render as missing.
DateDisplay.value: string | number | Date | null | undefined
DateDisplay.format?: DateFormat — Calendar dates stay dates; instants require a Date, epoch milliseconds, or an offset-bearing ISO string.
DateDisplay.children?: ReactNode — Drawn in place of the formatted date, such as that date with a search's marks; the exact-time disclosure stays.
DateDisplay.…: plus props inherited from React
DateDisplayProps (type, @altertable/data-app-react, @altertable/data-app-react/ui): = props listed as DateDisplay.*
DateFormat (type, @altertable/data-app/format)
DateFormat.kind: 'date' [variant 1 of 2]
DateFormat.locale?: string
DateFormat.missing?: string
DateFormat.kind: 'dateTime' [variant 2 of 2]
DateFormat.timeZone?: string [variant 2 of 2]
DateFormat.precision?: 'minute' | 'second' [variant 2 of 2]
DateFormatOptions (type, @altertable/data-app/format): Formatting for calendar dates and instants without implicit time-zone parsing.
DateFormatOptions.locale?: string
DateFormatOptions.missing?: string
dateTimeFormat (function, @altertable/data-app/format): (locale: string | undefined, options?: Intl.DateTimeFormatOptions): DateTimeFormat — A shared `Intl.DateTimeFormat`; throws like the constructor for invalid options.
dateTimeFormat.options.…: plus props inherited from built-in
dateTimeFormat().format: (date?: Date | number): string; (date?: FormattableTemporalObject | Date | number): string
dateTimeFormat().resolvedOptions: (): ResolvedDateTimeFormatOptions
dateTimeFormat().formatToParts: (date?: Date | number): DateTimeFormatPart[]; (date?: FormattableTemporalObject | Date | number): DateTimeFormatPart[]
dateTimeFormat().formatRange: (startDate: Date | number | bigint, endDate: Date | number | bigint): string; (startDate: FormattableTemporalObject | Date | number, endDate: FormattableTemporalObject | Date | number): string
dateTimeFormat().formatRangeToParts: (startDate: Date | number | bigint, endDate: Date | number | bigint): DateTimeRangeFormatPart[]; (startDate: FormattableTemporalObject | Date | number, endDate: FormattableTemporalObject | Date | number): DateTimeRangeFormatPart[]
DateTimeFormatOptions (type, @altertable/data-app/format)
DateTimeFormatOptions.locale?: string
DateTimeFormatOptions.missing?: string
DateTimeFormatOptions.timeZone?: string
DateTimeFormatOptions.precision?: 'minute' | 'second'
DateTimeRange (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract, @altertable/data-app/format): = props listed as dateTimeRangeSql.range.*
DateTimeRangeComparison (type, @altertable/data-app/contract, @altertable/data-app-react/ui): = 'off' | 'on' — Offer the previous-period comparison, with its toggle starting off or on.
dateTimeRangeFilter (function, @altertable/data-app/contract, @altertable/data-app-react/ui): <Comparison extends DateTimeRangeComparison | undefined = undefined>(options: DateTimeRangeFilterOptions<Comparison>): DateTimeRangeFilter<undefined extends Comparison ? false : true> — One declaration drives the picker, URL state, and the input of operations that list it. Operations receive resolved bounds and the original selection: `from` inclusive, `to` exclusive.
dateTimeRangeFilter.options.key: string
dateTimeRangeFilter.options.label?: string
dateTimeRangeFilter.options.defaultValue: string | DateTimeRange — Range text such as "7d" stays relative; `{ from, to }` is absolute.
dateTimeRangeFilter.options.timeZone?: string — Reporting zone for relative ranges, calendar days, and labels. Defaults to UTC.
dateTimeRangeFilter.options.maxRangeDays?: number — Longest selectable range.
dateTimeRangeFilter.options.minDate?: string — First date with data, as YYYY-MM-DD.
dateTimeRangeFilter.options.maxDate?: string | (() => string) — Last date with data, as YYYY-MM-DD.
dateTimeRangeFilter.options.completeDays?: boolean — End coverage yesterday, for sources that load whole days.
dateTimeRangeFilter.options.comparison?: Comparison — Offer the previous-period comparison. Omit for none.
dateTimeRangeFilter.options.presets?: readonly DateTimeRangePresetEntry[] — Suggestions in display order: range text, labeled presets, or groups with a heading. Omit for defaults; [] retains calendar and text entry.
dateTimeRangeFilter.options.history?: HistoryMode
dateTimeRangeFilter.options.presentation?: FilterPresentation
DateTimeRangeFilter (type, @altertable/data-app/contract, @altertable/data-app-react/ui): <Comparable>
DateTimeRangeFilter.kind: 'dateTimeRange'
DateTimeRangeFilter.label?: string
DateTimeRangeFilter.presentation?: (FilterPresentation & { group?: 'display' | 'scope' | undefined; }) — Display options (`displayChoice()`) change how results are shown, not which data is included.
DateTimeRangeFilter.urlKeys: readonly string[]
DateTimeRangeFilter.defaultValue: DateTimeRangeSelection
DateTimeRangeFilter.clearValue?: DateTimeRangeSelection — Unrestricted value, when this filter can be cleared.
DateTimeRangeFilter.describe?: ((value: DateTimeRangeSelection) => string)
DateTimeRangeFilter.history: HistoryMode
DateTimeRangeFilter.read: (params: URLSearchParams) => DateTimeRangeSelection
DateTimeRangeFilter.write: (value: DateTimeRangeSelection) => Record<string, string | null>
DateTimeRangeFilter.valid: (value: unknown) => value is DateTimeRangeSelection — Narrow an untrusted value, such as a URL, host, or request field, to this filter's value.
DateTimeRangeFilter.same: (left: DateTimeRangeSelection, right: DateTimeRangeSelection) => boolean
DateTimeRangeFilter.comparable: Comparable — Whether readers can turn on the previous-period comparison.
DateTimeRangeFilter.policy: DateTimeRangePolicy
DateTimeRangeFilter.maxRangeDays?: number
DateTimeRangeFilter.presets?: readonly DateTimeRangePresetEntry[]
DateTimeRangeFilter.request: (selection: DateTimeRangeSelection, now?: Date | undefined) => DateTimeRangeRequest — Resolve a selection against one reference time.
DateTimeRangeFilter.parseInput: (value: unknown) => DateTimeRangeInput — Validate untrusted input against coverage and return what the operation receives.
DateTimeRangeFilter.previous: (selection: DateTimeRangeSelection) => ResolvedDateTimeRange | null
DateTimeRangeFilterOptions (type, @altertable/data-app/contract, @altertable/data-app-react/ui): <Comparison> = props listed as dateTimeRangeFilter.options.*
DateTimeRangeInput (type, @altertable/data-app/contract): = props listed as queryDateTimeRangeParams.input.* — What an operation receives for a date filter: resolved bounds, `from` inclusive and `to` exclusive, and an earlier window of equal length while the comparison is on.
DateTimeRangeParseFailureReason (type, @altertable/data-app/format): = 'ambiguous' | 'empty' | 'invalid-range' | 'unrecognized'
DateTimeRangeParserOptions (type, @altertable/data-app/format)
DateTimeRangeParserOptions.now?: Date — UTC-encoded reference fields for omitted dates/years. Defaults to the current UTC date/time.
DateTimeRangePicker (component, @altertable/data-app-react, @altertable/data-app-react/ui): (props: DateTimeRangePickerProps) — A datetime picker with presets, natural-language input, and a calendar. Presets apply immediately.
DateTimeRangePicker.value: DateTimeRange | null
DateTimeRangePicker.onChange: (value: DateTimeRange, live?: boolean | undefined) => void — Commits a selection; the optional second argument indicates host-owned Live mode.
DateTimeRangePicker.liveOption?: { dateTimeRange: DateTimeRange; isLive: boolean; } — Adds a Live preset using dateTimeRange; isLive reflects the applied mode. The host owns refresh scheduling.
DateTimeRangePicker.className?: string
DateTimeRangePicker.placeholder?: string
DateTimeRangePicker.label?: string
DateTimeRangePicker.labelPlacement?: ControlLabelPlacement
DateTimeRangePicker.maxRangeDays?: number — Client limit for determinate durations; validate timezone-dependent ranges on the backend.
DateTimeRangePicker.policy?: DateTimeRangePolicy — Shared reporting policy; generated controls inherit it from their filter.
DateTimeRangePicker.presets?: readonly DateTimeRangePresetEntry[] — Suggestions in display order: range text such as "7d", labeled presets, or groups with a heading. Omit for defaults; [] retains calendar and text entry.
DateTimeRangePicker.disabled?: boolean
DateTimeRangePicker.isDefault?: boolean
DateTimeRangePicker.onReset?: (() => void)
DateTimeRangePicker.calendarFooter?: ReactNode — Content below the calendar's actions, such as a note about data coverage.
DateTimeRangePicker.comparison?: { enabled: boolean; baseline?: 'previous' | 'week' | undefined; range: DateTimeRange | null; onChange: (enabled: boolean) => void; } — Optional controlled comparison with an earlier equal-length interval.
DateTimeRangePickerProps (type, @altertable/data-app-react, @altertable/data-app-react/ui): = props listed as DateTimeRangePicker.*
DateTimeRangePolicy (type, @altertable/data-app/contract): A date filter's coverage, duration limit, and reporting time zone. Parsing preserves relative values.
DateTimeRangePolicy.timeZone: string
DateTimeRangePolicy.bounds: (now?: Date | undefined) => { minDate: string | undefined; maxDate: string; maxRangeDays: number | undefined; timeZone: string; }
DateTimeRangePolicy.parse: (value: unknown, now?: Date | undefined) => DateTimeRange — Validate coverage and duration while preserving symbolic relative bounds.
DateTimeRangePolicy.resolve: (value: unknown, now?: Date | undefined) => ResolvedDateTimeRange — Resolve to UTC-rebased bounds using reporting-zone wall-clock fields, then validate policy.
DateTimeRangePolicy.comparison: (value: unknown, now?: Date | undefined, base?: DateTimeRangeBaseline | undefined) => ResolvedDateTimeRange | null — Return the comparison window, or null when source coverage excludes it.
DateTimeRangePolicy.endAtNow: (range: ResolvedDateTimeRange, now?: Date | undefined) => ResolvedDateTimeRange — End a resolved range at the reference time when it runs past it.
DateTimeRangePolicy.request: (value: unknown, compare?: DateTimeRangeBaseline | undefined, now?: Date | undefined) => DateTimeRangeInput — Resolve both periods against one reference instant, ending the range at now.
DateTimeRangePreset (type, @altertable/data-app/contract, @altertable/data-app-react/ui): A picker suggestion. Text ranges use the same natural-language parser as typed input.
DateTimeRangePreset.label: string — Menu label, also shown when this preset matches the selected range.
DateTimeRangePreset.range: string | DateTimeRange
DateTimeRangePreset.shortcut?: string — Compact badge. Omit to derive it from the range, such as "15m", "mtd", or "5d".
DateTimeRangePresetEntry (type, @altertable/data-app/contract, @altertable/data-app-react/ui): = string | DateTimeRangePreset | DateTimeRangePresetGroup — Range text such as "7d" names itself; use a preset for a custom label, or a group for a heading.
DateTimeRangePresetGroup (type, @altertable/data-app/contract, @altertable/data-app-react/ui): Presets under a heading, such as the busiest days found in the data.
DateTimeRangePresetGroup.label: string
DateTimeRangePresetGroup.presets: readonly (string | DateTimeRangePreset)[]
dateTimeRangePresets (const, @altertable/data-app/contract, @altertable/data-app-react/ui): Monitoring offers minute/hour windows; analytics offers longer periods and to-date windows. Spread either menu to add custom presets.
dateTimeRangePresets.monitoring: readonly DateTimeRangePreset[]
dateTimeRangePresets.analytics: readonly DateTimeRangePreset[]
DateTimeRangeSelection (type, @altertable/data-app/contract, @altertable/data-app-react/ui): The picker's URL state: the selected range, relative or absolute, and the comparison toggle.
DateTimeRangeSelection.range: DateTimeRange
DateTimeRangeSelection.comparison?: 'previous' | 'week' — Compare with the range right before, or with the same days a week before.
dateTimeRangeSql (function, @altertable/data-app/contract): (range: DateTimeRange, parameter?: string): { from: string; to: string; params: Record<string, string>; } — DuckDB timestamp expressions using the query session's timezone for relative anchors. Absolute fields remain UTC-rebased TIMESTAMP values. Start is inclusive, end exclusive.
dateTimeRangeSql.range.from?: AbsoluteOrRelativeDateTime | null — Inclusive start; null or omitted means unbounded.
dateTimeRangeSql.range.to?: AbsoluteOrRelativeDateTime | null — Exclusive end; null or omitted means now.
DateTimeTooltip (component, @altertable/data-app-react): (props: DateTimeTooltipProps) — Exact-time disclosure uses the same reporting zone and locale as other date displays.
DateTimeTooltip.date: Date
DateTimeTooltip.timeZone?: string
DateTimeTooltip.locale?: string
DateTimeTooltip.children?: ReactNode — Visible trigger content, which names the trigger. Defaults to the exact date and time.
DateTimeTooltip.placement?: Placement
DateTimeTooltip.portalRoot?: RefObject<HTMLElement | null>
DateTimeTooltip.triggerProps?: HelpPopoverTriggerProps
DateTimeTooltip.panelProps?: HelpPopoverPanelProps
DateTimeTooltip.open?: boolean
DateTimeTooltip.onOpenChange?: ((open: boolean) => void)
DateTimeTooltipProps (type, @altertable/data-app-react): = props listed as DateTimeTooltip.*
defineDataApp (function, @altertable/data-app, @altertable/data-app/config): <const Queries extends QueryDefinitions>(config: DataAppConfig<Queries> & { queries: CheckedQueries<Queries>; }): DataAppDefinition<Queries> — Define the app's query source of truth while preserving exact query and parameter names. Use `dataApp.defineOperation()` to bind operations to these queries.
defineDataApp.config.title: string
defineDataApp.config.scope: { organization: string; environment: string; } — Display labels; scope does not grant data access.
defineDataApp.config.description: string — Explain what the app helps readers explore.
defineDataApp.config.appearance?: AppearanceOptions — Omit to use the standard appearance.
defineDataApp.config.dateFormatting?: { locale?: string | undefined; timeZone?: string | undefined; } — Shared date display defaults. Reporting views and individual fields may override the time zone.
defineDataApp.config.queries: Queries & CheckedRegistry<Queries> — Named SQL queries. Every query needs `params`; use `{}` when the SQL has none.
defineDataIdentifiers (function, @altertable/data-app-react): <const Tables extends Record<string, TableIdentifier>, const Columns extends Record<string, ColumnIdentifier<Extract<keyof Tables, string>>>>(options: {…}): { definitions: Readonly<Record<IdentifierId<Tables, Columns>, DataIdentifierDefinition>>; DataIdentifier: ({ id, display }: { ...; }) => Eleme… — Register exact source names once; returned JSX IDs are checked against this registry.
defineDataIdentifiers.options.tables: Tables
defineDataIdentifiers.options.columns: Columns
DefinedOperation (type, @altertable/data-app/contract): <Input, Output, Queries, Filters>
DefinedOperation.input: (value: unknown) => Input
DefinedOperation.run: (context: OperationContext, input: Input) => Promise<Output>
DefinedOperation.checks: readonly [Input, ...Input[]]
DefinedOperation.queries?: Readonly<Record<string, { readonly statement: string; }>> — The queries `run` may execute by ID. Their statements are disclosed as evidence.
DefinedOperation.policy: { maxQueryRows: number; maxDurationMs: number; maxResponseBytes?: number | undefined; }
DefinedOperation.queryNames: { readonly [Name in keyof Queries & string]: Name; }
DefinedOperation.filters?: FilterCollection
defineOperation (function, @altertable/data-app/contract): <Input, Output, const Queries extends QueryDefinitions, const Filters extends FilterCollection = {}>(operation: InputOperationDefinition<Input, Output, Queries, Filters> & { queries: CheckedQueries<Queries>; }): DefinedOperation<WithFilterInput<Filters, Input>, Output, Queries, keyof Filters extend…; <const Queries extends QueryDefinitions, const Filters extends FilterCollection = {}, Output = unknown>(operation: FilterOperationDefinition<Filters, Output, Queries> & { queries: CheckedQueries<Queries>; }): DefinedOperation<FilterInput<Filters>, Output, Queries, Filters>
defineOperation.operation.filters?: CheckedOperationFilters<Filters> — Filters the operation reads beside its own input; they are parsed for it.
defineOperation.operation.input: (value: unknown) => Input — Parses the operation's own fields, without the filters.
defineOperation.operation.checks: readonly [Input, ...Input[]] — Representative valid own inputs; each must pass `input`.
defineOperation.operation.policy: OperationPolicy
defineOperation.operation.run: OperationRun<WithFilterInput<Filters, Input>, Output, Queries>
defineOperation.operation.queries: CheckedQueries<Queries>
defineOperation.operation.filters?: CheckedOperationFilters<Filters> — The filters `run` reads. Omit for an operation without inputs.
defineOperation.operation.run: OperationRun<FilterInput<Filters>, Output, Queries>
defineQueryNames (function, @altertable/data-app/contract): <const Names extends Record<string, string>>(names: Names): Names
DetailAction (type, @altertable/data-app-react): <Row, Input, DestinationInput, Own> — A detail interaction: the destination and the fields a row supplies.
DetailAction.label: string
DetailAction.when?: ((row: Row) => boolean)
DetailAction.target: DetailView<any, DestinationInput, Own>
DetailAction.input: (row: Row, displayedInput: Input) => Own & Partial<DestinationInput> — The destination's own fields, such as the clicked record, and any filter it narrows; its other filters carry over from the displayed scope.
DetailContent (class, @altertable/data-app-react): <Data, Input> — A destination’s rendered body. Pass these to DataApp.details.
DetailContent.target: DetailView<Data, Input, any>
DetailContent.render: (state: DataContentState<Data, Input>) => ReactNode
DetailView (class, @altertable/data-app-react): <Data, Input, Own> — A typed, query-backed destination. Interactions supply its own fields (`Own`); the filters its operation reads carry over from the displayed scope.
DetailView.definition: { id: string; title: ReactNode; parseInput: (input: unknown) => Input; describeInput?: ((input: Input) => string) | undefined; } & ViewEmptiness<Data> & Required<...> & { ...; }
DetailView.useResult: (input: Input) => ViewResult<Data, Input>
DetailView.ownInput?: Own
DetailView.content: (render: (state: DataContentState<Data, Input>) => ReactNode) => DetailContent<Data, Input> — Render like view content: displayed data, its input, and the derived scope.
DetailViewDefinition (type, @altertable/data-app-react): <Data, Input>
DetailViewDefinition.id: string
DetailViewDefinition.title: ReactNode
DetailViewDefinition.parseInput: (input: unknown) => Input — Validates untrusted navigation input before a detail operation can run.
DetailViewDefinition.describeInput?: ((input: Input) => string) — Describe the destination's scope. Defaults to the filters its operation reads; supply it to name the record, such as `orders for Customer 042`.
DetailViewDefinition.isEmpty?: ((data: Data) => boolean) — App-owned semantics: measured zero need not mean an empty result. Default: A result with no rows is empty; any other result never is.
DetailViewDefinition.emptyFallback?: EmptyContent — Inherited by DataSection unless it supplies its own copy.
dimensionFilter (function, @altertable/data-app/contract): <const T extends string>(config: DimensionFilterOptions<T>): DimensionFilter<T>; <const T extends number>(config: DimensionFilterOptions<T>): DimensionFilter<T> — A bounded categorical filter with app-owned fixed options.
dimensionFilter.config.key: string
dimensionFilter.config.label: string
dimensionFilter.config.allowMissing?: boolean
dimensionFilter.config.allowExclusion?: boolean
dimensionFilter.config.history?: HistoryMode
dimensionFilter.config.presentation?: FilterPresentation
dimensionFilter.config.selectionMode: 'single' [variant 1 of 2]
dimensionFilter.config.maxSelected?: 1 [variant 1 of 2]
dimensionFilter.config.valueType: T extends number ? 'number' : 'string'
dimensionFilter.config.defaultValue?: DimensionSelection<NoInfer<T>> — The selection before readers change it, such as paid orders only. Clearing filters still returns to every member. Defaults to `{ kind: 'all' }`.
dimensionFilter.config.options: readonly DimensionOption<T>[]
dimensionFilter.config.selectionMode: 'multiple' [variant 2 of 2]
dimensionFilter.config.maxSelected?: number [variant 2 of 2]
DimensionFilter (type, @altertable/data-app/contract): <T> — A fixed-option dimension retains its distinction from query-backed facets.
DimensionFilter.kind: 'dimension'
DimensionFilter.label: string
DimensionFilter.presentation?: (FilterPresentation & { group?: 'display' | 'scope' | undefined; }) — Display options (`displayChoice()`) change how results are shown, not which data is included.
DimensionFilter.urlKeys: readonly string[]
DimensionFilter.defaultValue: DimensionSelection<T>
DimensionFilter.clearValue?: DimensionSelection<T> — Unrestricted value, when this filter can be cleared.
DimensionFilter.describe: (value: Value): string
DimensionFilter.describe: (selection: DimensionSelection<T>, options?: readonly DimensionOption<T>[]): string
DimensionFilter.history: HistoryMode
DimensionFilter.read: (params: URLSearchParams) => DimensionSelection<T>
DimensionFilter.write: (value: DimensionSelection<T>) => Record<string, string | null>
DimensionFilter.valid: (value: unknown) => value is DimensionSelection<T> — Narrow an untrusted value, such as a URL, host, or request field, to this filter's value.
DimensionFilter.same: (left: DimensionSelection<T>, right: DimensionSelection<T>) => boolean
DimensionFilter.optionsSource: 'fixed'
DimensionFilter.selectionMode: 'multiple' | 'single'
DimensionFilter.valueType: T extends number ? 'number' : 'string'
DimensionFilter.allowMissing: boolean
DimensionFilter.allowExclusion: boolean
DimensionFilter.maxSelected: number
DimensionFilter.options: readonly DimensionOption<T>[]
DimensionFilterOptions (type, @altertable/data-app/contract): <T> = props listed as dimensionFilter.config.*
DimensionMember (type, @altertable/data-app/contract): <T>
DimensionMember.kind: 'value' [variant 1 of 2]
DimensionMember.value: T [variant 1 of 2]
DimensionMember.kind: 'missing' [variant 2 of 2]
DimensionOption (type, @altertable/data-app/contract): <T>
DimensionOption.value: T
DimensionOption.label: string
DimensionOption.count?: number
DimensionPicker (component, @altertable/data-app-react/ui): <T extends DimensionValue>(props: {…}) — Adapts the typed dimension contract to the shared ChoicePicker control.
DimensionPicker.filter: DimensionSelectionFilter<T>
DimensionPicker.labelPlacement?: ControlLabelPlacement
DimensionPicker.value: DimensionSelection<T>
DimensionPicker.onChange: (value: DimensionSelection<T>) => void
DimensionPicker.options?: readonly DimensionOption<T>[]
DimensionPicker.loading?: boolean
DimensionPicker.error?: boolean
DimensionPicker.onOpen?: (() => void) — Runs each time the options open, such as to reload them.
DimensionPicker.onRetry?: (() => void)
dimensionPredicate (function, @altertable/data-app/contract): <T extends DimensionValue, const Columns extends readonly string[]>(column: Columns[number], selection: DimensionSelection<T>, allowedColumns: Columns): string — Central SQL literal encoding for transports without bound parameters. Column is an allowlisted identifier.
dimensionPredicate.selection.kind: 'all' [variant 1 of 2]
dimensionPredicate.selection.kind: 'exclude' | 'include' [variant 2 of 2]
dimensionPredicate.selection.members: readonly DimensionMember<T>[] [variant 2 of 2]
DimensionSelection (type, @altertable/data-app/contract): <T> = props listed as dimensionPredicate.selection.*
DisclosedQuery (type, @altertable/data-app/contract): One registered statement an operation ran, with its parameter values.
DisclosedQuery.name: string
DisclosedQuery.statement: string
DisclosedQuery.params?: QueryParameters
DisclosedQuery.queryId?: string
displayChoice (function, @altertable/data-app/contract): <const Options extends readonly ChoiceOption[]>(options: ChoiceOptions<Options>): AppFilter<Options[number]['id'], 'choice'> & { options: readonly ChoiceOption[]; } & { presentation: { group: 'display'; }; } — One choice that changes how results are shown, such as a chart breakdown or sort order. Clearing filters keeps it; pass `view.breakdown(name)` to render it beside its chart.
displayChoice.options.label?: string
displayChoice.options.key: string
displayChoice.options.history?: HistoryMode
displayChoice.options.presentation?: FilterPresentation
displayChoice.options.defaultValue: NoInfer<Options[number]['id']>
displayChoice.options.options: Options & CheckedChoiceOptions<Options>
divergingColors (function, @altertable/data-app-react/ui): (count: number, options?: DivergingColorsOptions): string[] — Colors for `count` ordered categories either side of a middle, such as survey answers from "Strongly disagree" to "Strongly agree": the low side in `belowColor`, the high side in `color`, weaker towa…
divergingColors.options.color?: string — The color of the strongest category on the high side, such as "Strongly agree". Defaults to the first chart color.
divergingColors.options.belowColor?: string — The color of the strongest category on the low side. Defaults to the fourth chart color.
DivergingColorsOptions (type, @altertable/data-app-react/ui)
DivergingColorsOptions.color?: string — The color of the strongest category on the high side, such as "Strongly agree". Defaults to the first chart color.
DivergingColorsOptions.belowColor?: string — The color of the strongest category on the low side. Defaults to the fourth chart color.
EmptyState (component, @altertable/data-app-react): (props: EmptyStateProps)
EmptyState.title: ReactNode
EmptyState.description?: ReactNode
EmptyState.action?: ReactNode — A relevant recovery action; omit when there is nothing the user can change.
EmptyState.variant?: 'table' | 'visual'
EmptyState.className?: string
EmptyStateProps (type, @altertable/data-app-react): = props listed as EmptyState.*
ExplorationAction (type, @altertable/data-app-react/ui): Deprecated: Return `MenuAction`s: an item's actions are menu actions.
ExplorationAction.id: string
ExplorationAction.label: string
ExplorationAction.onSelect: (trigger?: HTMLElement | SVGElement | undefined) => void
ExplorationAction.primary?: boolean
ExplorationAction.group?: 'clipboard' — Puts the action in its own menu section, after the others.
ExplorationActionControl (component, @altertable/data-app-react/ui): (props: ExplorationActionControlProps) — Presents exploration actions consistently: a sole action is direct, an explicit primary action stays direct, and all available choices remain in the menu.
ExplorationActionControl.actions: readonly (ExplorationAction | MenuAction)[]
ExplorationActionControl.ariaLabel: string — Identifies the item whose actions the control exposes.
ExplorationActionControl.hidePrimary?: boolean — Use when another item-level hit target already exposes the primary action.
ExplorationActionControl.contextOnly?: boolean — Own a context menu without adding a second visible or keyboard trigger.
ExplorationActionControl.indicator?: 'chevron' | 'ellipsis' — Chart labels use a chevron; other action menus use an ellipsis.
ExplorationActionControl.ref?: Ref<HTMLButtonElement> — Shares this menu trigger with an item's context and keyboard actions.
ExplorationActionControl.tabIndex?: -1 — Takes the buttons out of the tab order inside a container that owns focus, such as a table cell.
ExplorationActionControl.className?: string
ExplorationActionControlProps (type, @altertable/data-app-react/ui): = props listed as ExplorationActionControl.*
ExternalLink (component, @altertable/data-app-react): (props: ExternalLinkProps) — Open HTTPS links through the host when embedded, or a native new tab when standalone.
ExternalLink.href: string
ExternalLink.children: ReactNode
ExternalLink.className?: string
ExternalLink.title?: string
ExternalLinkProps (type, @altertable/data-app-react): = props listed as ExternalLink.*
facetFilter (function, @altertable/data-app/contract): <const Operation extends string>(config: FacetFilterOptions<string, Operation> & { valueType: 'string'; }): FacetFilter<string, Operation>; <const Operation extends string>(config: FacetFilterOptions<number, Operation> & { valueType: 'number'; }): FacetFilter<number, Operation> — Options load from `options`, an operation returning `DimensionOption[]`; the client checks that it is registered. Validate selections like any dimension.
facetFilter.config.key: string
facetFilter.config.label: string
facetFilter.config.allowMissing?: boolean
facetFilter.config.allowExclusion?: boolean
facetFilter.config.history?: HistoryMode
facetFilter.config.presentation?: FilterPresentation
facetFilter.config.selectionMode: 'single' [variant 1 of 2]
facetFilter.config.maxSelected?: 1 [variant 1 of 2]
facetFilter.config.valueType: 'string'
facetFilter.config.defaultValue?: DimensionSelection<string> — The selection before readers change it, such as paid orders only. Clearing filters still returns to every member. Defaults to `{ kind: 'all' }`.
facetFilter.config.options: Operation — The registered operation that returns this dimension's options.
facetFilter.config.selectionMode: 'multiple' [variant 2 of 2]
facetFilter.config.maxSelected?: number [variant 2 of 2]
facetFilter.config.valueType: 'number'
facetFilter.config.defaultValue?: DimensionSelection<number> — The selection before readers change it, such as paid orders only. Clearing filters still returns to every member. Defaults to `{ kind: 'all' }`.
FacetFilter (type, @altertable/data-app/contract): <Value, Operation> — A dimension whose options come from an operation. The options follow that operation's own filters, so selecting a period narrows the choices.
FacetFilter.kind: 'dimension'
FacetFilter.label: string
FacetFilter.presentation?: (FilterPresentation & { group?: 'display' | 'scope' | undefined; }) — Display options (`displayChoice()`) change how results are shown, not which data is included.
FacetFilter.urlKeys: readonly string[]
FacetFilter.defaultValue: DimensionSelection<Value>
FacetFilter.clearValue?: DimensionSelection<Value> — Unrestricted value, when this filter can be cleared.
FacetFilter.describe: (value: Value): string
FacetFilter.describe: (selection: DimensionSelection<T>, options?: readonly DimensionOption<T>[]): string
FacetFilter.history: HistoryMode
FacetFilter.read: (params: URLSearchParams) => DimensionSelection<Value>
FacetFilter.write: (value: DimensionSelection<Value>) => Record<string, string | null>
FacetFilter.valid: (value: unknown) => value is DimensionSelection<Value> — Narrow an untrusted value, such as a URL, host, or request field, to this filter's value.
FacetFilter.same: (left: DimensionSelection<Value>, right: DimensionSelection<Value>) => boolean
FacetFilter.optionsSource: 'query'
FacetFilter.selectionMode: 'multiple' | 'single'
FacetFilter.valueType: Value extends number ? 'number' : 'string'
FacetFilter.allowMissing: boolean
FacetFilter.allowExclusion: boolean
FacetFilter.maxSelected: number
FacetFilter.options: readonly DimensionOption<Value>[]
FilterActions (component, @altertable/data-app-react/ui): (props: FilterActionsProps)
FilterActions.onClear?: (() => void)
FilterActions.onApply: () => void [variant 1 of 2]
FilterActions.onCancel: () => void [variant 1 of 2]
FilterActionsProps (type, @altertable/data-app-react/ui): = props listed as FilterActions.*
FilterBar (component, @altertable/data-app-react/ui): (props: FilterBarProps)
FilterBar.…: plus props inherited from React
FilterBarProps (type, @altertable/data-app-react/ui): <HTMLAttributes<HTMLDivElement>, HTMLDivElement>
FilterBarProps.…: plus props inherited from React
FilterCollection (type, @altertable/data-app/contract): = { [x: string]: BooleanFilter | ChoiceFilter<any> | DateTimeRangeFilter | DimensionFilter<any> | FacetFilter<any, string> | MultiChoiceFilter | NumberFilter | SearchFilter | SourceDimensionFilter<...>; }
FilterInput (type, @altertable/data-app/contract): <Filters> = keyof Filters extends never ? Record<string, never> : { [Name in keyof Filters]: FilterInputValue<Filters[Name]>; } — An operation's input: one flat field per declared filter.
FilterOperationDefinition (type, @altertable/data-app/contract): <Filters, Output, Queries> — An operation that reads app filters. Its input has one field per filter, validated by the filters themselves; views derive their filters, scope, and period from it.
FilterOperationDefinition.filters?: CheckedOperationFilters<Filters> — The filters `run` reads. Omit for an operation without inputs.
FilterOperationDefinition.policy: OperationPolicy
FilterOperationDefinition.run: OperationRun<FilterInput<Filters>, Output, Queries>
FilterPresentation (type, @altertable/data-app/contract): Where a filter's or display option's control renders.
FilterPresentation.control?: 'toolbar' | 'widget' — Widget controls render beside their visualization instead of in the toolbar. Scope filters remain available in the Filters sheet and active summaries.
FilterPresentation.prominence?: 'primary' | 'secondary' — Secondary scope controls live in the Filters sheet with compact pickers when active; secondary display options follow primary options. Defaults to primary.
FilterValues (type, @altertable/data-app/contract): <Collection> = { [Key in keyof Collection]: Collection[Key] extends DimensionSelectionFilter<infer Value extends DimensionValue> ? DimensionSelection<...> : ...; }
formatCount (function, @altertable/data-app/format): (value: number | null | undefined, options?: CommonOptions & { compact?: boolean; }): string — Negative counts render as missing. Compact notation is opt-in.
formatCount.options.locale?: string
formatCount.options.missing?: string
formatCount.options.compact?: boolean
formatDate (function, @altertable/data-app/format): (value: string | null | undefined, options?: DateFormatOptions): string — Format an ISO calendar date as a date, never as a browser-local instant.
formatDate.options.locale?: string
formatDate.options.missing?: string
formatDateRange (function, @altertable/data-app/format): (options: {…}, options?: DateFormatOptions): string — Compact, unambiguous calendar dates for labels and request status.
formatDateRange.options.start: string
formatDateRange.options.end: string
formatDateRange.options.locale?: string
formatDateRange.options.missing?: string
formatDateTime (function, @altertable/data-app/format): (value: DateTimeValue, options?: DateTimeFormatOptions): string — Format an instant in an explicit reporting zone. Defaults use UTC and 24-hour minutes.
formatDateTime.options.locale?: string
formatDateTime.options.missing?: string
formatDateTime.options.timeZone?: string
formatDateTime.options.precision?: 'minute' | 'second'
formatDateTimeBound (function, @altertable/data-app/contract): (value: AbsoluteOrRelativeDateTime | null | undefined, fallback?: string): string
formatDateTimeBound.value.anchor: RelativeAnchor [variant 2 of 2]
formatDateTimeBound.value.offset: RelativeOffset[] [variant 2 of 2]
formatDateTimeBound.value.…: plus props inherited from built-in
formatDateTimeRange (function, @altertable/data-app/contract, @altertable/data-app/format): (value: DateTimeRange): string
formatDateTimeRange.value.from?: AbsoluteOrRelativeDateTime | null — Inclusive start; null or omitted means unbounded.
formatDateTimeRange.value.to?: AbsoluteOrRelativeDateTime | null — Exclusive end; null or omitted means now.
formatMetric (function, @altertable/data-app/format): (value: number, format: MetricFormat): string
formatMetric.format.kind: 'count' [variant 1 of 3]
formatMetric.format.compact?: boolean [variants 1, 3 of 3]
formatMetric.format.locale?: string
formatMetric.format.kind: 'ratio' [variant 2 of 3]
formatMetric.format.maximumFractionDigits?: number [variants 2, 3 of 3]
formatMetric.format.signed?: boolean [variant 2 of 3] — Prefixes gains with `+`, for a change rather than a level.
formatMetric.format.kind: 'currency' [variant 3 of 3]
formatMetric.format.currency: string [variant 3 of 3]
formatNumber (function, @altertable/data-app/format): (value: number | null | undefined, options?: CommonOptions & Intl.NumberFormatOptions): string — Missing and non-finite values use the `missing` label; negative zero renders as zero.
formatNumber.options.locale?: string
formatNumber.options.missing?: string
formatNumber.options.…: plus props inherited from built-in
formatPercent (function, @altertable/data-app/format): (ratio: number | null | undefined, options?: CommonOptions & { maximumFractionDigits?: number; signed?: boolean; }): string — Accepts a ratio (0.116), not a percentage (11.6). `signed` prefixes gains with `+`, for a change such as `+2.4%`.
formatPercent.options.locale?: string
formatPercent.options.missing?: string
formatPercent.options.maximumFractionDigits?: number
formatPercent.options.signed?: boolean
formatTime (function, @altertable/data-app/format): (value: DateTimeValue, options?: DateTimeFormatOptions): string — Format an instant's time for intraday chart axes using the same zone and precision policy.
formatTime.options.locale?: string
formatTime.options.missing?: string
formatTime.options.timeZone?: string
formatTime.options.precision?: 'minute' | 'second'
FunnelChart (component, @altertable/data-app-react/ui): <Row>(props: FunnelChartProps<Row>) — Conversion columns with previous-step drop-off, normalized to each series' first step. The hatched portion above each column is what the step lost. Compose inside VisualizationWidget.
FunnelChart.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
FunnelChart.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
FunnelChart.className?: string — A CSS class, for a page with its own styles.
FunnelChart.valueFormat?: ChartValueFormat — How to write the counts. Rates are always percentages.
FunnelChart.unit: ChartUnit — What is counted, such as "users" or `{ one: 'user', other: 'users' }`.
FunnelChart.horizontalGrid?: boolean — Draws horizontal grid lines behind the values.
FunnelChart.steps: readonly FunnelChartStep[] [variant 1 of 2] — Deprecated: Pass `rows` with field names, as every chart takes them.
FunnelChart.series: readonly FunnelChartSeries[] [variant 1 of 2] — Deprecated: Pass `rows` with field names, as every chart takes them.
FunnelChart.ariaLabel: string — Accessible measure and scope description.
FunnelChart.itemActions?: ItemActions<FunnelChartStep> — Actions for a step. A sole action, or the one marked `primary`, runs on press.
FunnelChart.menu?: ((step: FunnelChartStep) => MenuSections) — More entries for a step's menu, after its actions and before copying.
FunnelChart.tooltip?: ((reading: ChartReading<FunnelChartStep>) => ReactNode) — Draws the tooltip for a step; the chart places it. Render `<ChartTooltipContent reading={reading} />` inside to extend it.
FunnelChart.interactiveLegend?: boolean — Deprecated: Ignored: the legend always highlights and hides series.
FunnelChart.id: RowField<Row, string> [variant 2 of 2] — Identifies the step. Steps follow the order in which rows first name them.
FunnelChart.label?: RowField<Row, string> [variant 2 of 2] — The step's name. Defaults to `id`.
FunnelChart.value: RowField<Row, number> [variant 2 of 2] — How many reached the step, as a count rather than a rate.
FunnelChart.group?: RowField<Row, string> [variant 2 of 2] — The population the row counts, such as a plan or country. Each group draws its own columns. Without it, the rows make one funnel.
FunnelChart.groupLabel?: RowField<Row, string> [variant 2 of 2] — The group's name. Defaults to `group`.
FunnelChart.rows: readonly Row[] [variant 2 of 2] — Rows to draw, in display order except on time axes.
FunnelChartProps (type, @altertable/data-app-react/ui): <Row> = props listed as FunnelChart.*
FunnelChartSeries (type, @altertable/data-app-react/ui)
FunnelChartSeries.id: string — Unique, nonblank population ID.
FunnelChartSeries.label: string
FunnelChartSeries.values: readonly number[] — Finite, nonnegative counts aligned with steps and nonincreasing. Other series are skipped and reported as diagnostic warnings.
FunnelChartStep (type, @altertable/data-app-react/ui): Ordered step with a unique, nonblank ID.
FunnelChartStep.id: string
FunnelChartStep.label: string
FunnelFlow (component, @altertable/data-app-react/ui): <Step>(props: FunnelFlowProps<Step>) — People moving through ordered steps, with how many reached each one and where the others went. Narrow containers scroll from one step to the next.
FunnelFlow.className?: string — A CSS class, for a page with its own styles.
FunnelFlow.valueFormat?: ChartValueFormat — How to write the values. Defaults to plain numbers.
FunnelFlow.id: RowField<Step, string> — Identifies the step. Unique per row.
FunnelFlow.label: RowField<Step, ReactNode> — The step's name.
FunnelFlow.value: RowField<Step, number> — How many reached the step. It should not grow from one step to the next.
FunnelFlow.unit?: ChartUnit — What is counted, such as "users" or `{ one: 'user', other: 'users' }`.
FunnelFlow.columns?: number — How many columns to lay out, at least one per step, to line up funnels of different lengths.
FunnelFlow.still?: boolean — Set to true to draw the flow without animation.
FunnelFlow.color?: string — The flow color, as a CSS color.
FunnelFlow.rows: readonly Step[] — Rows to draw, in display order except on time axes.
FunnelFlow.ariaLabel: string
FunnelFlow.exits?: ((step: Step, index: number) => ReactNode) — What those who leave do instead, below the flow, such as a `RankedList`. The goal's are what happens after it.
FunnelFlow.itemActions?: ItemActions<Step> — Actions for a step's heading. A sole action, or the one marked `primary`, runs on press.
FunnelFlow.menu?: ((step: Step) => MenuSections) — More entries for a step's menu, after its actions.
FunnelFlow.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
FunnelFlow.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
FunnelFlowProps (type, @altertable/data-app-react/ui): <Step> = props listed as FunnelFlow.* — Words for what the funnel counts, such as visits or users.
GettingStarted (component, @altertable/data-app-react/ui): (props: GettingStartedProps) — Query-backed connection state and next steps for a newly created app. Mount within `DataAppProvider` and supply the app's registered connection operation.
GettingStarted.dataContext: DataContext
GettingStarted.client: DataClient<{ connection: ConnectionOperation; }>
GettingStartedProps (type, @altertable/data-app-react/ui): = props listed as GettingStarted.*
GlossaryDefinition (component, @altertable/data-app-react/ui): (props: GlossaryDefinitionProps)
GlossaryDefinition.entry: GlossaryEntry
GlossaryDefinition.children?: ReactNode
GlossaryDefinitionProps (type, @altertable/data-app-react/ui): = props listed as GlossaryDefinition.*
GlossaryEntry (type, @altertable/data-app-react)
GlossaryEntry.term: string
GlossaryEntry.definition: ReactNode
GlossaryEntry.queryNames?: string[]
GlossaryExplanation (component, @altertable/data-app-react/ui): (props: GlossaryExplanationProps) — Opens the inspect sheet for one glossary term. Prefer a card's evidence slot when the surface already has a title, description, and visual.
GlossaryExplanation.entry: GlossaryEntry
GlossaryExplanation.empty?: AboutEmpty
GlossaryExplanation.title?: ReactNode
GlossaryExplanation.description?: ReactNode
GlossaryExplanation.visual?: ReactNode
GlossaryExplanation.queries?: DisclosedQuery[]
GlossaryExplanation.dataContext?: DataContext
GlossaryExplanation.…: plus props inherited from React
GlossaryExplanationProps (type, @altertable/data-app-react/ui): = props listed as GlossaryExplanation.*
GradientScroll (component, @altertable/data-app-react/ui): (props: GradientScrollProps) — Fades only scrollable edges; content, size, and scroll changes update the mask.
GradientScroll.axis?: 'horizontal' | 'vertical'
GradientScroll.fadeStart?: boolean — Disable the start fade when sticky controls share the scrollport.
GradientScroll.…: plus props inherited from React
GradientScrollProps (type, @altertable/data-app-react/ui): = props listed as GradientScroll.*
Grid (component, @altertable/data-app-react): (props: GridProps) — Responsive layout for peer widgets, joined into one panel. Nest grids to join rows with different columns, and use `<Stack>` to keep groups apart.
Grid.children: ReactNode
Grid.columns?: 1 | 2 | 3 | 4 | 5 | 6 — Maximum columns, reached on wide screens; cards wrap sooner when the container cannot fit their minimum width. Match the peers in a row, such as one column per KPI.
Grid.minItemWidth?: 'compact' | 'regular' | 'wide'
Grid.gap?: 'lg' | 'md' | 'sm' — Separate the widgets. Without it, a grid of only widgets joins them into one panel.
Grid.align?: 'start' | 'stretch' — `start` keeps each widget at its content height, and apart, instead of filling its row.
Grid.…: plus props inherited from React
GridItem (component, @altertable/data-app-react): (props: GridItemProps)
GridItem.children: ReactNode
GridItem.span?: 1 | 2 | 3 | 4 | 5 | 6 — Maximum tracks occupied; shrinks to the tracks that fit when the grid container is narrow.
GridItem.…: plus props inherited from React
GridItemProps (type, @altertable/data-app-react): = props listed as GridItem.*
GridProps (type, @altertable/data-app-react): = props listed as Grid.*
Heatmap (component, @altertable/data-app-react/ui): <Row>(props: HeatmapProps<Row>) — A value at each pair of two categories, such as visits by weekday and hour, as colored cells. Missing cells are hatched, so they never read as zero.
Heatmap.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
Heatmap.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
Heatmap.className?: string — A CSS class, for a page with its own styles.
Heatmap.valueFormat?: ChartValueFormat — How to write the values. Defaults to plain numbers.
Heatmap.x: RowField<Row, string> — The cell's column, as shown under the grid.
Heatmap.y: RowField<Row, string> — The cell's row, as shown beside the grid.
Heatmap.value: RowField<Row, number | null | undefined> — The cell's value. A null or absent cell reads as missing, not as zero.
Heatmap.valueLabel: string — Names what the values measure, above the color scale.
Heatmap.unit?: ChartUnit — What the values count, such as "visitors" or `{ one: 'page', other: 'pages' }`.
Heatmap.xOrder?: readonly string[] — Every `x` value in display order. Defaults to the order of the rows.
Heatmap.yOrder?: readonly string[] — Every `y` value in display order. Defaults to the order of the rows.
Heatmap.midpoint?: number — Uses two colors, for values below and above this one, such as 0 for a change.
Heatmap.cellLabels?: boolean — Set to false to leave the values out of the cells.
Heatmap.rows: readonly Row[] — Rows to draw, in display order except on time axes.
Heatmap.ariaLabel: string
Heatmap.xFormat?: ((key: string) => string) — Writes a column's key in its axis label and cell names, such as "03" as "3 AM". Defaults to the key.
Heatmap.yFormat?: ((key: string) => string) — Writes a row's key in its axis label and cell names. Defaults to the key.
Heatmap.itemActions?: ItemActions<Row> — Actions for a cell with data.
Heatmap.menu?: ((row: Row) => MenuSections) — More entries for a cell's menu, after its actions and before copying.
Heatmap.tooltip?: ((reading: HeatmapReading<Row>) => ReactNode) — Draws the tooltip for a cell; the chart places it. Render `<HeatmapTooltipContent reading={reading} />` inside to extend it.
HeatmapProps (type, @altertable/data-app-react/ui): <Row> = props listed as Heatmap.*
HeatmapReading (type, @altertable/data-app-react/ui): <Row> — A cell as its tooltip reads it.
HeatmapReading.x: string
HeatmapReading.y: string
HeatmapReading.row: Row | undefined
HeatmapReading.value: number | undefined
HeatmapReading.label: string — The cell's name: its row and column, as written.
HeatmapReading.text: string — The value as read: with its `unit`, such as "12 pages", or else after `valueLabel`, such as "Pages: 12" or "Pages: No data".
HeatmapReading.valueLabel: string
HeatmapTooltipContent (component, @altertable/data-app-react/ui): (props: HeatmapTooltipContentProps) — The heatmap's own tooltip content, for custom tooltips that add to it.
HeatmapTooltipContent.reading: HeatmapReading<unknown>
HeatmapTooltipContentProps (type, @altertable/data-app-react/ui): = props listed as HeatmapTooltipContent.*
HelpPopover (component, @altertable/data-app-react/ui): <Trigger extends ReactNode>(props: HelpPopoverProps<Trigger>) — A supplemental explanation that opens on click, Enter, or a deliberate mouse hover. Tabbing past the trigger does not open it, and a click keeps a hover-opened panel in place.
HelpPopover.trigger: Trigger
HelpPopover.triggerLabel?: ([Extract<Trigger, string | number>] extends [never] ? string : { readonly 'Omit triggerLabel: a text trigger is named by its text.': never; }) — Names a trigger without visible text, such as an icon; it defaults to `label`. A text trigger is named by its text, so speech users can say what they see (WCAG 2.5.3).
HelpPopover.label: string
HelpPopover.children: ReactNode
HelpPopover.placement?: Placement
HelpPopover.portalRoot?: RefObject<HTMLElement | null>
HelpPopover.triggerProps?: HelpPopoverTriggerProps
HelpPopover.panelProps?: HelpPopoverPanelProps
HelpPopover.open?: boolean
HelpPopover.onOpenChange?: ((open: boolean) => void)
HelpPopoverProps (type, @altertable/data-app-react/ui): <Trigger> = props listed as HelpPopover.*
IconButton (component, @altertable/data-app-react): (props: IconButtonProps)
IconButton.icon: AppIconName
IconButton.label: string
IconButton.variant?: 'elevated' | 'ghost' | 'inline' | 'outline' | 'primary'
IconButton.shortcut?: Shortcut | { label: string; aria: string; }
IconButton.tooltip?: ReactNode
IconButton.portalRoot?: RefObject<HTMLElement | null>
IconButton.tooltipPlacement?: 'bottom' | 'top'
IconButton.tooltipAlign?: 'center' | 'end' | 'start'
IconButton.children?: ReactNode
IconButton.…: plus props inherited from React
IconButtonProps (type, @altertable/data-app-react): = props listed as IconButton.*
injectDataAppStyles (function, @altertable/data-app-react, @altertable/data-app-react/ui): (options?: DataAppStylesOptions): HTMLStyleElement — Install the complete UI stylesheet once per document, before mounting.
injectDataAppStyles.options.document?: Document — Defaults to the current browser document.
injectDataAppStyles.options.nonce?: string — Nonce permitted by the document's style-src CSP.
InputOf (type, @altertable/data-app/client): <T> = T extends { input: (value: unknown) => infer Input; } ? Input : never
InputOperationDefinition (type, @altertable/data-app/contract): <Input, Output, Queries, Filters> — An operation with its own input, such as a detail destination's record id. It may also read filters, such as the displayed scope it lists records for.
InputOperationDefinition.filters?: CheckedOperationFilters<Filters> — Filters the operation reads beside its own input; they are parsed for it.
InputOperationDefinition.input: (value: unknown) => Input — Parses the operation's own fields, without the filters.
InputOperationDefinition.checks: readonly [Input, ...Input[]] — Representative valid own inputs; each must pass `input`.
InputOperationDefinition.policy: OperationPolicy
InputOperationDefinition.run: OperationRun<WithFilterInput<Filters, Input>, Output, Queries>
isPlainKeyEvent (function, @altertable/data-app-react/ui): (event: KeyEvent, options?: {…}): boolean — Keep local key actions separate from shortcuts and IME composition. Pass React's nativeEvent.
isPlainKeyEvent.event.…: plus props inherited from built-in
isPlainKeyEvent.options.allowShift?: boolean
ItemActions (type, @altertable/data-app-react/ui): <Row> = (row: Row) => readonly (ExplorationAction | MenuAction)[] — An item's actions, as menu actions: a sole action, or the one marked `primary`, runs on press, and every action is in the item's menu.
JourneyCardContent (component, @altertable/data-app-react/ui): (props: JourneyCardContentProps) — The journey's own event heading: the event, its count, and its share.
JourneyCardContent.step: JourneyChartStep
JourneyCardContentProps (type, @altertable/data-app-react/ui): = props listed as JourneyCardContent.*
JourneyChart (component, @altertable/data-app-react/ui): <Row>(props: JourneyChartProps<Row>) — Path exploration with two initial steps, expandable prefixes, and three events per depth. Counts and flows use the Step 1 population. Compose inside VisualizationWidget.
JourneyChart.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
JourneyChart.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
JourneyChart.className?: string — A CSS class, for a page with its own styles.
JourneyChart.valueFormat?: ChartValueFormat — How to write the counts. Rates are always percentages.
JourneyChart.unit: ChartUnit — What is counted, such as "users" or `{ one: 'user', other: 'users' }`.
JourneyChart.color?: string — The flow color, as a CSS color.
JourneyChart.paths: readonly JourneyChartPath[] [variant 1 of 2] — Deprecated: Pass `rows` with field names, as every chart takes them.
JourneyChart.ariaLabel: string — Accessible measure and scope description.
JourneyChart.itemActions?: ItemActions<JourneyChartStep> — Actions for a step's event. A sole action, or the one marked `primary`, runs on press; every event also has a menu that copies it and every event.
JourneyChart.menu?: ((step: JourneyChartStep) => MenuSections) — More entries for an event's menu, after its actions and before copying.
JourneyChart.card?: ((step: JourneyChartStep) => ReactNode) — Draws an event's heading, inside the button that opens its menu, so keep it text. Render `<JourneyCardContent step={step} />` inside to extend it.
JourneyChart.path: RowField<Row, readonly string[]> [variant 2 of 2] — The events of the path, in order. To split an event by a property, name both, such as "Viewed page · /pricing".
JourneyChart.count: RowField<Row, number> [variant 2 of 2] — How many followed exactly this path. Shares are of all rows, so when you keep only the top paths, sum the rest into one row with the path `['Other paths']` and the outcome `truncated`.
JourneyChart.outcome?: RowField<Row, string | null> [variant 2 of 2] — How the path ended: `converted`, `dropped`, or `truncated` when it was cut at the last event loaded. Anything else reads as unknown.
JourneyChart.rows: readonly Row[] [variant 2 of 2] — Rows to draw, in display order except on time axes.
JourneyChartPath (type, @altertable/data-app-react/ui): Aggregated route; repeated events remain distinct by depth and prefix.
JourneyChartPath.id: string — Unique, nonblank path ID.
JourneyChartPath.steps: readonly { event: string; property: string | null; }[] — At least one nonblank event; null property means no property grouping.
JourneyChartPath.count: number — Finite, nonnegative population following this route.
JourneyChartPath.converted: boolean | null — True: converted; false: dropped off; null: no conversion classification.
JourneyChartPath.truncated: boolean — Stops at the last loaded event, without adding an outcome or expand control.
JourneyChartProps (type, @altertable/data-app-react/ui): <Row> = props listed as JourneyChart.*
JourneyChartStep (type, @altertable/data-app-react/ui): An event at one step of the journey, and how many reached it there.
JourneyChartStep.label: string — The event, or an outcome such as "Drop-off".
JourneyChartStep.depth: number — How far into the journey, counted from 1.
JourneyChartStep.step: number — Deprecated: Use `depth`.
JourneyChartStep.count: number
JourneyChartStep.countText: string — The count, formatted, such as "880".
JourneyChartStep.text: string — The count with its unit, such as "880 users".
JourneyChartStep.shareText: string — The share of everyone who started, such as "88%".
JourneyChartStep.outcome: 'converted' | 'drop-off' | 'end' | 'event' | 'other' | 'truncated'
JourneyChartStep.hiddenEvents: number — Events past this step that the chart folds away.
LinearScale (type, @altertable/data-app-react/ui): = ((value: number) => number) & { readonly domain: readonly [number, number]; readonly range: readonly [number, number]; readonly ticks: readonly number[]; } — Maps a number to a pixel position. Its domain is widened to round ticks.
LinearScaleOptions (type, @altertable/data-app-react/ui): = props listed as scaleLinear.options.*
LineChart (component, @altertable/data-app-react/ui): <Row extends LineChartItem>(props: LineChartProps<Row>) — Deprecated: Use `<Chart>`, which reads rows directly and draws several series, comparisons, and callouts. One measure as a line over items with times, or over item labels.
LineChart.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
LineChart.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
LineChart.items: readonly Row[] — Ordered samples. Items with blank or repeated IDs or values the chart cannot draw are skipped and reported as diagnostic warnings.
LineChart.itemActions?: ItemActions<Row> — Actions available for each displayed item. Domain fields remain available to this callback.
LineChart.unit: string
LineChart.ariaLabel: string
LineChart.formatValue?: ((value: number) => string)
LineChart.horizontalGrid?: boolean — Draw horizontal grid lines behind the plotted values.
LineChart.cursorGroup?: ChartCursorGroup — Share mouse-hover timestamps with charts receiving the same handle. Matches each item's time exactly.
LineChartItem (type, @altertable/data-app-react/ui)
LineChartItem.id: string
LineChartItem.label: string
LineChartItem.value: number
LineChartItem.time?: number — Optional timestamp in epoch milliseconds for cursor linking; whole days also label the axis, naming the month at both ends and where it changes. Omit for category samples.
LineChartProps (type, @altertable/data-app-react/ui): <Row> = props listed as LineChart.*
linePath (function, @altertable/data-app-react/ui): (points: readonly PathPoint[]): string — An SVG path through `points` as `Chart` draws its lines: smooth, and at most a pixel past the data. A point whose `y` is not finite breaks the line there.
LiveControl (component, @altertable/data-app-react/ui): (props: LiveControlProps) — Toggle an app-owned recurring refresh. The app supplies the timer and its cadence.
LiveControl.enabled: boolean
LiveControl.onChange: (enabled: boolean) => void
LiveControl.intervalSeconds: LiveIntervalSeconds
LiveControl.onIntervalChange: (seconds: LiveIntervalSeconds) => void
LiveControl.…: plus props inherited from React
LiveControlProps (type, @altertable/data-app-react/ui): = props listed as LiveControl.*
LiveIntervalSeconds (type, @altertable/data-app-react/ui): = 30 | 60 | 300
matchSearchText (function, @altertable/data-app-react/ui): (text: string, query: string): SearchMatchValue — Highlight literal query terms in supplied text without filtering or reordering results.
Menu (component, @altertable/data-app-react/ui): <T extends object>(props: MenuProps<T>) — Actions by default; single selection creates radio items, multiple creates checkbox items.
Menu.…: plus props inherited from @react-types/shared, react-aria, react-aria-components
MenuAction (type, @altertable/data-app-react/ui): An entry that runs `onSelect`, follows `href`, or both: never neither.
MenuAction.kind?: 'action'
MenuAction.id: string
MenuAction.label: string
MenuAction.icon?: ReactNode
MenuAction.detail?: string — Secondary text, such as a shortcut or a count.
MenuAction.primary?: boolean — Runs on a plain click of the item it belongs to, without opening the menu. An item with a single action makes it primary.
MenuAction.disabled?: boolean
MenuAction.destructive?: boolean — Marks an action that removes or discards something.
MenuAction.onSelect: (origin?: Element | undefined) => void [variant 1 of 2] — Runs the action; `origin` is the element the menu or click came from.
MenuAction.href: string [variant 2 of 2]
MenuAction.newTab?: boolean [variant 2 of 2] — Opens `href` in a new tab.
MenuAction.onSelect?: ((origin?: Element | undefined) => void) [variant 2 of 2] — Runs as the link opens, such as to record it.
MenuAnchor (type, @altertable/data-app-react/ui): Where a menu opens: a viewport point, as for a right-click, or beside an element.
MenuAnchor.x: number [variant 2 of 2]
MenuAnchor.y: number [variant 2 of 2]
MenuAnchor.…: plus props inherited from built-in
MenuButton (component, @altertable/data-app-react/ui): (props: Omit<ComponentProps<typeof import('react-aria-components').Button>, 'className'> & Pick<ButtonProps, 'variant'> & ButtonSizeProps & { className?: string; }) — React Aria trigger behavior with the same presentation as the native Button.
MenuButton.variant?: 'elevated' | 'ghost' | 'inline' | 'outline' | 'primary' — Inline actions retain button semantics without a padded control surface.
MenuButton.size?: 'compact' | 'default' [variant 1 of 4]
MenuButton.className?: string
MenuButton.aria-label?: string [variants 2, 3 of 4] — Defines a string value that labels the current element.
MenuButton.aria-labelledby?: string [variants 2, 3 of 4] — Identifies the element (or elements) that labels the current element.
MenuButton.size: 'icon' | 'icon-compact' [variants 2, 3, 4 of 4]
MenuButton.…: plus props inherited from @react-types/shared, React, react-aria, react-aria-components
MenuCheckboxes (type, @altertable/data-app-react/ui): Options that each turn on or off, kept together in their own section. The menu stays open as they change, and `checked` is their state as it opened, so a renderer tracks changes from there.
MenuCheckboxes.kind: 'checkboxes'
MenuCheckboxes.items: readonly { id: string; label: string; checked: boolean; disabled?: boolean | undefined; }[]
MenuCheckboxes.onChange: (id: string, checked: boolean) => void
MenuEntry (type, @altertable/data-app-react/ui)
MenuEntry.kind: 'submenu' [variant 1 of 3]
MenuEntry.id: string
MenuEntry.label: string
MenuEntry.icon?: ReactNode
MenuEntry.sections: MenuSections [variant 1 of 3]
MenuEntry.kind?: 'action' [variants 2, 3 of 3]
MenuEntry.detail?: string [variants 2, 3 of 3] — Secondary text, such as a shortcut or a count.
MenuEntry.primary?: boolean [variants 2, 3 of 3] — Runs on a plain click of the item it belongs to, without opening the menu. An item with a single action makes it primary.
MenuEntry.disabled?: boolean [variants 2, 3 of 3]
MenuEntry.destructive?: boolean [variants 2, 3 of 3] — Marks an action that removes or discards something.
MenuEntry.onSelect: (origin?: Element | undefined) => void [variant 2 of 3] — Runs the action; `origin` is the element the menu or click came from.
MenuEntry.href: string [variant 3 of 3]
MenuEntry.newTab?: boolean [variant 3 of 3] — Opens `href` in a new tab.
MenuEntry.onSelect?: ((origin?: Element | undefined) => void) [variant 3 of 3] — Runs as the link opens, such as to record it.
MenuItem (component, @altertable/data-app-react/ui): <T extends object>(props: MenuItemProps<T>)
MenuItem.…: plus props inherited from @react-types/shared, react-aria-components
MenuItemProps (type, @altertable/data-app-react/ui): <T> = props listed as MenuItem.*
MenuPopover (component, @altertable/data-app-react/ui): (props: MenuPopoverProps) — Anchored popup for a Menu; the surrounding MenuTrigger owns focus and dismissal.
MenuPopover.…: plus props inherited from @react-types/shared, React, react-aria, react-aria-components, react-stately
MenuPopoverProps (type, @altertable/data-app-react/ui)
MenuPopoverProps.…: plus props inherited from @react-types/shared, React, react-aria, react-aria-components, react-stately
MenuProps (type, @altertable/data-app-react/ui): <T> = props listed as Menu.*
MenuRenderer (type, @altertable/data-app-react/ui): = (request: MenuRequest) => ReactNode — Draws a requested menu. Hosts pass their own to match the rest of their interface.
MenuRequest (type, @altertable/data-app-react/ui): = props listed as ActionMenu.* — What a visualization asks its host to draw. Call `onClose` once the menu closes, after any selection: the visualization then returns focus to what opened it.
MenuSection (function, @altertable/data-app-react/ui): <T>(props: MenuSectionProps<T> & React.RefAttributes<HTMLElement>): ReactElement<unknown, string | JSXElementConstructor<any>> | null — A MenuSection represents a section within a Menu.
MenuSection.props.…: plus props inherited from @react-types/shared, React, react-aria-components
MenuSections (type, @altertable/data-app-react/ui): = readonly (MenuCheckboxes | readonly MenuEntry[])[] — Groups of entries; a separator falls between non-empty groups.
MenuSeparator (component, @altertable/data-app-react/ui): (props: ComponentProps<typeof import('react-aria-components').Separator>)
MenuSeparator.…: plus props inherited from @react-types/shared, React, react-aria, react-aria-components
MenuSubmenu (type, @altertable/data-app-react/ui): A nested menu.
MenuSubmenu.kind: 'submenu'
MenuSubmenu.id: string
MenuSubmenu.label: string
MenuSubmenu.icon?: ReactNode
MenuSubmenu.sections: MenuSections
MenuTrigger (component, @altertable/data-app-react/ui): (props: MenuTriggerProps)
MenuTrigger.…: plus props inherited from react-aria-components, react-stately
MenuTriggerProps (type, @altertable/data-app-react/ui): = props listed as MenuTrigger.*
MetricDefinition (type, @altertable/data-app-react)
MetricDefinition.id: string
MetricDefinition.label: string
MetricDefinition.format: MetricFormat
MetricDefinition.favorableDirection?: 'down' | 'up'
MetricDefinition.evidence: WidgetEvidence
MetricFormat (type, @altertable/data-app/format): = props listed as formatMetric.format.*
MetricReading (type, @altertable/data-app-react/ui)
MetricReading.loading: true [variant 1 of 2]
MetricReading.loading: false [variant 2 of 2]
MetricReading.value: MetricValues & { period?: DateTimeRangeInput | undefined; } [variant 2 of 2]
MetricRecords (class, @altertable/data-app-react): <Data, Input, DetailData, DetailInput> — A metric-owned record destination. It can only render from that metric's displayed source.
MetricRecords.render: (source: ViewSource<Data, Input>, navigation?: DetailNavigation | undefined) => { scope: string; content: FunctionComponentElement<{ content: AnyDetailContent; input: any; navigation?: DetailNavigation | undefined; }>; } | undefined
MetricValues (type, @altertable/data-app-react): Zero is measured data. null or omitted means no previous measurement. Comparison activation belongs to the reading's period, not these values.
MetricValues.current: number
MetricValues.previous?: number | null
MetricWidget (component, @altertable/data-app-react): <Data, Input>(props: MetricWidgetProps<Data, Input>)
MetricWidget.headingLevel?: 2 | 3 | 4 | 5 | 6 — Document outline level. The label keeps the shared widget-heading appearance.
MetricWidget.annotationId?: string
MetricWidget.description?: ReactNode
MetricWidget.action?: ReactNode
MetricWidget.status?: WidgetStatus
MetricWidget.visual?: ReactNode
MetricWidget.metric: Metric<Data, Input>
MetricWidget.source: ViewSource<NoInfer<Data>, NoInfer<Input>>
MetricWidget.records?: MetricRecords<Data, Input, any, any>
MetricWidget.actions?: ExplorationActions<void, NoInfer<Input>>
MetricWidget.…: plus props inherited from React
MetricWidgetProps (type, @altertable/data-app-react): <Data, Input> = props listed as MetricWidget.*
mountDataApp (function, @altertable/data-app-react): <const Queries extends QueryDefinitions>(options: {…}): void — Mount once per browser document; server imports do not mount.
mountDataApp.options.app: DataAppDefinition<Queries>
mountDataApp.options.component: ComponentType
mountDataApp.options.root?: HTMLElement | null
multiChoiceFilter (function, @altertable/data-app/contract): <const Options extends readonly ChoiceOption[]>(options: Omit<ScalarFilterOptions, 'defaultValue'> & { defaultValue?: readonly NoInfer<Options[number]['id']>[]; options: Options & CheckedChoiceOptions<Options>; maxSelected?: number; }): MultiChoiceFilter
multiChoiceFilter.options.label?: string
multiChoiceFilter.options.key: string
multiChoiceFilter.options.history?: HistoryMode
multiChoiceFilter.options.presentation?: FilterPresentation
multiChoiceFilter.options.defaultValue?: readonly NoInfer<Options[number]['id']>[]
multiChoiceFilter.options.options: Options & CheckedChoiceOptions<Options>
multiChoiceFilter.options.maxSelected?: number
MultiChoiceFilter (type, @altertable/data-app/contract)
MultiChoiceFilter.kind: 'multiChoice'
MultiChoiceFilter.label?: string
MultiChoiceFilter.presentation?: (FilterPresentation & { group?: 'display' | 'scope' | undefined; }) — Display options (`displayChoice()`) change how results are shown, not which data is included.
MultiChoiceFilter.urlKeys: readonly string[]
MultiChoiceFilter.defaultValue: readonly string[]
MultiChoiceFilter.clearValue?: readonly string[] — Unrestricted value, when this filter can be cleared.
MultiChoiceFilter.describe?: ((value: readonly string[]) => string)
MultiChoiceFilter.history: HistoryMode
MultiChoiceFilter.read: (params: URLSearchParams) => readonly string[]
MultiChoiceFilter.write: (value: readonly string[]) => Record<string, string | null>
MultiChoiceFilter.valid: (value: unknown) => value is readonly string[] — Narrow an untrusted value, such as a URL, host, or request field, to this filter's value.
MultiChoiceFilter.same: (left: readonly string[], right: readonly string[]) => boolean
MultiChoiceFilter.options: readonly ChoiceOption[]
MultiChoiceFilter.maxSelected: number
Notice (component, @altertable/data-app-react, @altertable/data-app-react/ui): (props: NoticeProps) — Quiet contextual feedback with an optional action. Content wraps before its action on narrow containers.
Notice.title: ReactNode
Notice.description?: ReactNode
Notice.action?: ReactNode
Notice.…: plus props inherited from React
NoticeProps (type, @altertable/data-app-react, @altertable/data-app-react/ui): = props listed as Notice.*
NumberField (component, @altertable/data-app-react/ui): (props: NumberFieldProps) — Localized numeric entry. Empty input is null rather than zero.
NumberField.label: string
NumberField.value: number | null
NumberField.onChange: (value: number | null) => void
NumberField.className?: string
NumberField.…: plus props inherited from @react-types/shared, React, react-aria, react-aria-components, react-stately
NumberFieldProps (type, @altertable/data-app-react/ui): = props listed as NumberField.*
numberFilter (function, @altertable/data-app/contract): (options: FilterOptions<NumberSelection> & { min?: number; max?: number; }): NumberFilter — Exact numeric predicates; range bounds are inclusive and may be open-ended.
numberFilter.options.key: string
numberFilter.options.label: string
numberFilter.options.defaultValue?: NumberSelection
numberFilter.options.history?: HistoryMode
numberFilter.options.presentation?: FilterPresentation
numberFilter.options.min?: number
numberFilter.options.max?: number
NumberFilter (type, @altertable/data-app/contract): = props listed as parseNumberSelection.filter.*
NumberFilterPicker (component, @altertable/data-app-react/ui): (props: NumberFilterPickerProps) — Edit a numeric predicate in a panel. Apply commits one complete value; dismissing discards the draft.
NumberFilterPicker.filter: NumberFilter
NumberFilterPicker.labelPlacement?: ControlLabelPlacement
NumberFilterPicker.value: NumberSelection
NumberFilterPicker.onChange: (value: NumberSelection) => void
NumberFilterPicker.disabled?: boolean
NumberFilterPickerProps (type, @altertable/data-app-react/ui): = props listed as NumberFilterPicker.*
numberFormat (function, @altertable/data-app/format): (locale: string | undefined, options?: Intl.NumberFormatOptions): NumberFormat — A shared `Intl.NumberFormat`; throws like the constructor for invalid options.
numberFormat.options.…: plus props inherited from built-in
numberFormat().format: (value: number): string; (value: number | bigint): string; (value: number | bigint | StringNumericLiteral): string
numberFormat().resolvedOptions: (): ResolvedNumberFormatOptions
numberFormat().formatToParts: (number?: number | bigint): NumberFormatPart[]; (value: number | bigint | StringNumericLiteral): NumberFormatPart[]
numberFormat().formatRange: (start: number | bigint | StringNumericLiteral, end: number | bigint | StringNumericLiteral): string
numberFormat().formatRangeToParts: (start: number | bigint | StringNumericLiteral, end: number | bigint | StringNumericLiteral): NumberRangeFormatPart[]
NumberOperator (type, @altertable/data-app/contract): = 'eq' | 'gt' | 'gte' | 'lt' | 'lte' | 'ne'
NumberRange (type, @altertable/data-app-react/ui)
NumberRange.min?: number
NumberRange.max?: number
NumberRangeField (component, @altertable/data-app-react/ui): (props: NumberRangeFieldProps) — Commit valid intervals; retain invalid draft bounds so users can correct them.
NumberRangeField.label: string
NumberRangeField.value: NumberRange
NumberRangeField.onChange: (value: NumberRange) => void
NumberRangeField.onValidityChange?: ((valid: boolean) => void) — Reports whether the current draft interval can be committed.
NumberRangeField.isInvalid?: boolean — Marks both bounds invalid, such as when the parent requires at least one.
NumberRangeField.min?: number
NumberRangeField.max?: number
NumberRangeField.disabled?: boolean
NumberRangeField.className?: string
NumberRangeFieldProps (type, @altertable/data-app-react/ui): = props listed as NumberRangeField.*
NumberSelection (type, @altertable/data-app/contract)
NumberSelection.kind: 'all' [variant 1 of 3]
NumberSelection.kind: 'comparison' [variant 2 of 3]
NumberSelection.operator: NumberOperator [variant 2 of 3]
NumberSelection.value: number [variant 2 of 3]
NumberSelection.kind: 'range' [variant 3 of 3]
NumberSelection.min?: number [variant 3 of 3]
NumberSelection.max?: number [variant 3 of 3]
OperationFilters (type, @altertable/data-app/client): <Operations> = { readonly [Name in keyof Operations as Operations[Name] extends { filters: infer Filters extends FilterCollection; } ? keyof Filters extends never ? never : Name : never]: ...; } — The filters each operation reads, for operations that read any.
OutputOf (type, @altertable/data-app/client): <T> = T extends { run: (...args: never[]) => Promise<infer Output>; } ? Output : unknown — An operation's data is what its `run` resolves to.
parseBooleanSelection (function, @altertable/data-app/contract): (value: unknown, filter: BooleanFilter): BooleanSelection
parseBooleanSelection.filter.kind: 'booleanFilter'
parseBooleanSelection.filter.label: string
parseBooleanSelection.filter.presentation?: (FilterPresentation & { group?: 'display' | 'scope' | undefined; }) — Display options (`displayChoice()`) change how results are shown, not which data is included.
parseBooleanSelection.filter.urlKeys: readonly string[]
parseBooleanSelection.filter.defaultValue: BooleanSelection
parseBooleanSelection.filter.clearValue?: BooleanSelection — Unrestricted value, when this filter can be cleared.
parseBooleanSelection.filter.describe?: ((value: BooleanSelection) => string)
parseBooleanSelection.filter.history: HistoryMode
parseBooleanSelection.filter.read: (params: URLSearchParams) => BooleanSelection
parseBooleanSelection.filter.write: (value: BooleanSelection) => Record<string, string | null>
parseBooleanSelection.filter.valid: (value: unknown) => value is BooleanSelection — Narrow an untrusted value, such as a URL, host, or request field, to this filter's value.
parseBooleanSelection.filter.same: (left: BooleanSelection, right: BooleanSelection) => boolean
parseCount (function, @altertable/data-app/contract): (value: unknown): number — Accepts numeric strings from DuckDB; rejects negative, fractional, and unsafe integers.
parseDateTime (function, @altertable/data-app/format): (value: DateTimeValue): Date | null — Parse only unambiguous instants. String values must include `Z` or an explicit offset.
parseDateTimeBound (function, @altertable/data-app/contract): (text: string): AbsoluteOrRelativeDateTime | null — Parse one bound without resolving relative anchors or offsets.
parseDateTimeRange (function, @altertable/data-app/contract): (value: unknown, options?: {…}): DateTimeRange — Validate and restore UTC-rebased dates from JSON, without resolving relative bounds.
parseDateTimeRange.options.maxRangeDays?: number
parseDateTimeRangeInput (function, @altertable/data-app/format): (input: string, options?: DateTimeRangeParserOptions): ParseDateTimeRangeResult
parseDateTimeRangeInput.options.now?: Date — UTC-encoded reference fields for omitted dates/years. Defaults to the current UTC date/time.
ParseDateTimeRangeResult (type, @altertable/data-app/format)
ParseDateTimeRangeResult.ok: true [variant 1 of 2]
ParseDateTimeRangeResult.range: DateTimeRange [variant 1 of 2]
ParseDateTimeRangeResult.normalizedInput: string
ParseDateTimeRangeResult.parser: 'calendar-preset' | 'calendar-range' | 'chrono' | 'relative' | 'unix' [variant 1 of 2]
ParseDateTimeRangeResult.ok: false [variant 2 of 2]
ParseDateTimeRangeResult.reason: DateTimeRangeParseFailureReason [variant 2 of 2]
parseDimensionSelection (function, @altertable/data-app/contract): <T extends DimensionValue>(value: unknown, filter: DimensionSelectionFilter<T>): DimensionSelection<T> — Server-side parser; call from the operation input parser before building SQL.
parseDimensionSelection.filter.kind: 'dimension'
parseDimensionSelection.filter.label: string
parseDimensionSelection.filter.presentation?: (FilterPresentation & { group?: 'display' | 'scope' | undefined; }) — Display options (`displayChoice()`) change how results are shown, not which data is included.
parseDimensionSelection.filter.urlKeys: readonly string[]
parseDimensionSelection.filter.defaultValue: DimensionSelection<T>
parseDimensionSelection.filter.clearValue?: DimensionSelection<T> — Unrestricted value, when this filter can be cleared.
parseDimensionSelection.filter.describe: (value: Value): string
parseDimensionSelection.filter.describe: (selection: DimensionSelection<T>, options?: readonly DimensionOption<T>[]): string
parseDimensionSelection.filter.history: HistoryMode
parseDimensionSelection.filter.read: (params: URLSearchParams) => DimensionSelection<T>
parseDimensionSelection.filter.write: (value: DimensionSelection<T>) => Record<string, string | null>
parseDimensionSelection.filter.valid: (value: unknown) => value is DimensionSelection<T> — Narrow an untrusted value, such as a URL, host, or request field, to this filter's value.
parseDimensionSelection.filter.same: (left: DimensionSelection<T>, right: DimensionSelection<T>) => boolean
parseDimensionSelection.filter.optionsSource: 'fixed' | 'query'
parseDimensionSelection.filter.selectionMode: 'multiple' | 'single'
parseDimensionSelection.filter.valueType: T extends number ? 'number' : 'string'
parseDimensionSelection.filter.allowMissing: boolean
parseDimensionSelection.filter.allowExclusion: boolean
parseDimensionSelection.filter.maxSelected: number
parseDimensionSelection.filter.options: readonly DimensionOption<T>[]
parseFacetOptions (function, @altertable/data-app/contract): <T extends DimensionValue>(value: unknown, filter: DimensionSelectionFilter<T>): DimensionOption<T>[] — Validate bounded facet results before showing them in a picker.
parseFacetOptions.filter.kind: 'dimension'
parseFacetOptions.filter.label: string
parseFacetOptions.filter.presentation?: (FilterPresentation & { group?: 'display' | 'scope' | undefined; }) — Display options (`displayChoice()`) change how results are shown, not which data is included.
parseFacetOptions.filter.urlKeys: readonly string[]
parseFacetOptions.filter.defaultValue: DimensionSelection<T>
parseFacetOptions.filter.clearValue?: DimensionSelection<T> — Unrestricted value, when this filter can be cleared.
parseFacetOptions.filter.describe: (value: Value): string
parseFacetOptions.filter.describe: (selection: DimensionSelection<T>, options?: readonly DimensionOption<T>[]): string
parseFacetOptions.filter.history: HistoryMode
parseFacetOptions.filter.read: (params: URLSearchParams) => DimensionSelection<T>
parseFacetOptions.filter.write: (value: DimensionSelection<T>) => Record<string, string | null>
parseFacetOptions.filter.valid: (value: unknown) => value is DimensionSelection<T> — Narrow an untrusted value, such as a URL, host, or request field, to this filter's value.
parseFacetOptions.filter.same: (left: DimensionSelection<T>, right: DimensionSelection<T>) => boolean
parseFacetOptions.filter.optionsSource: 'fixed' | 'query'
parseFacetOptions.filter.selectionMode: 'multiple' | 'single'
parseFacetOptions.filter.valueType: T extends number ? 'number' : 'string'
parseFacetOptions.filter.allowMissing: boolean
parseFacetOptions.filter.allowExclusion: boolean
parseFacetOptions.filter.maxSelected: number
parseFacetOptions.filter.options: readonly DimensionOption<T>[]
parseLabel (function, @altertable/data-app/contract): (value: unknown, maxLength?: number): string
parseNumberSelection (function, @altertable/data-app/contract): (value: unknown, filter: NumberFilter): NumberSelection
parseNumberSelection.filter.kind: 'numberFilter'
parseNumberSelection.filter.label: string
parseNumberSelection.filter.presentation?: (FilterPresentation & { group?: 'display' | 'scope' | undefined; }) — Display options (`displayChoice()`) change how results are shown, not which data is included.
parseNumberSelection.filter.urlKeys: readonly string[]
parseNumberSelection.filter.defaultValue: NumberSelection
parseNumberSelection.filter.clearValue?: NumberSelection — Unrestricted value, when this filter can be cleared.
parseNumberSelection.filter.describe?: ((value: NumberSelection) => string)
parseNumberSelection.filter.history: HistoryMode
parseNumberSelection.filter.read: (params: URLSearchParams) => NumberSelection
parseNumberSelection.filter.write: (value: NumberSelection) => Record<string, string | null>
parseNumberSelection.filter.valid: (value: unknown) => value is NumberSelection — Narrow an untrusted value, such as a URL, host, or request field, to this filter's value.
parseNumberSelection.filter.same: (left: NumberSelection, right: NumberSelection) => boolean
parseNumberSelection.filter.min?: number
parseNumberSelection.filter.max?: number
parseTrue (function, @altertable/data-app/contract): (value: unknown): true
PathPoint (type, @altertable/data-app-react/ui): = readonly [x: number, y: number] — A point of a drawn line, in pixels.
PeriodComparison (type, @altertable/data-app-react)
PeriodComparison.kind: 'previous' [variant 1 of 2]
PeriodComparison.kind: 'period' [variant 2 of 2]
PeriodComparison.period: ReportingPeriod [variant 2 of 2]
PeriodSummary (component, @altertable/data-app-react): (props: PeriodSummaryProps) — Read-only period context for the control bar, including exact bounds for assistive technology.
PeriodSummary.period: ReportingPeriod
PeriodSummary.comparison?: PeriodComparison
PeriodSummary.className?: string
PeriodSummaryProps (type, @altertable/data-app-react): = props listed as PeriodSummary.*
PieCenter (component, @altertable/data-app-react/ui): (props: PieCenterState<unknown>) — The pie's own center: the total at rest, and the share of the part the reader points at, which its highlighted legend row reads in full.
PieCenter.total: number
PieCenter.totalText: string — The total, formatted.
PieCenter.unit: string
PieCenter.active: PieReading<unknown> | null — The part the reader points at, or null.
PieCenterState (type, @altertable/data-app-react/ui): <Row> = props listed as PieCenter.*
PieChart (component, @altertable/data-app-react/ui): <Row>(props: PieChartProps<Row>) — Nonnegative, mutually exclusive parts; shares use the sum of supplied items. Include Other to represent the whole. Zero values remain in the legend; all-zero data shows an empty circle.
PieChart.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
PieChart.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
PieChart.className?: string — A CSS class, for a page with its own styles.
PieChart.valueFormat?: ChartValueFormat — How to write the values. Defaults to plain numbers.
PieChart.id: RowField<Row, string> — Identifies the part. Unique per row.
PieChart.label: RowField<Row, string> — The part's name, as shown in the legend.
PieChart.value: RowField<Row, number> — The part's amount. Shares are computed from the sum of all rows.
PieChart.unit: ChartUnit — What the values count, such as "visits".
PieChart.showLegend?: boolean — Set to false to hide the legend.
PieChart.rows: readonly Row[] — Rows to draw, in display order except on time axes.
PieChart.ariaLabel: string
PieChart.itemActions?: ItemActions<Row> — Actions for a part. A sole action, or the one marked `primary`, runs on press.
PieChart.menu?: ((row: Row) => MenuSections) — More entries for a part's menu, after its actions and before copying.
PieChart.tooltip?: ((reading: PieReading<Row>) => ReactNode) — Draws the tooltip for a part; the chart places it. Render `<PieTooltipContent reading={reading} />` inside to extend the default.
PieChart.center?: ((state: PieCenterState<Row>) => ReactNode) — Draws the ring's center: the total, or the part the reader points at. Render `<PieCenter {...state} />` inside to extend it; `null` leaves it empty.
PieChartProps (type, @altertable/data-app-react/ui): <Row> = props listed as PieChart.*
PieReading (type, @altertable/data-app-react/ui): <Row> — One part of the whole, with its values formatted.
PieReading.row: Row
PieReading.label: string
PieReading.value: number
PieReading.text: string — The value with its unit, such as "5,400 visits".
PieReading.share: number — The part's fraction of the total, from 0 to 1.
PieReading.shareText: string — The share as a percentage, such as "54%".
PieReading.color: string — The part's color, as a CSS color.
PieTooltipContent (component, @altertable/data-app-react/ui): (props: PieTooltipContentProps) — The pie's own tooltip content, for custom tooltips that add to it.
PieTooltipContent.reading: PieReading<unknown>
PieTooltipContentProps (type, @altertable/data-app-react/ui): = props listed as PieTooltipContent.*
PlotLabel (component, @altertable/data-app-react/ui): (props: PlotLabelProps) — Text drawn over marks, such as a value or a reference line's name. A halo of the surface keeps it readable over lines, bars, and fills in every theme, so every chart labels its plot the same way.
PlotLabel.x: number
PlotLabel.y: number
PlotLabel.children: ReactNode
PlotLabel.anchor?: 'end' | 'middle' | 'start' — Which end of the text sits at `x`. Defaults to `middle`.
PlotLabel.placement?: 'above' | 'below' | 'center' — Where the text sits from `y`: `above` ends a small gap over it, `below` starts a small gap under it, `center` straddles it. Defaults to `center`.
PlotLabel.variant?: 'note' | 'value' — `value` reads a number on the plot; `note` names a line or a region, in the axis size. Defaults to `value`.
PlotLabel.className?: string
PlotLabel.color?: string [variant 1 of 2] — The text's CSS color, such as the series it names. Defaults to the text color for values and the muted color for notes.
PlotLabel.inside: string [variant 2 of 2] — Draws the text inside a mark instead of over the plot: pass the mark's fill, and the text takes the light or dark ink that reads on it, in every theme and palette.
PlotLabelProps (type, @altertable/data-app-react/ui): = props listed as PlotLabel.*
pluralize (function, @altertable/data-app/format): (count: number, singular: string, plural?: string): string
queryDateTimeRangeParams (function, @altertable/data-app/contract): <const Prefix extends string>(filter: Pick<DateTimeRangeFilter, 'request'>, input: DateTimeRangeInput, prefix: Prefix, now?: Date): { current: Record<`${Prefix}_from` | `${Prefix}_to`, string>; comparison: Record<`${Prefix}_from` | `${Prefix}_to`, string> | null; combined: Record<`${Prefix}_from` |… — Bind one date selection immediately before dispatching a query. Both periods share one clock: the input's reference when it has one, otherwise the current time.
queryDateTimeRangeParams.filter.request: (selection: DateTimeRangeSelection, now?: Date | undefined) => DateTimeRangeRequest — Resolve a selection against one reference time.
queryDateTimeRangeParams.input.range: ResolvedDateTimeRange
queryDateTimeRangeParams.input.comparison: ResolvedDateTimeRange | null
queryDateTimeRangeParams.input.selection?: DateTimeRangeSelection — Original selection, retained so relative bounds can be resolved when a query runs.
queryDateTimeRangeParams.input.reference?: string — The instant the browser resolved `range` from; queries resolve `selection` from it too, so the page's sections share one window.
queryDateTimeRangeParams.now.…: plus props inherited from built-in
QueryDefinition (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract)
QueryDefinition.statement: string
QueryDefinition.params: Readonly<Record<string, QueryParameter>> — Required, even when empty: use `{}` when the SQL has no parameters.
QueryDefinition.projections: QueryProjections
QueryDefinition.maxAge?: QueryMaxAge — How old a result may be when the host serves it from its cache, such as `'15m'` for data loaded every 15 minutes. Omit it to use the host's default.
QueryDefinitions (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract): <Record<string, QueryDefinition>> = { readonly [x: string]: QueryDefinition; }
QueryField (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract)
QueryField.type: QueryValueType
QueryField.nullable?: boolean
QueryMaxAge (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract): = '10h' | '10m' | '11h' | '11m' | '12h' | '12m' | '13h' | '13m' | '14h' | '14m' | '15h' | '15m' | '16h' | '16m' | '17h' | '17m' | '18h' | '18m' | '19h' | '19m' | '1d' | '1h' | '1m' | '20h' | ... 58 more ... | '9m' — 1 to 59 minutes, 1 to 23 hours, or one day, such as `'15m'` or `'6h'`.
QueryParameter (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract): Typed scalar, datetime-range, or dimension parameters with optional fallback values. Structured values bind as JSON; statements use DuckDB SQL to read their fields.
QueryParameter.type: 'dimension' [variant 1 of 10] — A dimension filter's `DimensionSelection`, bound as validated JSON.
QueryParameter.valueType: 'number' | 'string' [variant 1 of 10]
QueryParameter.nullable?: false [variants 1, 2, 3, 4, 5, 6 of 10]
QueryParameter.type: 'dateTimeRange' [variant 2 of 10]
QueryParameter.defaultValue?: { from?: string | AbsoluteOrRelativeDateTime | null | undefined; to?: string | AbsoluteOrRelativeDateTime | null | undefined; } [variant 2 of 10] — Absolute defaults may use canonical UTC ISO strings (including milliseconds) for static manifests. Snapshots hydrate them into Dates.
QueryParameter.type: 'boolean' [variants 3, 7 of 10]
QueryParameter.defaultValue?: boolean [variant 3 of 10]
QueryParameter.type: 'null' [variants 4, 8 of 10]
QueryParameter.defaultValue?: null [variants 4, 8 of 10]
QueryParameter.type: 'number' [variants 5, 9 of 10]
QueryParameter.defaultValue?: number [variant 5 of 10]
QueryParameter.type: 'string' [variants 6, 10 of 10]
QueryParameter.defaultValue?: string [variant 6 of 10]
QueryParameter.nullable: true [variants 7, 8, 9, 10 of 10]
QueryParameter.defaultValue?: boolean | null [variant 7 of 10]
QueryParameter.defaultValue?: number | null [variant 9 of 10]
QueryParameter.defaultValue?: string | null [variant 10 of 10]
QueryParameters (type, @altertable/data-app/contract): <Record<string, QueryParameterValue>> = { readonly [x: string]: QueryParameterValue; } — Parameters are scalar SQL values, never identifiers or SQL fragments.
QueryParameterValue (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract): = string | number | boolean | null
QueryProjections (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract): <Record<string, QueryField>> = { readonly [x: string]: QueryField; }
QueryResult (type, @altertable/data-app/contract): <Row> — Lakehouse results contain positional unknown cells; registered queries supply decoded records.
QueryResult.columns: { name: string; type?: string | undefined; }[]
QueryResult.rows: Row[]
QueryResult.queryId?: string
QueryResult.cachedAt?: string — When the host computed a result it served from its cache, as an ISO timestamp. Omit it for a result computed for this request.
QueryRow (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract): <Projections> = { -readonly [Name in keyof Projections]: QueryValue<Projections[Name]>; }
QueryValueType (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract): = keyof QueryValues — Primitive values after decoding, independent of SQL storage types.
Radio (component, @altertable/data-app-react/ui): (props: RadioProps)
Radio.className?: string
Radio.…: plus props inherited from @react-types/shared, React, react-aria, react-aria-components
RadioGroup (component, @altertable/data-app-react/ui): (props: RadioGroupProps)
RadioGroup.children: ReactNode
RadioGroup.label: string
RadioGroup.className?: string
RadioGroup.…: plus props inherited from @react-types/shared, React, react-aria-components, react-stately
RadioGroupProps (type, @altertable/data-app-react/ui): = props listed as RadioGroup.*
RadioProps (type, @altertable/data-app-react/ui): = props listed as Radio.*
RankedList (component, @altertable/data-app-react/ui): <Row>(props: RankedListProps<Row>) — Ranks things by their share of the largest one, such as top pages or sources. Bars scale by square root, so the long tail stays visible beside a leader.
RankedList.className?: string — A CSS class, for a page with its own styles.
RankedList.valueFormat?: ChartValueFormat — How to write the values. Defaults to plain numbers.
RankedList.id: RowField<Row, string> — Identifies the item. Unique per row.
RankedList.label: RowField<Row, ReactNode> — The item's name.
RankedList.value: RowField<Row, number> — The number that sets the bar's length.
RankedList.previous?: RowField<Row, number | null | undefined> — The value to compare with, such as the prior period's. Shows the change.
RankedList.detail?: RowField<Row, ReactNode> — One more fact to show per row, under `headings.detail`.
RankedList.unit?: ChartUnit — What the values count, such as "visitors" or `{ one: 'page', other: 'pages' }`.
RankedList.favorableDirection?: 'down' | 'up' — Which way a change from `previous` is good news: `up` colors rises green and falls red, `down` the reverse. Without it, changes stay neutral.
RankedList.headings?: RankedListHeadings — Column headings. Without them, the list has none.
RankedList.selected?: RowField<Row, boolean> — True for rows to highlight, such as the current item.
RankedList.href?: RowField<Row, string | undefined> — A page the row links to.
RankedList.limit?: number — How many rows to show at first, and how many "Show more" adds.
RankedList.color?: string — The bar color, as a CSS color.
RankedList.rows: readonly Row[] — Rows to draw, in display order except on time axes.
RankedList.ariaLabel: string
RankedList.itemActions?: ItemActions<Row> — Actions for a row. A sole action, or the one marked `primary`, runs on press.
RankedList.menu?: ((row: Row) => MenuSections) — More entries for a row's menu, after its actions.
RankedList.renderMenu?: ((row: Row, request: MenuRequest) => ReactNode) — Draws a row's menu, in place of the provider's `renderMenu`.
RankedList.link?: ChartLink — Pointing at a row lights its `id` in linked charts, such as its country on a `WorldMap`, and pointing there marks its row.
RankedList.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
RankedList.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
RankedListHeadings (type, @altertable/data-app-react/ui)
RankedListHeadings.label: string — What each row is, such as "Page".
RankedListHeadings.detail?: string — Names the `detail` column.
RankedListHeadings.value: string — Names the `value` column.
RankedListProps (type, @altertable/data-app-react/ui): <Row> = props listed as RankedList.*
Ranking (component, @altertable/data-app-react): (props: RankingProps) — Deprecated: Use `<RankedList>` from `@altertable/data-app-react/ui`, which adds the change since a previous period, row actions, and "Show more". Ordered values scaled to the largest visible item, not shares of a whole. Items without a finite, nonnegative value are skipped and reported as diagnostic warnings.
Ranking.items: readonly RankingItem[]
Ranking.formatValue?: ((value: number) => ReactNode)
Ranking.…: plus props inherited from React
RankingItem (type, @altertable/data-app-react)
RankingItem.id: string
RankingItem.label: ReactNode
RankingItem.value: number
RankingItem.detail?: ReactNode
RankingProps (type, @altertable/data-app-react): = props listed as Ranking.*
RegisteredQuery (type, @altertable/data-app/contract): <Queries> = <Name extends keyof Queries & string, const Params extends object = {}, const Limit extends number = number>(name: Name & (true extends IsUnion<NoInfer<Name>> ? [ParameterNames<Queries, Name>] extends [...] ? unknown : never : unknown), params?: ExactQueryParameters<...> | undefined, options?: { ..…
RelativeAnchor (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/format): = 'RELATIVE_ANCHOR_NOW' | 'RELATIVE_ANCHOR_START_OF_MONTH' | 'RELATIVE_ANCHOR_START_OF_TODAY' | 'RELATIVE_ANCHOR_START_OF_TOMORROW' | 'RELATIVE_ANCHOR_START_OF_WEEK' | 'RELATIVE_ANCHOR_START_OF_YEAR' | 'RELATIVE_ANCHOR_START_OF_YESTERDAY'
RelativeDateTime (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/contract, @altertable/data-app/format)
RelativeDateTime.anchor: RelativeAnchor
RelativeDateTime.offset: RelativeOffset[]
RelativeOffset (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/format)
RelativeOffset.amount: number
RelativeOffset.unit: RelativeUnit
RelativeUnit (type, @altertable/data-app, @altertable/data-app/config, @altertable/data-app/format): = 'DAY' | 'HOUR' | 'MINUTE' | 'MONTH' | 'SECOND' | 'WEEK' | 'YEAR'
ReportingPeriod (type, @altertable/data-app/contract, @altertable/data-app-react)
ReportingPeriod.kind: 'rolling' [variant 1 of 2]
ReportingPeriod.amount: number [variant 1 of 2]
ReportingPeriod.unit: 'day' | 'hour' [variant 1 of 2]
ReportingPeriod.end: string
ReportingPeriod.kind: 'calendar' [variant 2 of 2]
ReportingPeriod.start: string [variant 2 of 2]
ReportingPeriod.timeZone: string [variant 2 of 2]
resolveDateTimeRange (function, @altertable/data-app/contract): (value: DateTimeRange, now?: Date): { from: Date | null; to: Date; } — UTC preview only. Backend execution owns reporting-timezone interpretation. Null start is unbounded; null end is now.
resolveDateTimeRange.value.from?: AbsoluteOrRelativeDateTime | null — Inclusive start; null or omitted means unbounded.
resolveDateTimeRange.value.to?: AbsoluteOrRelativeDateTime | null — Exclusive end; null or omitted means now.
resolveDateTimeRange.now.…: plus props inherited from built-in
ResolvedDateTimeRange (type, @altertable/data-app/contract): = props listed as resolvedDateTimeRangeParams.range.* — Bounded, resolved wall-clock dates encoded in UTC, with an exclusive end.
resolvedDateTimeRangeParams (function, @altertable/data-app/contract): <const Prefix extends string>(range: ResolvedDateTimeRange, prefix: Prefix): Record<`${Prefix}_from` | `${Prefix}_to`, string> — Bind a resolved filter range as timestamp strings for literal DuckDB SQL. Dates carry reporting-zone wall-clock fields in UTC; omit `Z` for TIMESTAMP casts.
resolvedDateTimeRangeParams.range.from: Date
resolvedDateTimeRangeParams.range.to: Date
RetentionChart (component, @altertable/data-app-react/ui): <Row>(props: RetentionChartProps<Row>) — Query-defined retention curves with count inspection and dotted incomplete periods. Rates are not recomputed from counts. Compose inside VisualizationWidget.
RetentionChart.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
RetentionChart.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
RetentionChart.className?: string — A CSS class, for a page with its own styles.
RetentionChart.valueFormat?: ChartValueFormat — How to write the counts. Rates are always percentages.
RetentionChart.unit: ChartUnit — What is counted, such as "users" or `{ one: 'user', other: 'users' }`.
RetentionChart.horizontalGrid?: boolean — Draws horizontal grid lines behind the values.
RetentionChart.series: readonly RetentionChartSeries[] [variant 1 of 2] — Deprecated: Pass `rows` with field names, as every chart takes them.
RetentionChart.ariaLabel: string — Accessible measure and scope description.
RetentionChart.itemActions?: ItemActions<RetentionChartPeriod> — Actions for a period. A sole action, or the one marked `primary`, runs on press.
RetentionChart.menu?: ((period: RetentionChartPeriod) => MenuSections) — More entries for a period's menu, after its actions and before copying.
RetentionChart.tooltip?: ((reading: ChartReading<RetentionChartPeriod>) => ReactNode) — Draws the tooltip for a period; the chart places it. Render `<ChartTooltipContent reading={reading} />` inside to extend it.
RetentionChart.interactiveLegend?: boolean — Deprecated: Ignored: the legend always highlights and hides cohorts.
RetentionChart.group: RowField<Row, string> [variant 2 of 2] — The cohort or segment the row belongs to, such as a signup week or plan.
RetentionChart.groupLabel?: RowField<Row, string> [variant 2 of 2] — The group's name. Defaults to `group`.
RetentionChart.cohortSize: RowField<Row, number> [variant 2 of 2] — How many the group started with. The same on each of its rows.
RetentionChart.offset: RowField<Row, number> [variant 2 of 2] — Periods since the start: 0 for the first, then 1, 2 and so on.
RetentionChart.offsetLabel?: RowField<Row, string> [variant 2 of 2] — The period's name, such as "Week 2". Defaults to `offset`.
RetentionChart.rate: RowField<Row, number | null> [variant 2 of 2] — The share retained: `retained` divided by `cohortSize`. Null for a period that has not happened yet.
RetentionChart.retained: RowField<Row, number | null> [variant 2 of 2] — How many were retained. Null exactly when `rate` is.
RetentionChart.partial?: RowField<Row, boolean> [variant 2 of 2] — True for a period still in progress, which is drawn dotted.
RetentionChart.rows: readonly Row[] [variant 2 of 2] — Rows to draw, in display order except on time axes.
RetentionChartPeriod (type, @altertable/data-app-react/ui): One period since the cohorts started, such as "Week 2".
RetentionChartPeriod.offset: number
RetentionChartPeriod.label: string
RetentionChartPoint (type, @altertable/data-app-react/ui)
RetentionChartPoint.offset: number — Nonnegative integer, unique per series; uneven offsets retain their distance.
RetentionChartPoint.label: string — Must agree across series for the same offset.
RetentionChartPoint.rate: number | null — Observed retention fraction in [0, 1], or null for an unobserved period.
RetentionChartPoint.retainedCount: number | null — Finite count in [0, cohortSize]; null exactly when rate is null.
RetentionChartPoint.partial?: boolean — Observed but still accumulating; drawn as a dotted tail.
RetentionChartPoint.incomplete?: boolean — Deprecated: Use `partial`.
RetentionChartProps (type, @altertable/data-app-react/ui): <Row> = props listed as RetentionChart.*
RetentionChartSeries (type, @altertable/data-app-react/ui)
RetentionChartSeries.id: string — Unique, nonblank cohort or segment ID.
RetentionChartSeries.label: string
RetentionChartSeries.cohortSize: number — Finite, nonnegative starting population.
RetentionChartSeries.points: readonly RetentionChartPoint[] — Points that break these contracts are skipped and reported as diagnostic warnings.
RowField (type, @altertable/data-app-react/ui): <Row, Value> = ((row: NoInfer<Row>) => Value) | FieldOf<NoInfer<Row>, Value> — Reads a value from each row: the name of a field that holds it, such as `'revenue'`, or a function for anything computed.
scaleBand (function, @altertable/data-app-react/ui): <Key>(options: BandScaleOptions<Key>): BandScale<Key> — Categories to equal bands, as rows, columns, or bars. A key that is not in `keys` maps to NaN.
scaleBand.options.keys: readonly Key[] — The categories, in the order they are drawn.
scaleBand.options.range: readonly [number, number]
scaleBand.options.padding?: number — The gap between bands, as a share of the step from 0 to 1. Defaults to 0.2.
scaleLinear (function, @altertable/data-app-react/ui): (options: LinearScaleOptions): LinearScale — Numbers to pixels, as every chart's value axis: the domain's ends round out to the nearest tick, so `[3, 97]` becomes `[0, 100]`, `[1, 6]` stays, and `[-0.62, 0.62]` widens to `[-0.8, 0.8]`, still ce…
scaleLinear.options.domain: readonly [number, number] — The lowest and highest values to fit. Include 0 for bars.
scaleLinear.options.range: readonly [number, number] — The pixel positions of the domain's ends. Reverse it for a vertical axis, as `[height, 0]`, so larger values sit higher.
scaleLinear.options.tickCount?: number — About how many ticks to aim for. Defaults to 5.
scaleTime (function, @altertable/data-app-react/ui): (options: TimeScaleOptions): TimeScale — Times to pixels, for marks placed in time, such as a timeline.
scaleTime.options.domain: readonly [number | Date, number | Date] — The first and last time, as dates or epoch milliseconds.
scaleTime.options.range: readonly [number, number]
scaleTime.options.timeZone?: string — The zone whose hours and days its `<ChartAxis>` labels. Defaults to UTC.
ScatterChart (component, @altertable/data-app-react/ui): <Row>(props: ScatterChartProps<Row>) — Independent finite X/Y observations on linear axes that include zero. Negative and constant coordinates are supported.
ScatterChart.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
ScatterChart.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
ScatterChart.className?: string — A CSS class, for a page with its own styles.
ScatterChart.horizontalGrid?: boolean — Draws horizontal grid lines behind the values.
ScatterChart.id: RowField<Row, string> — Identifies the point. Unique per row.
ScatterChart.label: RowField<Row, string> — The item's name, as shown in its tooltip.
ScatterChart.x: RowField<Row, number> — The measure on the horizontal axis.
ScatterChart.y: RowField<Row, number> — The measure on the vertical axis.
ScatterChart.xLabel: string — Names what `x` measures, such as "Orders".
ScatterChart.yLabel: string — Names what `y` measures, such as "Spend".
ScatterChart.group?: RowField<Row, string> — The item's category, which sets its color.
ScatterChart.xUnit: ChartUnit — The unit of `x`, such as "orders".
ScatterChart.yUnit: ChartUnit — The unit of `y`, such as "USD".
ScatterChart.xFormat?: ChartValueFormat — How to write `x` values, without their unit.
ScatterChart.yFormat?: ChartValueFormat — How to write `y` values, without their unit.
ScatterChart.rows: readonly Row[] — Rows to draw, in display order except on time axes.
ScatterChart.ariaLabel: string
ScatterChart.itemActions?: ItemActions<Row> — Actions for a point. A sole action, or the one marked `primary`, runs on press; every point also has a menu that copies it and every point.
ScatterChart.menu?: ((item: Row) => MenuSections) — More entries for a point's menu, after its actions and before copying.
ScatterChart.tooltip?: ((reading: ScatterReading<Row>) => ReactNode) — Draws the tooltip for a point; the chart places it. Render `<ScatterTooltipContent reading={reading} />` inside to extend it.
ScatterChartProps (type, @altertable/data-app-react/ui): <Row> = props listed as ScatterChart.*
ScatterReading (type, @altertable/data-app-react/ui): <Row> — One point, with its coordinates formatted.
ScatterReading.row: Row
ScatterReading.label: string
ScatterReading.x: number
ScatterReading.y: number
ScatterReading.xText: string — X with its unit, such as "1,200 requests".
ScatterReading.yText: string
ScatterReading.xLabel: string
ScatterReading.yLabel: string
ScatterReading.group: string | undefined
ScatterTooltipContent (component, @altertable/data-app-react/ui): (props: ScatterTooltipContentProps) — The scatter's own tooltip content, for custom tooltips that add to it.
ScatterTooltipContent.reading: ScatterReading<unknown>
ScatterTooltipContentProps (type, @altertable/data-app-react/ui): = props listed as ScatterTooltipContent.*
SearchAttribute (type, @altertable/data-app-react/ui): <Item>
SearchAttribute.name: string
SearchAttribute.getter: (item: Item) => string
SearchAttribute.weight?: number
SearchField (component, @altertable/data-app-react/ui): (props: SearchFieldProps) — The caller owns filtering, URL state, and whether search runs while typing or on submit. Escape and Clear reset the query.
SearchField.label: string
SearchField.value: string
SearchField.onChange: (value: string) => void
SearchField.onSubmit?: ((value: string) => void)
SearchField.placeholder?: string
SearchField.showLabel?: boolean
SearchField.focusShortcut?: boolean — Enable page search shortcuts on one primary search field per app.
SearchField.size?: 'compact' | 'default'
SearchField.description?: ReactNode
SearchField.status?: ReactNode
SearchField.busy?: boolean
SearchField.resetValue?: string
SearchField.inputProps?: Omit<DetailedHTMLProps<InputHTMLAttributes<HTMLInputElement>, HTMLInputElement>, 'children' | 'type' | 'value'>
SearchField.children?: ReactNode
SearchField.…: plus props inherited from React
SearchFieldProps (type, @altertable/data-app-react/ui): = props listed as SearchField.*
searchFilter (function, @altertable/data-app/contract): (options: Omit<ScalarFilterOptions, 'presentation'> & { maxLength?: number; }): SearchFilter — Search query state; typing replaces history by default. Operations reject text longer than `maxLength` (200 by default).
searchFilter.options.label?: string
searchFilter.options.key: string
searchFilter.options.defaultValue?: string
searchFilter.options.history?: HistoryMode
searchFilter.options.maxLength?: number
SearchFilter (type, @altertable/data-app/contract)
SearchFilter.kind: 'search'
SearchFilter.label?: string
SearchFilter.presentation?: (FilterPresentation & { group?: 'display' | 'scope' | undefined; }) — Display options (`displayChoice()`) change how results are shown, not which data is included.
SearchFilter.urlKeys: readonly string[]
SearchFilter.defaultValue: string
SearchFilter.clearValue?: string — Unrestricted value, when this filter can be cleared.
SearchFilter.describe?: ((value: string) => string)
SearchFilter.history: HistoryMode
SearchFilter.read: (params: URLSearchParams) => string
SearchFilter.write: (value: string) => Record<string, string | null>
SearchFilter.valid: (value: unknown) => value is string — Narrow an untrusted value, such as a URL, host, or request field, to this filter's value.
SearchFilter.same: (left: string, right: string) => boolean
SearchFilter.maxLength: number
SearchHit (type, @altertable/data-app-react/ui): <Item>
SearchHit.item: Item
SearchHit.score: number
SearchHit.matches: Record<string, SearchMatchValue> — Render displayed fields with <SearchMatch match={hit.matches.fieldName} />.
searchItems (function, @altertable/data-app-react/ui): <Item>(items: readonly Item[], query: string, options: SearchItemsOptions<Item>): SearchHit<Item>[] — Search only a complete local collection. Empty queries retain every item.
searchItems.options.attributes: readonly [SearchAttribute<Item>, ...SearchAttribute<Item>[]]
searchItems.options.mode?: 'fuzzy' | 'literal' — Literal filtering preserves source order; fuzzy search ranks discovery results.
searchItems.options.limit?: number
searchItems.options.fuzzyThreshold?: number
SearchItemsOptions (type, @altertable/data-app-react/ui): <Item> = props listed as searchItems.options.*
SearchMatch (component, @altertable/data-app-react/ui): (props: SearchMatchProps)
SearchMatch.match: SearchMatchValue
SearchMatch.…: plus props inherited from React
SearchMatchProps (type, @altertable/data-app-react/ui): = props listed as SearchMatch.*
SearchMatchValue (type, @altertable/data-app-react/ui): The exact displayed text and its offsets stay together for safe rendering.
SearchMatchValue.text: string
SearchMatchValue.ranges: readonly SearchRange[]
SearchRange (type, @altertable/data-app-react/ui)
SearchRange.start: number
SearchRange.end: number
SearchSuggestion (type, @altertable/data-app-react/ui)
SearchSuggestion.id: string
SearchSuggestion.title: string
SearchSuggestion.description?: string
SearchSuggestion.icon?: AppIconName — Leads the row under the field's search icon, such as `filters` for a filter value.
SearchSuggestion.highlight?: boolean — Mark the query in the title. Defaults to true; turn off for rows that repeat the query.
SearchSuggestion.onSelect?: (() => void) — Runs instead of completing the query with this title, such as applying a filter.
SearchTypeahead (component, @altertable/data-app-react/ui): (props: SearchTypeaheadProps) — An editable combobox with manual selection: typing searches, selecting completes the query unless overridden.
SearchTypeahead.label: string
SearchTypeahead.value: string
SearchTypeahead.onChange: (value: string) => void
SearchTypeahead.onSubmit?: ((value: string) => void)
SearchTypeahead.placeholder?: string
SearchTypeahead.showLabel?: boolean
SearchTypeahead.focusShortcut?: boolean — Enable page search shortcuts on one primary search field per app.
SearchTypeahead.size?: 'compact' | 'default'
SearchTypeahead.description?: ReactNode
SearchTypeahead.status?: ReactNode
SearchTypeahead.busy?: boolean
SearchTypeahead.resetValue?: string
SearchTypeahead.inputProps?: Omit<DetailedHTMLProps<InputHTMLAttributes<HTMLInputElement>, HTMLInputElement>, 'children' | 'type' | 'value'>
SearchTypeahead.children?: ReactNode
SearchTypeahead.items: readonly SearchSuggestion[] — Shown in this order; the caller matches them to the query.
SearchTypeahead.…: plus props inherited from React
SearchTypeaheadProps (type, @altertable/data-app-react/ui): = props listed as SearchTypeahead.*
SectionHeading (component, @altertable/data-app-react, @altertable/data-app-react/ui): (props: SectionHeadingProps) — A section title with the shared section-heading appearance.
SectionHeading.children: ReactNode
SectionHeading.level?: 2 | 3 | 4 | 5 | 6 — Document outline level. Defaults to the section level below the page title.
SectionHeading.…: plus props inherited from React
SectionHeadingProps (type, @altertable/data-app-react, @altertable/data-app-react/ui): = props listed as SectionHeading.*
SegmentedControl (component, @altertable/data-app-react/ui): (props: SegmentedControlProps) — A compact radio group; arrow keys follow standard radio selection behavior.
SegmentedControl.label: string
SegmentedControl.className?: string
SegmentedControl.options: readonly ChoiceOption[]
SegmentedControl.…: plus props inherited from @react-types/shared, React, react-aria-components, react-stately
SegmentedControlProps (type, @altertable/data-app-react/ui): = props listed as SegmentedControl.*
Select (component, @altertable/data-app-react/ui): (props: SelectProps) — Labeled single selection with keyboard navigation and a styled listbox.
Select.label: string
Select.labelPlacement?: ControlLabelPlacement
Select.icon?: AppIconName — Replace the inline text label with a decorative icon; the accessible label remains.
Select.size?: 'compact' | 'default'
Select.options: readonly ChoiceOption[]
Select.value: string
Select.onChange: (value: string) => void
Select.disabled?: boolean
Select.required?: boolean
Select.name?: string
Select.id?: string
Select.className?: string
Select.align?: 'end' | 'start' — Align the popup with the selection button. Defaults to start.
SelectProps (type, @altertable/data-app-react/ui): = props listed as Select.*
serializeDateTimeRange (function, @altertable/data-app/contract): (value: DateTimeRange): string — Canonical URL/JSON representation. Dates retain their encoded UTC fields.
serializeDateTimeRange.value.from?: AbsoluteOrRelativeDateTime | null — Inclusive start; null or omitted means unbounded.
serializeDateTimeRange.value.to?: AbsoluteOrRelativeDateTime | null — Exclusive end; null or omitted means now.
Sheet (component, @altertable/data-app-react/ui): (props: SheetProps) — Uses the native dialog top layer and focus trap. Closing keeps the modal mounted until its exit transition completes.
Sheet.open: boolean
Sheet.onOpenChange: (open: boolean) => void
Sheet.title: ReactNode
Sheet.description?: ReactNode
Sheet.children: ReactNode
Sheet.headerActions?: ReactNode
Sheet.footer?: ReactNode
Sheet.wide?: boolean
Sheet.placement?: 'center' | 'side'
Sheet.side?: 'left' | 'right' — Edge for side placement. Defaults to right; small screens use a bottom sheet.
Sheet.returnFocus?: RefObject<HTMLElement | SVGElement | null>
Sheet.…: plus props inherited from React
SheetProps (type, @altertable/data-app-react/ui): = props listed as Sheet.*
ShimmerText (component, @altertable/data-app-react/ui): (props: ShimmerTextProps) — Animated text for custom activity labels. Wrap in `<output>` to announce updates. Respects reduced motion.
ShimmerText.children: string
ShimmerText.…: plus props inherited from React
ShimmerTextProps (type, @altertable/data-app-react/ui): = props listed as ShimmerText.*
Skeleton (component, @altertable/data-app-react): (props: SkeletonProps) — Decorative loading placeholder that fades in only when loading takes a moment. Put the accessible status on its container.
Skeleton.inline?: boolean — Align a text-sized placeholder with surrounding prose.
Skeleton.…: plus props inherited from React
SkeletonProps (type, @altertable/data-app-react): = props listed as Skeleton.*
spreadLabels (function, @altertable/data-app-react/ui): <Item>(items: readonly Item[], position: (item: Item) => number, options?: SpreadLabelsOptions): (item: Item) => number — Moves labels that would collide apart along one axis, such as values at the ends of lines, keeping their order. Returns each item's position.
spreadLabels.options.gap?: number — The least distance between label centers. Defaults to 16, one `<PlotLabel>` line.
spreadLabels.options.within?: readonly [number, number] — The range labels stay inside, such as the plot's top and bottom.
SpreadLabelsOptions (type, @altertable/data-app-react/ui)
SpreadLabelsOptions.gap?: number — The least distance between label centers. Defaults to 16, one `<PlotLabel>` line.
SpreadLabelsOptions.within?: readonly [number, number] — The range labels stay inside, such as the plot's top and bottom.
Stack (component, @altertable/data-app-react): (props: StackProps) — Vertical layout for peer sections or request boundaries, with the page's section gap.
Stack.children: ReactNode
Stack.gap?: 'lg' | 'md' | 'sm'
Stack.…: plus props inherited from React
StackProps (type, @altertable/data-app-react): = props listed as Stack.*
Tab (component, @altertable/data-app-react/ui): (props: ComponentProps<typeof import('react-aria-components/Tabs').Tab>)
Tab.…: plus props inherited from @react-types/shared, React, react-aria-components
Table (component, @altertable/data-app-react/ui): <Row>(props: TableProps<Row>) — A data table that reads like the charts beside it: values format and count the same way, number columns can draw bars, changes, and totals, and rows link to charts by category or time.
Table.ariaLabel: string — Names the table for assistive technology and leads copied summaries.
Table.rows: readonly Row[]
Table.id: RowField<Row, string | number> — A stable, unique key per row. Rows with a blank or repeated key are skipped and reported.
Table.columns: readonly [TableColumn<Row>, ...TableColumn<Row>[]] — The first column names each row.
Table.defaultSort?: TableSort — Initial sort; omit to keep the order of `rows`.
Table.sort?: TableSort | null — Controlled sort; null keeps the order of `rows`.
Table.onSortChange?: ((sort: TableSort | null) => void)
Table.orderLabel?: string — Names the order of `rows`, such as "Best match" for search results. Header menus then offer it back after sorting, in place of "Clear sort".
Table.highlight?: ((text: string, column: string) => ReactNode) — Marks matches in cell text, such as a search's terms: returns the text with `<mark>`s around each match. Every column's text is marked, and custom cells get `mark` to do the same.
Table.defaultColumnVisibility?: TableColumnVisibility — Which columns show, by column ID, over the default: every column, less `low` priority ones while the table is narrow. Header menus change it.
Table.columnVisibility?: TableColumnVisibility — Controlled column visibility.
Table.onColumnVisibilityChange?: ((visibility: Readonly<Record<string, boolean>>) => void)
Table.pagination?: false | { pageSize: number; } — Pages of `pageSize` rows. Without it, every row shows in a scrolling table that draws only the rows near the viewport.
Table.limit?: number — Shows only the first rows after sorting, as a preview.
Table.page?: number — Controlled page, from 0. A new sort returns to the first page.
Table.onPageChange?: ((page: number) => void)
Table.itemActions?: ItemActions<Row> — Actions for a row. The one marked `primary`, or a sole one, runs on Enter.
Table.menu?: ((row: Row, column: string) => MenuSections) — More entries for a cell's menu, after the row's actions.
Table.columnMenu?: ((column: string) => MenuSections) — More entries for a column's header menu, after sorting. Each `onSelect` receives the header's button, to anchor a popover such as a filter.
Table.link?: ChartLink — Hovering a row points linked charts at the same category or time, and pointing at one in a chart marks its row. Keys come from the first column.
Table.timeZone?: string — For datetime columns, sorting, and day boundaries. Defaults to UTC.
Table.locale?: string
Table.skeletonRows?: number — Placeholder rows while loading. Defaults to the page size, or 5.
Table.ref?: Ref<HTMLTableElement>
Table.className?: string
Table.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
Table.empty?: ReactNode — What to say when there is no data, such as why and what to try instead. Defaults to "No data".
TableCellState (type, @altertable/data-app-react, @altertable/data-app-react/ui): What a custom cell receives beside its row.
TableCellState.text: string — The value as the table writes it: formatted, without a unit; '' when missing.
TableCellState.mark: (text: string) => ReactNode — Returns text the cell draws with the table's `highlight` marks, such as a search's terms, so custom cells mark matches the way default ones do.
TableCellValue (type, @altertable/data-app-react/ui): = string | number | boolean | Date | null | undefined — A column's raw value, used to sort and filter its rows.
TableColumn (type, @altertable/data-app-react/ui): <Row>
TableColumn.id: string — Identifies the column. Unique in the table. A number column with the ID of a chart's series highlights with it.
TableColumn.label: string — The column's heading.
TableColumn.description?: ReactNode — What the column means, such as a metric's definition, shown on hover.
TableColumn.priority?: 'low' — `low` hides the column first when the table is too narrow.
TableColumn.type: 'datetime' [variant 1 of 3] — `datetime` for dates and timestamps.
TableColumn.value: RowField<Row, string | number | Date | null | undefined> [variant 1 of 3] — The date or time to show.
TableColumn.valueFormat?: DateFormat [variant 1 of 3] — `{ kind: 'date' }` for calendar days, or `{ kind: 'dateTime' }` with its `precision`, `timeZone` and `locale`. By default, dates read as days and timestamps as times.
TableColumn.header?: ReactNode — Header content when it needs more than the label, such as an icon.
TableColumn.cell?: ((row: Row, cell: TableCellState) => ReactNode) — Draws a cell's content; defaults to the formatted value. Bars and changes still frame it, and copies still read the value.
TableColumn.type: 'number' [variant 2 of 3] — `number` for measures, which align, format and add up.
TableColumn.value: RowField<Row, number | null | undefined> [variant 2 of 3] — The value to show. Null reads as missing, unlike zero.
TableColumn.valueFormat?: ChartValueFormat [variant 2 of 3] — How to write the values. Defaults to plain numbers.
TableColumn.unit?: ChartUnit [variant 2 of 3] — What the values count, such as "visitors" or `{ one: 'page', other: 'pages' }`.
TableColumn.bar?: boolean [variant 2 of 3] — Draws each value as a bar behind it, against the column's largest value.
TableColumn.previous?: RowField<Row, number | null | undefined> [variant 2 of 3] — The value to compare with, such as the prior period's. Shows the change.
TableColumn.favorableDirection?: 'down' | 'up' [variant 2 of 3] — Which way a change from `previous` is good news: `up` colors rises green and falls red, `down` the reverse. Without it, changes stay neutral.
TableColumn.total?: 'average' | 'sum' [variant 2 of 3] — Adds the sum or average of every row to a footer. The first column names the footer, so it cannot have a total.
TableColumn.type?: 'text' [variant 3 of 3] — What the column holds: text unless set to `number` or `datetime`.
TableColumn.category?: boolean [variant 3 of 3] — Marks each value with a color, the same one it has in charts.
TableColumn.value?: RowField<Row, TableCellValue> [variant 3 of 3] — The value to show, sort, and copy. Without it, the column shows `cell` and cannot be sorted.
TableColumnFilter (type, @altertable/data-app-react, @altertable/data-app-react/ui): One column's predicate. Text columns match `values`; number columns use an inclusive `range`; datetime columns use inclusive calendar days (YYYY-MM-DD) in the table's reporting time zone.
TableColumnFilter.kind: 'values' [variant 1 of 3]
TableColumnFilter.values: readonly string[] [variant 1 of 3]
TableColumnFilter.kind: 'range' [variant 2 of 3]
TableColumnFilter.min?: number [variant 2 of 3]
TableColumnFilter.max?: number [variant 2 of 3]
TableColumnFilter.kind: 'days' [variant 3 of 3]
TableColumnFilter.from?: string [variant 3 of 3]
TableColumnFilter.to?: string [variant 3 of 3]
TableColumnVisibility (type, @altertable/data-app-react, @altertable/data-app-react/ui): <Record<string, boolean>> = { readonly [x: string]: boolean; } — Shown (`true`) or hidden (`false`) columns by ID; others keep their default. The first column always shows: it names each row.
TableDateTimeColumn (type, @altertable/data-app-react/ui): <Row> — Instants, or calendar dates as `YYYY-MM-DD`, shown in `timeZone`.
TableDateTimeColumn.id: string — Identifies the column. Unique in the table. A number column with the ID of a chart's series highlights with it.
TableDateTimeColumn.label: string — The column's heading.
TableDateTimeColumn.description?: ReactNode — What the column means, such as a metric's definition, shown on hover.
TableDateTimeColumn.priority?: 'low' — `low` hides the column first when the table is too narrow.
TableDateTimeColumn.type: 'datetime' — `datetime` for dates and timestamps.
TableDateTimeColumn.value: RowField<Row, string | number | Date | null | undefined> — The date or time to show.
TableDateTimeColumn.valueFormat?: DateFormat — `{ kind: 'date' }` for calendar days, or `{ kind: 'dateTime' }` with its `precision`, `timeZone` and `locale`. By default, dates read as days and timestamps as times.
TableDateTimeColumn.header?: ReactNode — Header content when it needs more than the label, such as an icon.
TableDateTimeColumn.cell?: ((row: Row, cell: TableCellState) => ReactNode) — Draws a cell's content; defaults to the formatted value. Bars and changes still frame it, and copies still read the value.
TableFilters (type, @altertable/data-app-react, @altertable/data-app-react/ui): <Record<string, TableColumnFilter>> = { readonly [x: string]: TableColumnFilter; } — Active column filters by column ID. Columns without an entry are unrestricted.
TableIdentifier (type, @altertable/data-app-react)
TableIdentifier.catalog: string
TableIdentifier.schema: string
TableIdentifier.name: string
TableNumberColumn (type, @altertable/data-app-react/ui): <Row>
TableNumberColumn.id: string — Identifies the column. Unique in the table. A number column with the ID of a chart's series highlights with it.
TableNumberColumn.label: string — The column's heading.
TableNumberColumn.description?: ReactNode — What the column means, such as a metric's definition, shown on hover.
TableNumberColumn.priority?: 'low' — `low` hides the column first when the table is too narrow.
TableNumberColumn.type: 'number' — `number` for measures, which align, format and add up.
TableNumberColumn.value: RowField<Row, number | null | undefined> — The value to show. Null reads as missing, unlike zero.
TableNumberColumn.valueFormat?: ChartValueFormat — How to write the values. Defaults to plain numbers.
TableNumberColumn.unit?: ChartUnit — What the values count, such as "visitors" or `{ one: 'page', other: 'pages' }`.
TableNumberColumn.bar?: boolean — Draws each value as a bar behind it, against the column's largest value.
TableNumberColumn.previous?: RowField<Row, number | null | undefined> — The value to compare with, such as the prior period's. Shows the change.
TableNumberColumn.favorableDirection?: 'down' | 'up' — Which way a change from `previous` is good news: `up` colors rises green and falls red, `down` the reverse. Without it, changes stay neutral.
TableNumberColumn.total?: 'average' | 'sum' — Adds the sum or average of every row to a footer. The first column names the footer, so it cannot have a total.
TableNumberColumn.header?: ReactNode — Header content when it needs more than the label, such as an icon.
TableNumberColumn.cell?: ((row: Row, cell: TableCellState) => ReactNode) — Draws a cell's content; defaults to the formatted value. Bars and changes still frame it, and copies still read the value.
TableProps (type, @altertable/data-app-react/ui): <Row> = props listed as Table.*
TableSort (type, @altertable/data-app-react, @altertable/data-app-react/ui)
TableSort.column: string — ID of a sortable column: a dataset column key. Other IDs keep the supplied order.
TableSort.direction: TableSortDirection
TableSortDirection (type, @altertable/data-app-react, @altertable/data-app-react/ui): = 'ascending' | 'descending'
TableTextColumn (type, @altertable/data-app-react/ui): <Row> — Text, the default: sorts in the reader's language, with embedded numbers in order.
TableTextColumn.id: string — Identifies the column. Unique in the table. A number column with the ID of a chart's series highlights with it.
TableTextColumn.label: string — The column's heading.
TableTextColumn.description?: ReactNode — What the column means, such as a metric's definition, shown on hover.
TableTextColumn.priority?: 'low' — `low` hides the column first when the table is too narrow.
TableTextColumn.type?: 'text' — What the column holds: text unless set to `number` or `datetime`.
TableTextColumn.category?: boolean — Marks each value with a color, the same one it has in charts.
TableTextColumn.header?: ReactNode — Header content when it needs more than the label, such as an icon.
TableTextColumn.cell?: ((row: Row, cell: TableCellState) => ReactNode) — Draws a cell's content; defaults to the formatted value. Bars and changes still frame it, and copies still read the value.
TableTextColumn.value?: RowField<Row, TableCellValue> — The value to show, sort, and copy. Without it, the column shows `cell` and cannot be sorted.
TableWidget (component, @altertable/data-app-react): <Row, Data, Input>(props: TableWidgetProps<Row, Data, Input>)
TableWidget.defaultSort?: TableSort — Initial sort; omit to keep the supplied row order.
TableWidget.sort?: TableSort | null — Controlled sort; null keeps the supplied row order.
TableWidget.onSortChange?: ((sort: TableSort | null) => void)
TableWidget.defaultFilters?: TableFilters
TableWidget.filters?: TableFilters — Controlled column filters by column ID.
TableWidget.onFiltersChange?: ((filters: Readonly<Record<string, TableColumnFilter>>) => void)
TableWidget.defaultColumnVisibility?: TableColumnVisibility — Shown and hidden columns over the default, which hides `low` priority columns while the table is narrow.
TableWidget.columnVisibility?: TableColumnVisibility — Controlled column visibility.
TableWidget.onColumnVisibilityChange?: ((visibility: Readonly<Record<string, boolean>>) => void)
TableWidget.headingLevel?: 2 | 3 | 4 | 5 | 6
TableWidget.annotationId?: string
TableWidget.showCount?: boolean — Show the matching supplied-row count before pagination or limits. Defaults to true.
TableWidget.count?: number — Override the derived count, for example with a server total. Hidden when showCount is false or loading.
TableWidget.onClearFilters?: (() => void) — Clear only filters affecting this dataset. Supply only while those filters are active; enables empty-result recovery.
TableWidget.description?: ReactNode
TableWidget.status?: WidgetStatus
TableWidget.action?: ReactNode
TableWidget.search?: TableWidgetSearch<Row> — Searches the supplied rows, in a field above the table.
TableWidget.link?: ChartLink — Hovering a row points linked charts at the same category or time, and pointing at one in a chart marks its row. Rows are known by their first column.
TableWidget.noMatchesFallback?: EmptyContent — No local search or column filter matches, or explicitly filtered results. Defaults to “No matching results” with recovery guidance.
TableWidget.skeletonRows?: number
TableWidget.limit: number [variant 1 of 2] — Positive integer preview cap after search, filters, and sorting; disables pagination. Other values show every row and report an authoring warning.
TableWidget.dataset: Dataset<Data, Input, Row>
TableWidget.source: ViewSource<NoInfer<Data>, NoInfer<Input>>
TableWidget.title?: ReactNode
TableWidget.actions?: ExplorationActions<NoInfer<Row>, NoInfer<Input>>
TableWidget.pagination?: false | { pageSize: number; } [variant 2 of 2] — Local pagination after search, filters, and sorting: 10 rows by default. false shows all supplied rows in a scrolling table that renders only the rows near the viewport.
TableWidget.…: plus props inherited from React
TableWidgetColumn (type, @altertable/data-app-react/ui): <Row> — A `Table` column. A custom `cell` marks the search's terms in the text it draws with `cell.mark`.
TableWidgetColumn.id: string — Identifies the column. Unique in the table. A number column with the ID of a chart's series highlights with it.
TableWidgetColumn.label: string — The column's heading.
TableWidgetColumn.description?: ReactNode — What the column means, such as a metric's definition, shown on hover.
TableWidgetColumn.priority?: 'low' — `low` hides the column first when the table is too narrow.
TableWidgetColumn.type: 'datetime' [variant 1 of 3] — `datetime` for dates and timestamps.
TableWidgetColumn.value: RowField<Row, string | number | Date | null | undefined> [variant 1 of 3] — The date or time to show.
TableWidgetColumn.valueFormat?: DateFormat [variant 1 of 3] — `{ kind: 'date' }` for calendar days, or `{ kind: 'dateTime' }` with its `precision`, `timeZone` and `locale`. By default, dates read as days and timestamps as times.
TableWidgetColumn.header?: ReactNode — Header content when it needs more than the label, such as an icon.
TableWidgetColumn.cell?: ((row: Row, cell: TableCellState) => ReactNode) — Draws a cell's content; defaults to the formatted value. Bars and changes still frame it, and copies still read the value.
TableWidgetColumn.type: 'number' [variant 2 of 3] — `number` for measures, which align, format and add up.
TableWidgetColumn.value: RowField<Row, number | null | undefined> [variant 2 of 3] — The value to show. Null reads as missing, unlike zero.
TableWidgetColumn.valueFormat?: ChartValueFormat [variant 2 of 3] — How to write the values. Defaults to plain numbers.
TableWidgetColumn.unit?: ChartUnit [variant 2 of 3] — What the values count, such as "visitors" or `{ one: 'page', other: 'pages' }`.
TableWidgetColumn.bar?: boolean [variant 2 of 3] — Draws each value as a bar behind it, against the column's largest value.
TableWidgetColumn.previous?: RowField<Row, number | null | undefined> [variant 2 of 3] — The value to compare with, such as the prior period's. Shows the change.
TableWidgetColumn.favorableDirection?: 'down' | 'up' [variant 2 of 3] — Which way a change from `previous` is good news: `up` colors rises green and falls red, `down` the reverse. Without it, changes stay neutral.
TableWidgetColumn.total?: 'average' | 'sum' [variant 2 of 3] — Adds the sum or average of every row to a footer. The first column names the footer, so it cannot have a total.
TableWidgetColumn.type?: 'text' [variant 3 of 3] — What the column holds: text unless set to `number` or `datetime`.
TableWidgetColumn.category?: boolean [variant 3 of 3] — Marks each value with a color, the same one it has in charts.
TableWidgetColumn.value?: RowField<Row, TableCellValue> [variant 3 of 3] — The value to show, sort, and copy. Without it, the column shows `cell` and cannot be sorted.
TableWidgetProps (type, @altertable/data-app-react): <Row, Data, Input> = props listed as TableWidget.*
TableWidgetSearch (type, @altertable/data-app-react): <Row> — A search field above the table. A `label` alone searches every text column; `attributes` chooses the fields, and `find` replaces how rows are found.
TableWidgetSearch.label: string
TableWidgetSearch.placeholder?: string
TableWidgetSearch.resetValue?: string
TableWidgetSearch.inputProps?: Omit<DetailedHTMLProps<InputHTMLAttributes<HTMLInputElement>, HTMLInputElement>, 'children' | 'type' | 'value'>
TableWidgetSearch.defaultValue?: string — Initial query; the table keeps it unless `value` is set.
TableWidgetSearch.value?: string — Controlled query.
TableWidgetSearch.onChange?: ((value: string) => void)
TableWidgetSearch.mark?: ((text: string, context: { query: string; column: string; }) => SearchMatchValue) — Finds what to mark in a cell's text; by default, the query's words. Return `matchSearchText(text, words)` to mark other words, and empty `ranges` to mark nothing.
TableWidgetSearch.find: (rows: readonly Row[], query: string) => readonly Row[] [variant 1 of 2] — Returns the matching rows, best first, for a trimmed, nonempty query. Return the supplied rows themselves, not copies. Column filters, sorting, and pagination apply to the result.
TableWidgetSearch.attributes?: readonly [SearchAttribute<Row>, ...SearchAttribute<Row>[]] [variant 2 of 2] — The fields to search; by default, every text column. A field named after a column marks its matches there.
TableWidgetSearch.mode?: 'fuzzy' | 'literal' [variant 2 of 2] — Literal filtering preserves source order; fuzzy search ranks discovery results.
TableWidgetSearch.fuzzyThreshold?: number [variant 2 of 2]
TabList (component, @altertable/data-app-react/ui): <T>(props: TabListProps<T> & RefAttributes<ComponentRef<'div'>>)
TabList.…: plus props inherited from @react-types/shared, React, react-aria-components
TabPanel (component, @altertable/data-app-react/ui): (props: ComponentProps<typeof import('react-aria-components/Tabs').TabPanel>)
TabPanel.…: plus props inherited from @react-types/shared, React, react-aria, react-aria-components
TabPanels (function, @altertable/data-app-react/ui): <T>(props: TabPanelsProps<T> & React.RefAttributes<HTMLDivElement>): ReactElement<unknown, string | JSXElementConstructor<any>> | null — Groups multiple `<TabPanel>` elements, and provides CSS variables for animated transitions.
TabPanels.props.…: plus props inherited from @react-types/shared, React, react-aria-components
Tabs (component, @altertable/data-app-react/ui): (props: ComponentProps<typeof import('react-aria-components/Tabs').Tabs>)
Tabs.…: plus props inherited from @react-types/shared, React, react-aria, react-aria-components, react-stately
textColorOn (function, @altertable/data-app-react/ui): (fill: string): string — The text color that reads on a fill: white on dark and mid-tone fills, else a dark shade of the fill's own hue.
TextContent (component, @altertable/data-app-react): (props: TextContentProps) — Prose typography for page introductions, widget bodies, and inspection content.
TextContent.…: plus props inherited from React
TextContentProps (type, @altertable/data-app-react): <HTMLAttributes<HTMLDivElement>, HTMLDivElement>
TextContentProps.…: plus props inherited from React
TextWidget (component, @altertable/data-app-react): <Data, Input, Row>(props: TextWidgetProps<Data, Input, Row>)
TextWidget.headingLevel?: 2 | 3 | 4 | 5 | 6 — Document outline level. The widget title keeps the shared widget-heading appearance.
TextWidget.annotationId?: string — Unique stable target for persisted feedback; overrides automatic evidence identity.
TextWidget.count?: number — Result count beside the heading. Derive from the displayed result; zero is visible.
TextWidget.description?: ReactNode — What the widget shows. It opens from the widget's menu, or stays under the title of a widget without `evidence`, which has no menu.
TextWidget.records?: InspectionRecords — Lazy detail records rendered as the first inspection tab.
TextWidget.action?: ReactNode
TextWidget.status?: WidgetStatus — Reserved feedback slot; retain displayed content while refreshing or after failure.
TextWidget.footer?: ReactNode
TextWidget.metric: Metric<Data, Input> [variant 1 of 2]
TextWidget.source: ViewSource<NoInfer<Data>, NoInfer<Input>>
TextWidget.children?: ((values: MetricValues) => ReactNode) [variant 1 of 2]
TextWidget.title?: ReactNode
TextWidget.dataset: Dataset<Data, Input, Row> [variant 2 of 2]
TextWidget.children: (rows: readonly Row[]) => ReactNode [variant 2 of 2]
TextWidget.…: plus props inherited from React
TextWidgetProps (type, @altertable/data-app-react): <Data, Input, Row> = props listed as TextWidget.*
Theme (type, @altertable/data-app/appearance): = 'dark' | 'light' — Appearance configured by app authors.
ThemePreference (type, @altertable/data-app/appearance): = 'system' | Theme
TimeScale (type, @altertable/data-app-react/ui): = ((value: number | Date) => number) & { readonly kind: 'time'; readonly timeZone: string; readonly domain: readonly [number, number]; readonly range: readonly [number, number]; } — Maps a time to a pixel position. `<ChartAxis>` labels it with round dates.
TimeScaleOptions (type, @altertable/data-app-react/ui): = props listed as scaleTime.options.*
Tooltip (component, @altertable/data-app-react, @altertable/data-app-react/ui): (props: TooltipProps) — Supplemental, non-interactive description for one already labeled control. Supply a single child that forwards aria-describedby to its focusable DOM element.
Tooltip.content: ReactNode
Tooltip.children: ReactNode
Tooltip.variant?: 'chart' | 'hint'
Tooltip.onOpenChange?: ((open: boolean) => void)
Tooltip.align?: 'center' | 'end' | 'start'
Tooltip.placement?: 'bottom' | 'top'
Tooltip.followCursor?: boolean — Set false to keep a chart tooltip at its entry position while hovering one sample.
Tooltip.portalRoot?: RefObject<HTMLElement | null>
Tooltip.…: plus props inherited from React
TooltipProps (type, @altertable/data-app-react, @altertable/data-app-react/ui): = props listed as Tooltip.*
TooltipProvider (component, @altertable/data-app-react, @altertable/data-app-react/ui): (props: TooltipProviderProps) — Delay the first hover, then open nearby tooltips without waiting during the skip window. Keyboard focus always opens immediately. AppLayout provides this by default.
TooltipProvider.children: ReactNode
TooltipProvider.delay?: number
TooltipProvider.skipDelayDuration?: number
TooltipProviderProps (type, @altertable/data-app-react, @altertable/data-app-react/ui): = props listed as TooltipProvider.*
UpdatedAt (component, @altertable/data-app-react): (props: UpdatedAtProps)
UpdatedAt.timestamp: number
UpdatedAt.locale?: string
UpdatedAt.label?: string
UpdatedAt.children?: ReactNode
UpdatedAt.placement?: Placement
UpdatedAt.portalRoot?: RefObject<HTMLElement | null>
UpdatedAt.triggerProps?: HelpPopoverTriggerProps
UpdatedAt.panelProps?: HelpPopoverPanelProps
UpdatedAt.open?: boolean
UpdatedAt.onOpenChange?: ((open: boolean) => void)
UpdatedAt.timeZone?: string
UpdatedAtProps (type, @altertable/data-app-react): = props listed as UpdatedAt.*
useAppFilters (hook, @altertable/data-app-react/ui): <const Collection extends FilterCollection>(definitions: Collection): { values: FilterValues<Collection>; calendarRevision: number; set: <Key extends keyof Collection & string>(name: Key, value: FilterValues<Collection>[Key]) => void; ... 4 more ...; bind: <Key extends keyof Collection & string>(na… — URL is the source of truth for app filters; one update can change dependent values atomically.
useChartCursorGroup (hook, @altertable/data-app-react/ui): (): ChartLink — Deprecated: Use `useChartLink()`, which also links series highlight and zoom.
useChartLink (hook, @altertable/data-app-react/ui): (options?: ChartLinkOptions): ChartLink — A link for charts that move together.
useChartLink.options.resting?: ChartXValue | null — Where the link points while no reader does, such as at each frame of a replay. On a time axis, pass a `Date` or epoch milliseconds: a string names a category, even one that reads as a date.
useChartLinkPosition (hook, @altertable/data-app-react/ui): (link: ChartLink): string | number | null — Where a link points: a category, a number, or a time in epoch milliseconds, or `null`. Use it to show the moment under the pointer elsewhere on the page.
useDateFormatting (hook, @altertable/data-app-react, @altertable/data-app-react/ui): (options?: {…}): { locale: string; timeZone: string; } — Resolve date display defaults for custom charts and narrative. Explicit options override the view and app.
useDateFormatting.options.locale?: string
useDateFormatting.options.timeZone?: string
useDetailNavigation (hook, @altertable/data-app-react): (): DetailNavigation — Resolve a detail target from an interaction. The destination validates input before fetching.
useSvgId (hook, @altertable/data-app-react/ui): (): string — Stable React ID for SVG definitions and their URL references; safe with identifier prefixes.
useViewTab (hook, @altertable/data-app-react/ui): <View extends string>(views: readonly View[], fallback: View): [View, (key: string | number) => void] — Keep a page-level tab in `?_view=`; reserve `?_tab=` for the inspect sheet.
useWorldMapZoom (hook, @altertable/data-app-react/ui): (): WorldMapZoom — Zooms the `WorldMap` whose `overlay` the component is in, for controls of your own. `<WorldMapZoomControls />` covers the usual ones.
ViewSource (type, @altertable/data-app-react): <Data, Input> — A view's displayed data and input, or its loading state; widgets and bindings read it. Pending filter values are never a source.
ViewSource.loading: true [variant 1 of 2]
ViewSource.loading?: false [variant 2 of 2]
ViewSource.data: Data [variant 2 of 2]
ViewSource.input: Input [variant 2 of 2]
VisualizationProvider (component, @altertable/data-app-react/ui): (props: VisualizationProviderProps) — Sets rendering mode, menus and warning reporting for nested visualizations. Settings left out come from the nearest provider above.
VisualizationProvider.mode?: 'interactive' | 'static' — Static mode expands content, removes inner scrolling and disables motion. Default: 'interactive'.
VisualizationProvider.renderMenu?: MenuRenderer — Draws every menu that visualizations open. Defaults to `ActionMenu`.
VisualizationProvider.reportWarning?: WarningReporter — Receives data the visualizations could not draw and props that broke their contract.
VisualizationProvider.onReady?: (() => void) — Called after fonts settle, measured plots commit at their current size and still canvases draw, including after updates. Mount with final data and measurable containers.
VisualizationProvider.children: ReactNode
VisualizationProviderProps (type, @altertable/data-app-react/ui): = props listed as VisualizationProvider.*
VisualizationWidget (component, @altertable/data-app-react): <Row, Data, Input>(props: VisualizationWidgetProps<Row, Data, Input>)
VisualizationWidget.skeleton?: SkeletonContent
VisualizationWidget.headingLevel?: 2 | 3 | 4 | 5 | 6 — Document outline level. The widget title keeps the shared widget-heading appearance.
VisualizationWidget.annotationId?: string — Unique stable target for persisted feedback; overrides automatic evidence identity.
VisualizationWidget.count?: number — Result count beside the heading. Derive from the displayed result; zero is visible.
VisualizationWidget.description?: ReactNode — What the widget shows. It opens from the widget's menu, or stays under the title of a widget without `evidence`, which has no menu.
VisualizationWidget.records?: InspectionRecords — Lazy detail records rendered as the first inspection tab.
VisualizationWidget.action?: ReactNode
VisualizationWidget.status?: WidgetStatus — Reserved feedback slot; retain displayed content while refreshing or after failure.
VisualizationWidget.footer?: ReactNode — Footer controls, such as table pagination.
VisualizationWidget.children: (rows: readonly Row[], actions: ItemActions<Row>) => ReactNode [variant 1 of 2]
VisualizationWidget.dataset: Dataset<Data, Input, Row>
VisualizationWidget.source: ViewSource<NoInfer<Data>, NoInfer<Input>>
VisualizationWidget.title?: ReactNode
VisualizationWidget.actions?: ExplorationActions<NoInfer<Row>, NoInfer<Input>>
VisualizationWidget.breakdown?: BreakdownTarget<string>
VisualizationWidget.views: readonly VisualizationWidgetView<Row>[] [variant 2 of 2]
VisualizationWidget.viewLabel: string [variant 2 of 2]
VisualizationWidget.initialView?: string [variant 2 of 2]
VisualizationWidget.…: plus props inherited from React
VisualizationWidgetProps (type, @altertable/data-app-react): <Row, Data, Input> = props listed as VisualizationWidget.*
VisualizationWidgetView (type, @altertable/data-app-react): <Row>
VisualizationWidgetView.id: string — Stable, nonempty identity; unique within this widget.
VisualizationWidgetView.label: ReactNode
VisualizationWidgetView.render: (rows: readonly Row[], actions: ItemActions<Row>) => ReactNode
WarningKind (type, @altertable/data-app-react/ui): = 'authoring' | 'data'
WarningReporter (type, @altertable/data-app-react/ui): Where visualizations report data they could not draw and props that broke their contract. Data apps connect it to their diagnostics; other hosts may log or ignore.
WarningReporter.warn: (kind: WarningKind, name: string, message: string, identity: string) => void
WarningReporter.clear: (kind: WarningKind, name: string, identity: string) => void
WidgetEvidence (type, @altertable/data-app-react)
WidgetEvidence.empty?: AboutEmpty
WidgetEvidence.dataContext?: DataContext
WidgetEvidence.queries?: DisclosedQuery[]
WidgetEvidence.records?: InspectionRecords
WidgetEvidence.id: string
WidgetEvidence.glossaryIds: [string, ...string[]] [variant 1 of 2]
WidgetEvidence.queryNames?: string[] [variant 1 of 2]
WidgetEvidence.queryNames: [string, ...string[]] [variant 2 of 2]
WidgetEvidence.glossaryIds?: string[] [variant 2 of 2]
WidgetStatus (type, @altertable/data-app-react/ui): Idle keeps the same reserved space as refresh and failure. Initial loading belongs to skeletons.
WidgetStatus.kind: 'idle' [variant 1 of 3]
WidgetStatus.kind: 'updating' [variant 2 of 3]
WidgetStatus.message?: string [variants 2, 3 of 3]
WidgetStatus.kind: 'error' [variant 3 of 3]
WidgetStatus.onRetry?: (() => void) [variant 3 of 3]
WithFilterInput (type, @altertable/data-app/contract): <Filters, Input> = keyof Filters extends never ? Input : FilterInput<Filters> & Input — The full input of an operation with its own fields and optional filters.
WorldMap (component, @altertable/data-app-react/ui): <Row>(props: WorldMapProps<Row>) — Shows an amount per country as bubbles on a world map or a globe. Crowded countries share a bubble until people zoom in or press it.
WorldMap.loading?: boolean — Draws the visualization's shape, pulsing, at its final size until data arrives, so nothing moves when it does.
WorldMap.className?: string — A CSS class, for a page with its own styles.
WorldMap.valueFormat?: ChartValueFormat — How to write the values. Defaults to plain numbers.
WorldMap.country: RowField<Row, string | null | undefined> — The country's ISO 3166-1 alpha-2 code, such as "FR", or "GB" for the United Kingdom. Rows without a known code count as an unknown location: in the total, but not on the map.
WorldMap.label?: RowField<Row, string> — Names the country. Defaults to its English name.
WorldMap.value: RowField<Row, number> — A nonnegative amount that adds up across countries, such as visitors: crowded countries draw as one bubble with their total. Rank averages and rates in a ranked list instead.
WorldMap.unit: ChartUnit — What the values count, such as "visitors".
WorldMap.projection?: 'flat' | 'globe' — Lays the world `flat`, or wraps it around a `globe`, which shows one side at a time. Defaults to `flat`.
WorldMap.maxValue?: number — The value of a full-size bubble, to keep one scale across several maps or as the rows change. Defaults to the largest value.
WorldMap.inView?: string | null — The code of a country to bring into view: the globe turns to it, and a zoomed map slides to it. Defaults to the first selected country. Without one, a globe opens on the largest value.
WorldMap.daylightAt?: Date | null — Shades where it is night at this moment.
WorldMap.color?: string — The color of the values, as a CSS color.
WorldMap.rows: readonly Row[] — Rows to draw, in display order except on time axes.
WorldMap.ariaLabel: string
WorldMap.selected?: readonly string[] | RowField<Row, boolean> — Countries that read as chosen, such as the active filter; the others recede. A list of codes also holds for countries that have no row right now.
WorldMap.link?: ChartLink — Lights the country that linked charts point at by its code, such as the row of a `RankedList` whose `id` is the code, and brings it into view once the reader rests there.
WorldMap.pulses?: readonly WorldMapPulse[] — What is happening right now, such as visitors as they arrive. Each one pulses in its country for as long as it is listed.
WorldMap.height?: number | 'fill' | ((width: number) => number) — The drawing's height in pixels, a function of its width, or `fill` for the height of its parent, such as a full-screen panel. Defaults to half its width, within limits.
WorldMap.itemActions?: ItemActions<Row> — Actions for a country. A sole action, or the one marked `primary`, runs on press.
WorldMap.menu?: ((row: Row) => MenuSections) — More entries for a country's menu, after its actions and before copying.
WorldMap.renderMenu?: ((row: Row, request: MenuRequest) => ReactNode) — Draws a country's menu, in place of the provider's `renderMenu`.
WorldMap.tooltip?: ((reading: WorldMapReading<Row>) => ReactNode) — Draws the tooltip for a country or a crowd of them; the map places it. Render `<WorldMapTooltipContent reading={reading} />` inside to extend it.
WorldMap.tooltipClassName?: string — Styles the tooltip's surface, which floats over the page, outside the map.
WorldMap.overlay?: ReactNode — Laid over the map. Defaults to `<WorldMapZoomControls />` in its corner; render it inside to add to it. A static map says when its daylight is instead.
WorldMap.empty?: ReactNode — What to say when there is no data. Defaults to "No data"; `null` shows the plain world, such as behind something else.
WorldMap.fallback?: ReactNode — Stands in, under the overlay, for a map the browser can't draw; `null` for nothing. Defaults to a `RankedList` of the rows, without the overlay.
WorldMapCountry (type, @altertable/data-app-react/ui): <Row> — One country, with its values formatted.
WorldMapCountry.label: string
WorldMapCountry.value: number
WorldMapCountry.text: string — The value with its unit, such as "5,400 visitors".
WorldMapCountry.share: number — The fraction of every row's total, from 0 to 1.
WorldMapCountry.shareText: string — The share as a percentage, such as "54%".
WorldMapCountry.row: Row
WorldMapCountry.country: string — Its ISO 3166-1 alpha-2 code.
WorldMapProjection (type, @altertable/data-app-react/ui): = 'flat' | 'globe'
WorldMapProps (type, @altertable/data-app-react/ui): <Row> = props listed as WorldMap.*
WorldMapPulse (type, @altertable/data-app-react/ui): Something happening now in a country, such as a visitor who just arrived.
WorldMapPulse.id: string — A stable key, which also places the pulse near the country's middle.
WorldMapPulse.country: string — Its ISO 3166-1 alpha-2 code.
WorldMapReading (type, @altertable/data-app-react/ui): <Row> — What a tooltip reads: one country, or several drawn as one bubble because they are too close to tell apart until the map zooms in.
WorldMapReading.label: string
WorldMapReading.value: number
WorldMapReading.text: string — The value with its unit, such as "5,400 visitors".
WorldMapReading.share: number — The fraction of every row's total, from 0 to 1.
WorldMapReading.shareText: string — The share as a percentage, such as "54%".
WorldMapReading.kind: 'rows' [variant 1 of 2]
WorldMapReading.countries: readonly WorldMapCountry<Row>[] [variant 1 of 2] — Largest first.
WorldMapReading.row: Row [variant 2 of 2]
WorldMapReading.country: string [variant 2 of 2] — Its ISO 3166-1 alpha-2 code.
WorldMapReading.kind: 'row' [variant 2 of 2]
WorldMapTooltipContent (component, @altertable/data-app-react/ui): (props: WorldMapTooltipContentProps) — The map's own tooltip content, for custom tooltips that add to it.
WorldMapTooltipContent.reading: WorldMapReading<unknown>
WorldMapTooltipContentProps (type, @altertable/data-app-react/ui): = props listed as WorldMapTooltipContent.*
WorldMapZoom (type, @altertable/data-app-react/ui)
WorldMapZoom.limit: 'max' | 'min' | null — `min` shows the whole world, `max` is as close as the map gets, and `null` is in between.
WorldMapZoom.change: (change: 'fit' | 'in' | 'out') => void — Zooms a step `in` or `out`, or shows everything again with `fit`.
WorldMapZoomControls (component, @altertable/data-app-react/ui): (props: WorldMapZoomControlsProps) — Zooms the `WorldMap` whose `overlay` it is in, from its bottom corner.
WorldMapZoomControls.children?: ReactNode — More controls for the map, after the zoom buttons.
WorldMapZoomControls.className?: string
WorldMapZoomControlsProps (type, @altertable/data-app-react/ui): = props listed as WorldMapZoomControls.*
```
