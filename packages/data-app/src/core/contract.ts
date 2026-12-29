/** Operation authoring and delivery contracts; portable across runtimes. */
export * from '../authoring/contract.ts';
export type {
  SqlLakehouse,
  HostedLakehouse,
  OperationContext,
  DataOperations,
  OperationContracts,
  DataQueryInput,
  DataQueryBody,
  TransportResponse,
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
  DataOperationRoute,
  RegisteredQueryInput,
} from './messages.ts';
export type { NavigationUpdate } from './navigation.ts';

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

export { openQueryRoute, type OpenQuery } from './open-query.ts';
export { inlineQueryParameters } from './parameter-sql.ts';
