import {
  type DataAppAction,
  type DataAppActions,
  type DataAppLogger,
} from '@altertable/data-app/client';
import {
  type DataAppAnnotationPresentation,
  MessageRoutingError,
  type MessageDispatcher,
} from '@altertable/data-app/contract';
import {
  randomUuid,
  readWidgetId,
  createBridgeEndpoint,
  type DataAppPresentation,
  type DataAppWidgetCaptureState,
  MAX_PENDING,
  REQUEST_TIMEOUT_MS,
  validId,
  type BridgeDiagnostic,
  type BridgeEventMessage,
} from '@altertable/data-app/internal';

import { createContentSizing } from './content-sizing.ts';
import { type DataAppRepairSession } from './repair.ts';

export type DataAppConnection =
  | { type: 'origin'; origin: string }
  | { type: 'opaque'; token: string };
export type DataAppStatus =
  | 'connecting'
  | 'connected'
  | 'ready'
  | 'failed'
  | 'disconnected';
/** Delivery metadata only; never tokens or payloads. `durationMs` measures host handling of a request, reported on its result or error. */
export type DataAppDiagnostic = BridgeDiagnostic & { durationMs?: number };

export type DataAppHost = {
  dispose: () => void;
  setPresentation: (presentation?: DataAppPresentation) => void;
  setLogger: (logger?: DataAppLogger) => void;
  /** Replaces the focused capture listener; `undefined` stops capture reporting. */
  setWidgetCaptureListener: (
    listener?: (capture: DataAppWidgetCaptureState | undefined) => void
  ) => void;
  /** Runs an action the app offered through `onActionsChange`; ignored while disconnected.
   * Call it from a user gesture so `presentStory` can show the frame fullscreen. */
  runAction: (action: DataAppAction) => void;
};

export type DataAppHostOptions = {
  iframe: HTMLIFrameElement;
  repair?: { session: DataAppRepairSession; revision: string };
  presentation?: DataAppPresentation;
  logger?: DataAppLogger;
  onStatusChange?: (status: DataAppStatus) => void;
  onDiagnostic?: (event: DataAppDiagnostic) => void;
  /** The page actions the connected app offers; empty while disconnected or when it offers none. */
  onActionsChange?: (actions: DataAppActions) => void;
  /** Focused capture state for the current URL and frame, or `undefined` when unavailable.
   * Use `sizing: 'content'` so the bridge can report a fitted `ready` state. */
  onWidgetCaptureChange?: (
    capture: DataAppWidgetCaptureState | undefined
  ) => void;
  onMessage: MessageDispatcher;
};

export type DataAppConnectionOptions = DataAppHostOptions & {
  connection: DataAppConnection;
  javascript?: string;
  window?: Window;
};

type FocusableElement = Element & HTMLOrSVGElement;

/** HTML and SVG elements can take focus; checked by shape so frames from other realms qualify. */
function isFocusable(element: Element): element is FocusableElement {
  return 'focus' in element;
}

/** The bridge owns delivery and cancellation; the routed handler owns validation, authorization and execution. */
export function attachDataAppConnection({
  iframe,
  connection,
  javascript,
  presentation,
  logger,
  onStatusChange,
  onDiagnostic,
  onActionsChange,
  onWidgetCaptureChange: initialCaptureListener,
  onMessage,
  repair,
  window: host = window,
}: DataAppConnectionOptions): DataAppHost {
  const frameOrigin = connection.type === 'origin' ? connection.origin : 'null';
  if (
    connection.type === 'origin' &&
    new URL(frameOrigin).origin !== frameOrigin
  )
    throw new Error('Expected an exact frame origin.');
  if (connection.type === 'opaque' && !validId(connection.token))
    throw new Error('Invalid sandbox token.');
  let token = connection.type === 'opaque' ? connection.token : undefined;
  const targetOrigin = connection.type === 'opaque' ? '*' : frameOrigin;
  let currentPresentation: DataAppPresentation | undefined;
  let presentationIdentity: string | undefined;
  let contentSizingFailed = false;
  let annotationDismissal: DataAppAnnotationPresentation['dismissal'];
  let disposed = false;
  let documentId: string | undefined;
  let sessionId: string | undefined;
  let repairLease = repair?.session.connect(repair.revision);
  const unsubscribeRepair = repair?.session.subscribe(() => publishState());
  const pending = new Map<string, AbortController>();
  let actions: DataAppActions = {};
  let actionsIdentity = '{}';
  // Set while a story this bridge opened shows the iframe fullscreen.
  let ownsFullscreen = false;
  // The host control that ran `presentStory`; it regains focus when that story closes.
  let storyLauncher: FocusableElement | undefined;
  const parentDocument = iframe.ownerDocument;
  const requestStartedAt = new Map<string, number>();

  function reportDiagnostic(event: BridgeDiagnostic) {
    if (!onDiagnostic) return;
    if (event.direction === 'drop' || !event.id) return onDiagnostic(event);
    switch (event.type) {
      case 'bridge:request':
        if (
          !requestStartedAt.has(event.id) &&
          requestStartedAt.size < MAX_PENDING * 2
        )
          requestStartedAt.set(event.id, host.performance.now());
        break;
      case 'bridge:cancel':
        requestStartedAt.delete(event.id);
        break;
      case 'bridge:result':
      case 'bridge:error': {
        const startedAt = requestStartedAt.get(event.id);
        requestStartedAt.delete(event.id);
        if (startedAt !== undefined)
          return onDiagnostic({
            ...event,
            durationMs: Math.round(host.performance.now() - startedAt),
          });
        break;
      }
      default:
        // Other events carry no request timing.
        break;
    }
    onDiagnostic(event);
  }

  let captureListener = initialCaptureListener;
  /** One request per URL with `?_widget=`; `widgetId` is null for an invalid link. */
  let captureRequest:
    | { search: string; id: string; widgetId: string | null }
    | undefined;
  let publishedCapture: DataAppWidgetCaptureState | undefined;

  function publishCapture(capture: DataAppWidgetCaptureState | undefined) {
    if (capture === publishedCapture) return;
    if (
      capture?.state === 'loading' &&
      publishedCapture?.state === 'loading' &&
      capture.widgetId === publishedCapture.widgetId
    )
      return;
    publishedCapture = capture;
    captureListener?.(capture);
  }

  function resetCapture() {
    captureRequest = undefined;
    publishCapture(undefined);
  }

  /** Returns the request for this search, starting a new one when the search changed. */
  function captureRequestFor(search: string) {
    if (!captureListener) return undefined;
    if (captureRequest?.search === search) return captureRequest;
    resetCapture();
    const widgetId = readWidgetId(new URLSearchParams(search));
    if (widgetId !== undefined)
      captureRequest = { search, id: randomUuid(), widgetId };
    return captureRequest;
  }

  function hostState() {
    let presentation =
      currentPresentation?.annotations && annotationDismissal
        ? {
            ...currentPresentation,
            annotations: {
              ...currentPresentation.annotations,
              dismissal: annotationDismissal,
            },
          }
        : currentPresentation;
    if (presentation && contentSizingFailed)
      presentation = { ...presentation, sizing: 'frame' };
    const search = host.location.search;
    const request = captureRequestFor(search);
    return {
      search,
      ...(request ? { widgetCaptureRequest: request.id } : {}),
      hash: host.location.hash,
      ...(presentation ? { presentation } : {}),
      logging: logger !== undefined,
      repair: repair?.session.snapshot().status,
    };
  }

  function setLogger(value: DataAppLogger | undefined) {
    if (disposed || value === logger) return;
    const wasEnabled = logger !== undefined;
    logger = value;
    if (wasEnabled !== (logger !== undefined)) publishState();
  }

  function setWidgetCaptureListener(
    value:
      | ((capture: DataAppWidgetCaptureState | undefined) => void)
      | undefined
  ) {
    if (disposed || value === captureListener) return;
    const wasEnabled = captureListener !== undefined;
    if (!value) resetCapture();
    captureListener = value;
    if (wasEnabled !== (value !== undefined)) publishState();
  }

  function setPresentation(value: DataAppPresentation | undefined) {
    if (disposed) return;
    const identity = value === undefined ? undefined : JSON.stringify(value);
    if (identity === presentationIdentity) return;
    presentationIdentity = identity;
    const previousSizing = currentPresentation?.sizing;
    currentPresentation =
      identity === undefined
        ? undefined
        : (JSON.parse(identity) as DataAppPresentation);
    if (previousSizing !== currentPresentation?.sizing) {
      contentSizingFailed = false;
      resetCapture();
    }
    contentSizing.setEnabled(
      currentPresentation?.sizing === 'content' && !contentSizingFailed
    );
    publishState();
  }

  function publishActions(next: DataAppActions) {
    const identity = JSON.stringify(next);
    if (identity === actionsIdentity) return;
    actionsIdentity = identity;
    const wasPresenting = actions.presentStory?.presenting === true;
    actions = next;
    if (!next.presentStory?.presenting) {
      // Focus cannot return to the host page until it leaves fullscreen.
      const exited = exitStoryFullscreen();
      if (wasPresenting) void exited.then(restoreStoryLauncher);
    }
    onActionsChange?.(next);
  }

  function runAction(action: DataAppAction) {
    if (disposed || !sessionId) return;
    if (
      action.type === 'presentStory' &&
      actions.presentStory?.enabled &&
      !actions.presentStory.presenting
    ) {
      storyLauncher = focusedHostControl();
      enterStoryFullscreen();
      // The frame cannot take focus from the host, so move keyboard users to the story.
      iframe.focus({ preventScroll: true });
    }
    if (action.type === 'aboutData' && actions.aboutData?.enabled)
      iframe.focus({ preventScroll: true });
    send('actionRun', { action });
  }

  function focusedHostControl() {
    const active = parentDocument.activeElement;
    return active &&
      active !== iframe &&
      active !== parentDocument.body &&
      isFocusable(active)
      ? active
      : undefined;
  }

  /** Returns focus only from the frame or nowhere, never from a control the reader moved to. */
  function restoreStoryLauncher() {
    const launcher = storyLauncher;
    storyLauncher = undefined;
    const active = parentDocument.activeElement;
    if (
      launcher?.isConnected &&
      (active === null || active === iframe || active === parentDocument.body)
    )
      launcher.focus({ preventScroll: true });
  }

  /** Stories fill the screen as they do standalone; the frame alone cannot without its own gesture. */
  function enterStoryFullscreen() {
    if (!parentDocument.fullscreenEnabled || parentDocument.fullscreenElement)
      return;
    iframe.requestFullscreen().then(
      () => {
        ownsFullscreen = true;
      },
      // Keep the story available when fullscreen is denied.
      () => {}
    );
  }

  function exitStoryFullscreen(): Promise<void> {
    if (!ownsFullscreen) return Promise.resolve();
    ownsFullscreen = false;
    return parentDocument.fullscreenElement === iframe
      ? parentDocument.exitFullscreen().catch(() => {})
      : Promise.resolve();
  }

  function closeStoryOnFullscreenExit() {
    if (!ownsFullscreen || parentDocument.fullscreenElement === iframe) return;
    ownsFullscreen = false;
    if (actions.presentStory?.presenting && sessionId)
      send('actionRun', { action: { type: 'closeStory' } });
  }

  function cancelAll() {
    for (const controller of pending.values()) controller.abort();
    pending.clear();
    requestStartedAt.clear();
  }

  const endpoint = createBridgeEndpoint({
    role: 'host',
    origin: frameOrigin,
    source: () => iframe.contentWindow,
    opaque: connection.type === 'opaque',
    context: () => ({ documentId, sessionId, token }),
    post: message => iframe.contentWindow?.postMessage(message, targetOrigin),
    diagnostic: reportDiagnostic,
    invalidRequest: id => {
      if (pending.has(id)) return;
      if (pending.size >= MAX_PENDING)
        error(id, 'bridge_busy', 'Too many pending data requests.');
      else error(id, 'invalid_message', 'Invalid message route.');
    },
    handlers: {
      ready(message) {
        if (message.documentId !== documentId) {
          cancelAll();
          publishActions({});
          resetCapture();
          if (documentId)
            repairLease = repair?.session.connect(repair.revision);
          documentId = message.documentId;
          sessionId = randomUuid();
          contentSizingFailed = false;
          contentSizing.setEnabled(currentPresentation?.sizing === 'content');
        }
        onStatusChange?.('connected');
        if (disposed) return;
        send('initialize', { state: hostState() });
        // oxlint-disable-next-line typescript/no-unnecessary-condition -- send() reports diagnostics to a callback that can dispose the host; narrowing does not see that.
        if (disposed) return;
        contentSizing.connected();
        if (javascript !== undefined) send('scriptLoad', { javascript });
      },
      runtimeLog({ payload }) {
        try {
          logger?.[payload.method](...payload.args);
        } catch {
          // A host logger failure must not break bridge delivery.
        }
      },
      runtimeReady() {
        onStatusChange?.('ready');
      },
      runtimeError() {
        resetCapture();
        onStatusChange?.('failed');
      },
      actionsUpdate({ actions }) {
        publishActions(actions);
      },
      runtimeResize({ height }) {
        contentSizing.resize(height);
        if (
          publishedCapture?.state === 'ready' &&
          !contentSizing.fits(publishedCapture.height)
        ) {
          publishCapture({
            state: 'loading',
            widgetId: publishedCapture.widgetId,
          });
        }
      },
      widgetCapture({ captureRequest: requestId, capture }) {
        if (
          captureRequest?.id !== requestId ||
          captureRequest.search !== host.location.search
        )
          return;
        if (
          'widgetId' in capture &&
          capture.widgetId !== captureRequest.widgetId
        )
          return;
        if (capture.state === 'ready' && !contentSizing.fits(capture.height))
          return;
        publishCapture(capture);
      },
      request(message) {
        void request(message);
      },
      cancel(message) {
        pending.get(message.id)?.abort();
        pending.delete(message.id);
      },
      disconnect() {
        resetCapture();
        cancelAll();
        publishActions({});
        documentId = undefined;
        sessionId = undefined;
        onStatusChange?.('disconnected');
      },
    },
  });
  const send = endpoint.send;
  const receive = endpoint.receive;
  const contentSizing = createContentSizing({
    iframe,
    window: host,
    publish(insets) {
      if (!disposed && sessionId) send('viewportUpdate', insets);
    },
    fallback() {
      contentSizingFailed = true;
      contentSizing.setEnabled(false);
      resetCapture();
      publishState();
    },
  });

  function error(
    id: string,
    code: string,
    message: string,
    requestId?: string
  ) {
    send('error', { id, code, message, requestId });
  }

  async function request(message: BridgeEventMessage<'request'>) {
    const id = message.id;
    if (pending.has(id)) return;
    if (pending.size >= MAX_PENDING)
      return error(id, 'bridge_busy', 'Too many pending data requests.');
    try {
      const body = JSON.stringify(message.payload);
      // PNG annotation captures have a separate validated 256 KiB image budget.
      const limit =
        message.route === 'annotation:draft'
          ? 384_000
          : message.route === 'diagnostics:report' ||
              message.route === 'diagnostics:repair'
            ? 64_000
            : 16_384;
      if (
        message.payload !== undefined &&
        (typeof body !== 'string' || body.length > limit)
      )
        throw new Error('Invalid payload');
    } catch {
      return error(
        id,
        'invalid_payload',
        'The message payload is invalid or too large.'
      );
    }
    const controller = new AbortController();
    pending.set(id, controller);
    const timer = setTimeout(() => {
      if (pending.get(id) !== controller) return;
      pending.delete(id);
      controller.abort();
      error(id, 'timeout', 'The data request timed out.');
    }, REQUEST_TIMEOUT_MS);
    controller.signal.addEventListener('abort', () => clearTimeout(timer), {
      once: true,
    });
    try {
      const response =
        message.route === 'diagnostics:report'
          ? (repairLease?.report(message.payload), null)
          : message.route === 'diagnostics:repair'
            ? (repairLease?.report(message.payload, false),
              await repairLease?.requestRepair(),
              null)
            : await onMessage(
                { route: message.route, payload: message.payload },
                { signal: controller.signal }
              );
      // The app learns its new capture request only from published host state.
      if (
        message.route === 'navigation:update' &&
        captureListener &&
        captureRequest?.search !== host.location.search
      )
        publishState();
      if (pending.get(id) === controller) send('result', { id, response });
    } catch (failure) {
      if (pending.get(id) === controller) {
        if (failure instanceof MessageRoutingError)
          error(id, failure.code, failure.message, failure.requestId);
        else
          error(
            id,
            'request_failed',
            'The message request failed. Retry the request.'
          );
      }
    } finally {
      clearTimeout(timer);
      if (pending.get(id) === controller) pending.delete(id);
    }
  }

  function publishState() {
    if (disposed || !sessionId) return;
    send('stateUpdate', { state: hostState() });
  }

  function publishAnnotationDismissal(event: MouseEvent) {
    if (
      !currentPresentation?.annotations?.enabled ||
      event.composedPath().includes(iframe)
    )
      return;
    annotationDismissal = {
      id: randomUuid(),
      occurredAt: host.performance.timeOrigin + host.performance.now(),
    };
    publishState();
  }

  function load() {
    resetCapture();
    if (connection.type === 'opaque') token = randomUuid();
    cancelAll();
    repairLease = repair?.session.connect(repair.revision);
    documentId = undefined;
    sessionId = undefined;
    publishActions({});
    onStatusChange?.('connecting');
    send('connect', {});
  }

  function dispose() {
    void exitStoryFullscreen();
    parentDocument.removeEventListener(
      'fullscreenchange',
      closeStoryOnFullscreenExit
    );
    disposed = true;
    resetCapture();
    unsubscribeRepair?.();
    repairLease?.dispose();
    endpoint.dispose();
    contentSizing.dispose();
    cancelAll();
    iframe.removeEventListener('load', load);
    host.removeEventListener('message', receive);
    host.removeEventListener('popstate', publishState);
    host.removeEventListener('pagehide', cancelAll);
    host.removeEventListener('click', publishAnnotationDismissal, true);
  }

  setPresentation(presentation);
  iframe.addEventListener('load', load);
  host.addEventListener('message', receive);
  host.addEventListener('popstate', publishState);
  host.addEventListener('pagehide', cancelAll);
  host.addEventListener('click', publishAnnotationDismissal, true);
  parentDocument.addEventListener(
    'fullscreenchange',
    closeStoryOnFullscreenExit
  );
  // Reconnect an already-loaded iframe when its host bridge mounts again.
  onStatusChange?.('connecting');
  send('connect', {});

  return {
    dispose,
    setPresentation,
    setLogger,
    setWidgetCaptureListener,
    runAction,
  };
}
