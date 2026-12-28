/** Shared implementation for the coordinated data-app packages; not an app authoring API. */
export {
  dateTimeFormat,
  numberFormat,
  relativeTimeFormat,
} from './core/intl-cache.ts';
export { offeredTables } from './core/actions.ts';
export { downloadBlob } from './client/download.ts';
export { localFrameBridge } from './client/iframe.ts';
export { createBridgeEndpoint } from './core/bridge-endpoint.ts';
export {
  type BridgeDiagnostic,
  type BridgeEventMessage,
  MAX_PENDING,
  PARENT_PARAM,
  REQUEST_TIMEOUT_MS,
  validId,
} from './core/bridge.ts';
export {
  type DataView,
  type DisplayedSnapshot,
  displayedSnapshot,
  resolveDataView,
} from './core/data-view.ts';
export {
  type DimensionSelectionFilter,
  type DimensionValue,
  dimensionMemberKey,
} from './core/dimension.ts';
export { numberOperatorLabels } from './core/filters.ts';
export {
  assertAuthoring,
  assertInput,
  invariant,
  isAuthoringError,
  isInvariantError,
} from './core/invariant.ts';
export { isRecord } from './core/record.ts';
export { maxAgeMilliseconds, referenceStep } from './core/queries.ts';
export { floorReference } from './core/date-time-range-contract.ts';
export {
  type DataAppPresentation,
  isDataAppPresentation,
} from './core/presentation.ts';
export {
  type DataReading,
  type MetricReading,
  type MetricValues,
} from './core/reading.ts';
export { randomUuid } from './core/uuid.ts';
export {
  type AppFilter,
  type FilterValues,
  type ChoiceOption,
  type ChoiceFilter,
  type HistoryMode,
  type FilterCollection,
  defineAppFilters,
} from './core/app-filters.ts';
export { KEY_SEPARATOR } from './core/keys.ts';

export {
  combineOperationFilters,
  dateFilterName,
  resolveFilterInput,
  type FilterInput,
} from './core/operation-filters.ts';

export { REGISTERED_QUERY_ID_PATTERN, type IsUnion } from './core/queries.ts';
export { unsupportedParameterReference } from './core/parameter-sql.ts';

export { facetSource, type FacetFilter } from './core/facets.ts';

export {
  dimensionSource,
  type SourceDimensionFilter,
} from './core/dimension-source.ts';
export { failureAction, parseAppDiagnosticReport } from './core/diagnostics.ts';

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
  type DateTimeRangeRequest,
} from './core/date-time-filter.ts';
export { fixedUnitMilliseconds } from './core/time-units.ts';
export { relativeUnits } from './core/date-time-range-value.ts';

export {
  isWidgetId,
  readWidgetId,
  reportWidgetCapture,
  readWidgetCaptureRequest,
  type DataAppWidgetCaptureState,
  type WidgetCaptureRenderState,
} from './core/widget-capture.ts';

export { APP_URL_KEY_PREFIX, appUrlKeys } from './core/app-url-keys.ts';
export { hostHasLogger, getDataAppLogger } from './client/iframe.ts';
