/** Operation authoring and delivery contracts; portable across runtimes. */
export {
  parseTrue,
  parseCount,
  parseLabel,
  defineQueryNames,
  defineOperation,
  connectionCheck,
  dimensionFilter,
  parseDimensionSelection,
  parseFacetOptions,
  dimensionPredicate,
  numberFilter,
  booleanFilter,
  parseNumberSelection,
  parseBooleanSelection,
  searchFilter,
  choiceFilter,
  displayChoice,
  multiChoiceFilter,
  facetFilter,
} from '../authoring/contract.ts';
export type {
  ReportingPeriod,
  DateTimeRangeInput,
  DateTimeRangePolicy,
  RegisteredQuery,
  ConnectionOperation,
  QueryDefinition,
  QueryDefinitions,
  QueryMaxAge,
  QueryParameters,
  QueryParameterValue,
  QueryParameter,
  QueryValueType,
  QueryField,
  QueryProjections,
  QueryRow,
  QueryResult,
  DisclosedQuery,
  DataOperation,
  DimensionSelection,
  DimensionMember,
  DimensionOption,
  DimensionFilter,
  DimensionFilterOptions,
  NumberSelection,
  NumberOperator,
  NumberFilter,
  BooleanSelection,
  BooleanFilter,
  AppFilter,
  FilterValues,
  SearchFilter,
  ChoiceFilter,
  ChoiceOption,
  MultiChoiceFilter,
  FilterCollection,
  FilterPresentation,
  FacetFilter,
  FilterInput,
  DefinedOperation,
  FilterOperationDefinition,
  InputOperationDefinition,
  WithFilterInput,
} from '../authoring/contract.ts';
export type {
  SqlLakehouse,
  HostedLakehouse,
  OperationContext,
  DataOperations,
} from './operation-types.ts';

const sourceErrorBrand = Symbol.for('@altertable/data-app/DataSourceError');

export class DataSourceError extends Error {
  readonly [sourceErrorBrand] = true;
  queryName?: string;

  static override [Symbol.hasInstance](value: unknown): boolean {
    return (
      value instanceof Error &&
      (value as { [sourceErrorBrand]?: unknown })[sourceErrorBrand] === true
    );
  }

  constructor(
    public readonly reason:
      | 'unauthorized'
      | 'forbidden'
      | 'rate_limited'
      | 'query_rejected'
      | 'unavailable',
    public readonly status?: number,
    /** `cause` stays on the server or host for logs; responses carry only the reason. */
    options?: ErrorOptions
  ) {
    super(`Data source ${reason}${status ? ` (${status})` : ''}.`, options);
    this.name = 'DataSourceError';
  }
}

export {
  createMessageRouter,
  defineMessageRoute,
  defineDataOperationRoute,
  MessageRoutingError,
  dataAppRoutes,
  navigationUpdateRoute,
  registeredQueryRoute,
} from './messages.ts';
export type {
  MessageContext,
  RoutedMessage,
  MessageDispatcher,
  MessageTransport,
  MessageRoute,
  MessageRoutes,
  MessageInput,
  MessageHandlers,
  MessageOutput,
  OperationContracts,
  DataQueryInput,
  DataQueryBody,
  DataOperationRoute,
  NavigationUpdate,
  RegisteredQueryInput,
} from './messages.ts';
export type { TransportResponse } from './bridge.ts';

export {
  annotationDraftRoute,
  annotationModeRoute,
  annotationEditorStateRoute,
  annotationSendRoute,
  annotationUpdateRoute,
  parseDataAppAnnotationDraft,
} from './annotations.ts';
export type {
  DataAppAnnotationDraft,
  DataAppAnnotationPresentation,
} from './annotations.ts';

export {
  parseExternalUrl,
  resolveExternalLinkTarget,
  type ExternalLinkTarget,
  type ExternalLinkModifiers,
  openExternalLinkRoute,
  type OpenExternalLink,
  type ExternalLinkResult,
} from './external-link.ts';
export {
  dateTimeRangeFilter,
  queryDateTimeRangeParams,
  dateTimeRangePresets,
  type DateTimeRangePreset,
  type DateTimeRangeFilter,
  type DateTimeRangeFilterOptions,
  type DateTimeRangeComparison,
  type DateTimeRangeSelection,
} from '../authoring/contract.ts';
export {
  parseDateTimeRange,
  serializeDateTimeRange,
  resolveDateTimeRange,
  formatDateTimeRange,
  formatDateTimeBound,
  parseDateTimeBound,
} from '../authoring/contract.ts';
export type {
  DateTimeRange,
  ResolvedDateTimeRange,
  AbsoluteOrRelativeDateTime,
  RelativeDateTime,
} from '../authoring/contract.ts';

export {
  dateTimeRangeSql,
  resolvedDateTimeRangeParams,
} from '../authoring/contract.ts';
