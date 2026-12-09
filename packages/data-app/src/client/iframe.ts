import { type DataAppAction, type DataAppActions } from '../core/actions.ts';
import { createBridgeEndpoint } from '../core/bridge-endpoint.ts';
import {
  PARENT_PARAM,
  MAX_PENDING,
  REQUEST_TIMEOUT_MS,
} from '../core/bridge.ts';
import { type HostedLakehouse } from '../core/contract.ts';
import { type DataAppLogger } from '../core/logger.ts';
import {
  registeredQueryRoute,
  MessageRoutingError,
  type RoutedMessage,
} from '../core/messages.ts';
import { isRecord } from '../core/record.ts';
import { randomUuid } from '../core/uuid.ts';
import {
  reportWidgetCapture,
  type DataAppWidgetCaptureState,
  type WidgetCaptureRenderState,
} from '../core/widget-capture.ts';
import { appDiagnostics } from './diagnostics.ts';
import { createFrameSizing } from './frame-sizing.ts';
import {
  createBridgeLogger,
  describeError,
  logBridgeDiagnostic,
} from './logger.ts';
import { createMessageClient } from './messages.ts';
import { DataAppError } from './transport.ts';

type Pending = {
  start: () => void;
  reject: (error: unknown) => void;
  resolve: (value: unknown) => void;
};

/** Data clients expose one error type for HTTP and message delivery. */
function rethrowDataMessageError(error: unknown): never {
  if (error instanceof MessageRoutingError)
    throw new DataAppError(error.message, error.code, error.requestId);
  throw error;
}

/** One bridge per document, shared by all clients and retained across module hot replacement. */
export function createIframeTransport({
  parentOrigin,
  window: frame = window,
  timeoutMs = REQUEST_TIMEOUT_MS,
  mode = 'url',
  loadScript,
}: {
  parentOrigin: string;
  window?: Window;
  timeoutMs?: number;
  mode?: 'url' | 'bundle';
  loadScript?: (javascript: string) => void;
}) {
  if (new URL(parentOrigin).origin !== parentOrigin)
    throw new Error('Expected an exact parent origin.');
  const documentId = randomUuid();
  let token: string | undefined;
  let sessionId: string | undefined;
  let disposed = false;
  const pending = new Map<string, Pending>();
  let hostState: unknown;
  let diagnosticsWaiting = false;
  let diagnosticTimer: ReturnType<typeof setTimeout> | undefined;
  const unsubscribeDiagnostics = appDiagnostics.subscribe(scheduleDiagnostics);
  function scheduleDiagnostics() {
    clearTimeout(diagnosticTimer);
    diagnosticTimer = setTimeout(() => {
      if (
        !hostState ||
        typeof hostState !== 'object' ||
        !('repair' in hostState) ||
        typeof hostState.repair !== 'string'
      )
        return;
      if (pending.size >= MAX_PENDING) {
        diagnosticsWaiting = true;
        return;
      }
      diagnosticsWaiting = false;
      if (!disposed && sessionId)
        void requestMessage({
          route: 'diagnostics:report',
          payload: appDiagnostics.snapshot(),
        }).catch(() => {});
    }, 150);
  }
  const stateListeners = new Set<(state: unknown) => void>();
  // The page actions last offered to the host, compared by value.
  let actions: DataAppActions = {};
  let actionsIdentity = '{}';
  const actionListeners = new Set<(action: DataAppAction) => void>();
  function logsToHost() {
    return (
      !disposed &&
      !!sessionId &&
      isRecord(hostState) &&
      hostState.logging === true
    );
  }
  const logger = createBridgeLogger(logsToHost, entry =>
    send('runtimeLog', { payload: entry })
  );

  const endpoint = createBridgeEndpoint({
    role: 'app',
    origin: parentOrigin,
    source: () => frame.parent,
    opaque: mode === 'bundle',
    context: () => ({ documentId, sessionId, token }),
    post(message) {
      frame.parent.postMessage(message, parentOrigin);
    },
    diagnostic: event => logBridgeDiagnostic(logger, event),
    handlers: {
      connect(message) {
        if (mode === 'bundle') token = message.token;
        send('ready', {});
      },
      initialize(message) {
        if (sessionId && sessionId !== message.sessionId) {
          if (pending.size)
            logger.warn('Preview reconnected; rejecting pending requests', {
              count: pending.size,
            });
          for (const entry of pending.values())
            entry.reject(
              new DataAppError(
                'The preview reconnected. Retry the request.',
                'bridge_reset'
              )
            );
        }
        const first = !sessionId;
        sessionId = message.sessionId;
        receiveState(message.state, 'new');
        if (first) for (const entry of pending.values()) entry.start();
        if (disposed) return;
        if (actionsIdentity !== '{}') send('actionsUpdate', { actions });
        if (mode === 'url') send('runtimeReady', {});
      },
      stateUpdate(message) {
        receiveState(message.state, 'current');
      },
      actionRun(message) {
        for (const listener of actionListeners) listener(message.action);
      },
      viewportUpdate(message) {
        frameSizing.viewport(message.top, message.bottom);
      },
      scriptLoad(message) {
        if (mode === 'bundle') loadScript?.(message.javascript);
      },
      result(message) {
        pending.get(message.id)?.resolve(message.response);
      },
      error(message) {
        pending
          .get(message.id)
          ?.reject(
            new MessageRoutingError(
              message.code,
              message.message,
              message.requestId
            )
          );
      },
    },
  });
  const send = endpoint.send;
  const receive = endpoint.receive;
  /** The focused widget's latest render state for the host's capture request. */
  let capture:
    | { request: string; render: WidgetCaptureRenderState }
    | undefined;
  /** Identity of the last report sent, so repeated renders do not resend it. */
  let sentCapture: string | undefined;

  function publishCapture(request: string, state: DataAppWidgetCaptureState) {
    if (
      disposed ||
      !sessionId ||
      !isRecord(hostState) ||
      hostState.widgetCaptureRequest !== request
    )
      return;
    const identity = JSON.stringify([request, state]);
    if (identity === sentCapture) return;
    sentCapture = identity;
    send('widgetCapture', { captureRequest: request, capture: state });
  }

  const frameSizing = createFrameSizing(
    frame.document,
    height => {
      if (!disposed && sessionId) send('runtimeResize', { height });
    },
    (height, fitted) => {
      if (capture?.render.state !== 'ready') return;
      const { widgetId } = capture.render;
      publishCapture(
        capture.request,
        fitted
          ? { state: 'ready', widgetId, height }
          : { state: 'loading', widgetId }
      );
    }
  );

  function receiveState(state: unknown, session: 'new' | 'current') {
    if (session === 'new') {
      sentCapture = undefined;
      scheduleDiagnostics();
    }
    hostState = state;
    frameSizing.update(state, session);
    for (const listener of stateListeners) listener(state);
  }

  frame.addEventListener('message', receive);

  function requestMessage(
    message: RoutedMessage,
    signal?: AbortSignal
  ): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (disposed)
        return reject(
          new DataAppError('The preview has closed.', 'bridge_closed')
        );
      if (signal?.aborted) return reject(signal.reason);
      if (pending.size >= MAX_PENDING)
        return reject(
          new DataAppError('Too many pending data requests.', 'bridge_busy')
        );
      const id = randomUuid();
      let sent = false;

      function cleanup() {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        pending.delete(id);
        if (diagnosticsWaiting) scheduleDiagnostics();
      }

      function abort() {
        if (sent) send('cancel', { id });
        cleanup();
        reject(signal?.reason);
      }

      const timer = setTimeout(() => {
        logger.warn('Message request timed out', {
          id,
          route: message.route,
          timeoutMs,
          sent,
        });
        if (sent) send('cancel', { id });
        cleanup();
        reject(
          new DataAppError(
            sessionId
              ? 'The data request timed out.'
              : 'The preview shell is unavailable. Reload the preview.',
            sessionId ? 'timeout' : 'bridge_unavailable'
          )
        );
      }, timeoutMs);
      const entry: Pending = {
        start() {
          if (sent) return;
          try {
            send('request', {
              id,
              route: message.route,
              payload: message.payload,
            });
            sent = true;
          } catch {
            cleanup();
            reject(
              new DataAppError(
                'The message payload could not be sent.',
                'invalid_payload'
              )
            );
          }
        },
        resolve(value) {
          cleanup();
          resolve(value);
        },
        reject(error) {
          cleanup();
          reject(error);
        },
      };
      pending.set(id, entry);
      signal?.addEventListener('abort', abort, { once: true });
      if (sessionId) entry.start();
      else if (mode === 'url' || token) send('ready', {});
    });
  }

  const messages = createMessageClient(
    {
      'data:query': registeredQueryRoute,
    },
    requestMessage
  );

  function disconnect() {
    if (sessionId) send('disconnect', {});
    sessionId = undefined;
    for (const entry of pending.values())
      entry.reject(
        new DataAppError('The preview has closed.', 'bridge_closed')
      );
  }

  function resume(event: PageTransitionEvent) {
    if (event.persisted && (mode === 'url' || token)) send('ready', {});
  }

  function dispose() {
    if (disposed) return;
    disconnect();
    disposed = true;
    clearTimeout(diagnosticTimer);
    unsubscribeDiagnostics();
    endpoint.dispose();
    frameSizing.dispose();
    frame.removeEventListener('message', receive);
    frame.removeEventListener('pagehide', disconnect);
    frame.removeEventListener('pageshow', resume);
    stateListeners.clear();
    actionListeners.clear();
  }

  frame.addEventListener('pagehide', disconnect);
  frame.addEventListener('pageshow', resume);
  if (mode === 'url') send('ready', {});

  return {
    diagnostics: appDiagnostics,
    logger,
    /** Whether the host has a logger; otherwise logs stay in this frame's console. */
    logsToHost,
    request: requestMessage,
    lakehouse: {
      queryAllById(queryId, { limit, signal, params, forceRefresh }) {
        return messages
          .request(
            'data:query',
            {
              queryId,
              limit,
              ...(params === undefined ? {} : { params }),
              ...(forceRefresh === undefined ? {} : { forceRefresh }),
            },
            { signal }
          )
          .catch(rethrowDataMessageError);
      },
    } satisfies HostedLakehouse,
    dispose,
    mode,
    snapshot() {
      return hostState;
    },
    subscribe(listener: (state: unknown) => void) {
      stateListeners.add(listener);

      return () => {
        stateListeners.delete(listener);
      };
    },
    ready() {
      if (!disposed && sessionId) send('runtimeReady', {});
    },
    /** Offers page actions to the host, replacing the previous set; `{}` withdraws them.
     * Unchanged sets are not resent, so callers can report their latest set on every render.
     * The current set is resent when the host reconnects. */
    setActions(value: DataAppActions) {
      const identity = JSON.stringify(value);
      if (disposed || identity === actionsIdentity) return;
      actions = value;
      actionsIdentity = identity;
      if (sessionId) send('actionsUpdate', { actions });
    },
    /** Receives host requests to run offered page actions. */
    onAction(listener: (action: DataAppAction) => void) {
      actionListeners.add(listener);

      return () => {
        actionListeners.delete(listener);
      };
    },
    [reportWidgetCapture](request: string, render: WidgetCaptureRenderState) {
      if (!isRecord(hostState) || hostState.widgetCaptureRequest !== request)
        return;
      capture = { request, render };
      if (render.state === 'ready') {
        if (frameSizing.measure()) return;
        publishCapture(request, {
          state: 'loading',
          widgetId: render.widgetId,
        });
      } else {
        publishCapture(request, render);
      }
    },
    /** The UI owner calls this once its styles support content sizing; the parent's
     * `sizing: 'content'` presentation then applies until the returned release runs. */
    supportContentSizing() {
      return frameSizing.support();
    },
    /** Reports a fatal app failure; the cause reaches the host logger only. */
    fail(cause?: unknown) {
      if (disposed || !sessionId) return;
      appDiagnostics.record('render', 'App startup', cause);
      if (cause !== undefined)
        logger.error(() => ['Data app failed', describeError(cause)]);
      send('runtimeError', {});
    },
  };
}

export type IframeTransport = ReturnType<typeof createIframeTransport>;

const bridgeKey = Symbol.for('altertable.localFrameBridge');
const installedKey = Symbol.for('altertable.installedTransport');
type LocalBridge = Partial<Pick<IframeTransport, 'request'>> & {
  connect?: () => Promise<IframeTransport>;
};
type FrameWindow = Window & {
  [bridgeKey]?: LocalBridge;
  [installedKey]?: ReturnType<typeof createIframeTransport>;
};

/** The URL opts into local preview; only same-origin server configuration establishes trust. */
export function localFrameBridge(window?: Window): LocalBridge | undefined {
  const activeWindow =
    window ??
    (typeof globalThis.window === 'undefined' ? undefined : globalThis.window);
  if (!activeWindow) return undefined;
  const frame = activeWindow as FrameWindow;
  if (frame[bridgeKey]) return frame[bridgeKey];
  const parentOrigin =
    new URL(frame.location.href).searchParams.get(PARENT_PARAM) ?? '';
  if (!parentOrigin) return undefined;

  async function connect(parentOrigin: string) {
    try {
      const response = await frame.fetch('/__altertable/parent', {
        signal: AbortSignal.timeout(5000),
      });
      const config = (await response.json()) as { origin?: unknown };
      if (
        !response.ok ||
        config.origin !== parentOrigin ||
        frame.parent === frame
      )
        throw new Error('Invalid local parent configuration.');
      // Another owner can install a trusted bridge while configuration is pending.
      if (frame[installedKey]) return frame[installedKey];
      if (frame[bridgeKey] !== proxy)
        throw new Error('Preview transport owner changed.');
      const bridge = createIframeTransport({ parentOrigin, window: frame });
      frame[bridgeKey] = bridge;
      frame[installedKey] = bridge;

      return bridge;
    } catch {
      throw new DataAppError(
        'The preview shell could not be verified. Open the URL printed by altertable app dev.',
        'bridge_unavailable'
      );
    }
  }

  let connection: Promise<ReturnType<typeof createIframeTransport>> | undefined;

  function getConnection() {
    const installed = frame[installedKey];
    if (installed) return Promise.resolve(installed);
    if (!connection) {
      const attempt = connect(parentOrigin);
      connection = attempt;
      // Clear only this failed attempt; retained proxy references can explicitly retry.
      void attempt.catch(() => {
        if (connection === attempt) connection = undefined;
      });
    }

    return connection;
  }

  const proxy: LocalBridge = { connect: getConnection };
  frame[bridgeKey] = proxy;
  // Static mounting still verifies eagerly, without an unhandled rejection.
  void getConnection().catch(() => {});

  return proxy;
}

/** Install an explicitly trusted transport for hosted apps and their URL-backed controls. */
export function installDataAppTransport(
  bridge: ReturnType<typeof createIframeTransport>,
  frame: Window = window
) {
  const target = frame as FrameWindow;
  if (target[installedKey])
    throw new Error('A data app transport is already installed.');
  target[bridgeKey] = bridge;
  target[installedKey] = bridge;

  return () => {
    if (target[bridgeKey] === bridge) delete target[bridgeKey];
    if (target[installedKey] === bridge) delete target[installedKey];
    bridge.dispose();
  };
}

/** The bootstrap installs this before executing app code. URL apps can install an explicit connection. */
export function getDataAppTransport(frame: Window = window) {
  return (frame as FrameWindow)[installedKey];
}

/** Whether SDK messages reach the host's logger. Transports installed by older SDK
 * copies cannot say, so their frames keep using the console. */
export function dataAppLogsToHost() {
  const transport =
    typeof window === 'undefined' ? undefined : getDataAppTransport();
  return !!transport && 'logsToHost' in transport && transport.logsToHost();
}

/** SDK messages for app authors go to the host's logger when it has one, and to this
 * frame's console otherwise, such as in a standalone page. */
export function getDataAppLogger(): DataAppLogger {
  const transport = dataAppLogsToHost() ? getDataAppTransport() : undefined;
  return transport?.logger ?? console;
}
