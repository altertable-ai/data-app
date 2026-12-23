import { randomUuid, PARENT_PARAM } from '@altertable/data-app/internal';

import {
  attachDataAppConnection,
  type DataAppStatus,
  type DataAppHost,
  type DataAppHostOptions,
} from './host.ts';
import { runtimeHtml } from './runtime-html.ts';

export type DataAppSource =
  | { type: 'url'; url: string }
  | {
      type: 'bundle';
      /** Omit to use the packaged, network-isolated data document. */
      bootstrapUrl?: string;
      javascript: string;
    };
export type DataAppSourceOptions = DataAppHostOptions & {
  source: DataAppSource;
  startupTimeoutMs?: number;
};

/** Owns loading and sandbox policy. Dispose before replacing the source or retrying. */
export function attachDataAppSource({
  iframe,
  source,
  presentation,
  logger,
  onMessage,
  onStatusChange,
  onDiagnostic,
  onActionsChange,
  onWidgetCaptureChange,
  repair,
  startupTimeoutMs = 30_000,
}: DataAppSourceOptions): DataAppHost {
  const host = iframe.ownerDocument.defaultView;
  if (!host) throw new Error('The iframe requires a host window.');
  // oxlint-disable-next-line typescript/no-unnecessary-condition -- Untyped hosts can pass a bundle that has not loaded yet.
  if (source.type === 'bundle' && source.javascript === undefined)
    throw new Error('A bundle source needs JavaScript.');
  const url = new URL(
    source.type === 'url'
      ? source.url
      : (source.bootstrapUrl ??
          `data:text/html;charset=utf-8,${encodeURIComponent(runtimeHtml(host.location.origin))}`),
    host.location.href
  );
  if (
    !(source.type === 'bundle' && source.bootstrapUrl === undefined) &&
    !/^https?:$/.test(url.protocol)
  )
    throw new Error('Data apps require an HTTP(S) URL.');
  const opaque = source.type === 'bundle';
  if (!opaque && url.origin === host.location.origin)
    throw new Error('URL data apps require a separate origin from the host.');
  iframe.setAttribute(
    'sandbox',
    opaque
      ? 'allow-scripts'
      : 'allow-scripts allow-same-origin allow-downloads allow-popups allow-popups-to-escape-sandbox'
  );
  iframe.referrerPolicy = 'no-referrer';
  if (!opaque) url.searchParams.set(PARENT_PARAM, host.location.origin);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failed = false;

  function status(value: DataAppStatus) {
    if (value === 'connecting') failed = false;
    if (failed) return;
    clearTimeout(timer);
    if (value === 'connecting' || value === 'connected')
      timer = setTimeout(() => {
        failed = true;
        bridge.dispose();
        onStatusChange?.('failed');
      }, startupTimeoutMs);
    if (value === 'failed') failed = true;
    onStatusChange?.(value);
  }

  const bridge = attachDataAppConnection({
    iframe,
    connection: opaque
      ? { type: 'opaque', token: randomUuid() }
      : { type: 'origin', origin: url.origin },
    javascript: opaque ? source.javascript : undefined,
    presentation,
    logger,
    onMessage,
    onStatusChange: status,
    onDiagnostic,
    onActionsChange,
    onWidgetCaptureChange,
    repair,
    window: host,
  });

  function error() {
    return status('failed');
  }

  iframe.addEventListener('error', error);
  iframe.src = url.href;

  function dispose() {
    clearTimeout(timer);
    iframe.removeEventListener('error', error);
    bridge.dispose();
  }

  return {
    dispose,
    setPresentation: bridge.setPresentation,
    setLogger: bridge.setLogger,
    setWidgetCaptureListener: bridge.setWidgetCaptureListener,
    runAction: bridge.runAction,
  };
}
