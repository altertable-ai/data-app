/** Direct UI composition: charts, controls, frames, and overlays. Requests use declared views from /react. */
export { DataAppProvider } from '../mount.tsx';
export { isPlainKeyEvent } from './keyboard.ts';
export { GettingStarted } from './GettingStarted.tsx';
export type { GettingStartedProps } from './GettingStarted.tsx';
export { DataWidget } from './DataWidget.tsx';
export type { WidgetStatus } from './RequestHint.tsx';
export type { DataWidgetProps } from './DataWidget.tsx';
export {
  DataTable,
  DataTableEmptyRow,
  DataTableTimestamp,
  DataTableShare,
} from './DataTable.tsx';
export type {
  DataTableProps,
  DataTableSearch,
  DataTableEmptyRowProps,
  DataTableTimestampProps,
  DataTableShareProps,
} from './DataTable.tsx';
export { DimensionPicker } from './DimensionPicker.tsx';
export { LiveControl } from './LiveControl.tsx';
export type { LiveControlProps, LiveIntervalSeconds } from './LiveControl.tsx';
export { useAppFilters } from './app-filters.ts';
export { SearchField } from './SearchField.tsx';
export type { SearchFieldProps } from './SearchField.tsx';
export { searchItems, matchSearchText } from './searchItems.ts';
export type {
  SearchAttribute,
  SearchHit,
  SearchItemsOptions,
  SearchMatchValue,
  SearchRange,
} from './searchItems.ts';
export { SearchMatch } from './SearchMatch.tsx';
export type { SearchMatchProps } from './SearchMatch.tsx';
export { ShimmerText } from './ShimmerText.tsx';
export type { ShimmerTextProps } from './ShimmerText.tsx';
export { ChoicePicker } from './ChoicePicker.tsx';
export type { ChoiceOption, ChoicePickerProps } from './ChoicePicker.tsx';
export {
  MenuTrigger,
  MenuButton,
  MenuPopover,
  Menu,
  MenuItem,
  MenuSection,
  MenuSeparator,
} from '@altertable/data-app-visualization/internal';
export type {
  MenuTriggerProps,
  MenuPopoverProps,
  MenuProps,
  MenuItemProps,
} from '@altertable/data-app-visualization/internal';
export { GradientScroll } from '@altertable/data-app-visualization/internal';
export type { GradientScrollProps } from '@altertable/data-app-visualization/internal';
export {
  Tabs,
  TabList,
  Tab,
  TabPanels,
  TabPanel,
  useViewTab,
} from './Tabs.tsx';
export { GlossaryExplanation } from './GlossaryExplanation.tsx';
export type { GlossaryExplanationProps } from './GlossaryExplanation.tsx';
export { GlossaryDefinition } from './GlossaryDefinition.tsx';
export type { GlossaryDefinitionProps } from './GlossaryDefinition.tsx';
export { AboutData } from './AboutData.tsx';
export type {
  AboutDataProps,
  AboutEmpty,
  AboutSubject,
  AboutTab,
} from './AboutData.tsx';
export { Checkbox } from './Checkbox.tsx';
export type { CheckboxProps } from './Checkbox.tsx';
export { AppIcon } from '@altertable/data-app-visualization/internal';
export type { AppIconName } from '@altertable/data-app-visualization/internal';
export type { AppIconProps } from '@altertable/data-app-visualization/internal';
export { Sheet } from './Sheet.tsx';
export type { SheetProps } from './Sheet.tsx';
export { HelpPopover } from './HelpPopover.tsx';
export type { HelpPopoverProps } from './HelpPopover.tsx';
export { injectDataAppStyles } from '../styles.ts';
export {
  Tooltip,
  TooltipProvider,
} from '@altertable/data-app-visualization/internal';
export type {
  TooltipProps,
  TooltipProviderProps,
} from '@altertable/data-app-visualization/internal';

export { Chart, ChartToolbarContent } from '@altertable/data-app-visualization';
export type {
  ChartProps,
  ChartRange,
  ChartToolbarState,
  RowField,
  ChartReference,
  ChartGroupedSeries,
  ChartSeries,
  ChartValueFormat,
  ChartUnit,
  ChartCallout,
  ChartXValue,
} from '@altertable/data-app-visualization';
export {
  useChartLink,
  useChartLinkPosition,
} from '@altertable/data-app-visualization';
export type {
  ChartLink,
  ChartLinkOptions,
  DataStateProps,
} from '@altertable/data-app-visualization';
export { LineChart } from '@altertable/data-app-visualization';
export type {
  LineChartProps,
  LineChartItem,
} from '@altertable/data-app-visualization';
export { AreaChart } from '@altertable/data-app-visualization';
export type {
  AreaChartProps,
  AreaChartItem,
} from '@altertable/data-app-visualization';
export {
  PieChart,
  PieCenter,
  PieTooltipContent,
} from '@altertable/data-app-visualization';
export type {
  PieChartProps,
  PieReading,
  PieCenterState,
  PieTooltipContentProps,
} from '@altertable/data-app-visualization';
export {
  ScatterChart,
  ScatterTooltipContent,
} from '@altertable/data-app-visualization';
export type {
  ScatterChartProps,
  ScatterReading,
  ScatterTooltipContentProps,
} from '@altertable/data-app-visualization';
export { BarChart } from '@altertable/data-app-visualization';
export {
  BeeswarmChart,
  BeeswarmTooltipContent,
} from '@altertable/data-app-visualization';
export type {
  BeeswarmChartProps,
  BeeswarmReading,
  BeeswarmTooltipContentProps,
} from '@altertable/data-app-visualization';
export {
  WorldMap,
  WorldMapTooltipContent,
  WorldMapZoomControls,
  useWorldMapZoom,
} from '@altertable/data-app-visualization';
export type {
  WorldMapCountry,
  WorldMapProjection,
  WorldMapProps,
  WorldMapPulse,
  WorldMapReading,
  WorldMapTooltipContentProps,
  WorldMapZoom,
  WorldMapZoomControlsProps,
} from '@altertable/data-app-visualization';
export {
  Heatmap,
  HeatmapTooltipContent,
  ChartFrame,
  ChartAxis,
  ColorLegend,
  ChartReferenceLine,
  PlotLabel,
  scaleLinear,
  scaleBand,
  scaleTime,
  colorScale,
  linePath,
  areaPath,
  spreadLabels,
} from '@altertable/data-app-visualization';
export type {
  HeatmapProps,
  HeatmapReading,
  HeatmapTooltipContentProps,
  ChartFrameProps,
  ChartFrameState,
  ChartMarkProps,
  ChartGroupProps,
  ChartAxisProps,
  ChartAxisScale,
  ChartAxisValue,
  ColorLegendProps,
  ChartReferenceLineProps,
  PlotLabelProps,
  LinearScale,
  LinearScaleOptions,
  PathPoint,
  SpreadLabelsOptions,
  BandScale,
  BandScaleOptions,
  TimeScale,
  TimeScaleOptions,
  ColorScale,
  ColorScaleOptions,
} from '@altertable/data-app-visualization';
export { Breakdown } from '@altertable/data-app-visualization';
export type { BreakdownProps } from '@altertable/data-app-visualization';
export { useChartCursorGroup } from '@altertable/data-app-visualization';
export type { ChartCursorGroup } from '@altertable/data-app-visualization';
export type {
  BarChartProps,
  BarChartItem,
} from '@altertable/data-app-visualization';

export type { CsvExport, CsvTable } from './csv-export.ts';
export type {
  TableWidgetColumn,
  TableCellState,
  TableCellValue,
  TableColumnVisibility,
  TableSort,
  TableSortDirection,
  TableFilters,
  TableColumnFilter,
} from './TableWidget.tsx';

export type { DataReading, MetricReading } from '@altertable/data-app/internal';

export type {
  DataAppStyle,
  DataAppStyleToken,
  DataAppStyleHooks,
} from '../style-contract.ts';

export { Select } from './Select.tsx';
export type { SelectProps } from './Select.tsx';
export { RadioGroup, Radio, SegmentedControl } from './RadioGroup.tsx';
export type {
  RadioGroupProps,
  RadioProps,
  SegmentedControlProps,
} from './RadioGroup.tsx';
export { CheckboxGroup } from './CheckboxGroup.tsx';
export type { CheckboxGroupProps } from './CheckboxGroup.tsx';
export { NumberField, NumberRangeField } from './NumberField.tsx';
export type {
  NumberFieldProps,
  NumberRangeFieldProps,
  NumberRange,
} from './NumberField.tsx';
export { FilterBar } from './FilterBar.tsx';
export type { FilterBarProps } from './FilterBar.tsx';
export { ControlBar } from './ControlBar.tsx';
export type { ControlBarProps } from './ControlBar.tsx';
export { FilterActions } from './FilterActions.tsx';
export type { FilterActionsProps } from './FilterActions.tsx';

export { NumberFilterPicker } from './NumberFilterPicker.tsx';
export type { NumberFilterPickerProps } from './NumberFilterPicker.tsx';

export { ComposedChart } from './ComposedChart.tsx';
export type {
  ComposedChartProps,
  ComposedChartLegendProps,
} from './ComposedChart.tsx';

export { ChartLegend } from '@altertable/data-app-visualization';
export {
  chartColor,
  chartPaletteColor,
  divergingColors,
  textColorOn,
} from '@altertable/data-app-visualization';
export type {
  DivergingColorsOptions,
  ChartLegendProps,
  ChartLegendItemProps,
  ChartLegendMarkerProps,
  ChartLegendLabelProps,
  ChartLegendMarkerKind,
} from '@altertable/data-app-visualization';

export { FunnelChart } from '@altertable/data-app-visualization';
export type {
  FunnelChartProps,
  FunnelChartStep,
  FunnelChartSeries,
} from '@altertable/data-app-visualization';
export { RetentionChart } from '@altertable/data-app-visualization';
export type {
  RetentionChartProps,
  RetentionChartPeriod,
  RetentionChartPoint,
  RetentionChartSeries,
} from '@altertable/data-app-visualization';
export {
  JourneyChart,
  JourneyCardContent,
} from '@altertable/data-app-visualization';
export type {
  JourneyChartProps,
  JourneyChartStep,
  JourneyCardContentProps,
  JourneyChartPath,
} from '@altertable/data-app-visualization';

export { useSvgId } from './useSvgId.ts';

export { SearchTypeahead } from './SearchTypeahead.tsx';
export type {
  SearchTypeaheadProps,
  SearchSuggestion,
} from './SearchTypeahead.tsx';

export { SectionHeading } from './SectionHeading.tsx';
export type { SectionHeadingProps } from './SectionHeading.tsx';
export { DateDisplay } from './DateDisplay.tsx';
export type { DateDisplayProps } from './DateDisplay.tsx';
export { useDateFormatting } from '../date-formatting.ts';

export {
  VisualizationProvider,
  ActionMenu,
  ChartTooltipContent,
  FunnelFlow,
  RankedList,
  Table,
} from '@altertable/data-app-visualization';
export type {
  VisualizationProviderProps,
  WarningReporter,
  WarningKind,
  ChartMark,
  MenuRenderer,
  MenuRequest,
  MenuAnchor,
  MenuSections,
  MenuEntry,
  MenuAction,
  MenuSubmenu,
  MenuCheckboxes,
  ChartReading,
  ChartReadingValue,
  ChartTooltipContentProps,
  FunnelFlowProps,
  RankedListHeadings,
  RankedListProps,
  TableColumn,
  TableTextColumn,
  TableNumberColumn,
  TableDateTimeColumn,
  TableProps,
} from '@altertable/data-app-visualization';
export { ExplorationActionControl } from '@altertable/data-app-visualization/internal';
export type {
  ExplorationAction,
  ItemActions,
} from '@altertable/data-app-visualization/internal';
export type { ExplorationActionControlProps } from '@altertable/data-app-visualization/internal';

export {
  dateTimeRangeFilter,
  dateTimeRangePresets,
  type DateTimeRangePreset,
  type DateTimeRangePresetEntry,
  type DateTimeRangePresetGroup,
  type DateTimeRangeFilter,
  type DateTimeRangeFilterOptions,
  type DateTimeRangeComparison,
  type DateTimeRangeSelection,
} from './app-filters.ts';

export {
  DateTimeRangePicker,
  type DateTimeRangePickerProps,
} from './DateTimeRangePicker.tsx';

export { Notice } from './Notice.tsx';
export type { NoticeProps } from './Notice.tsx';
