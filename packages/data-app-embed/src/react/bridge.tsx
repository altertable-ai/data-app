import { assertAuthoring } from '@altertable/data-app/internal';
import {
  useImperativeHandle,
  useRef,
  useLayoutEffect,
  useEffect,
  useState,
  type ComponentRef,
  type Ref,
  type RefObject,
  type ComponentProps,
} from 'react';

import { attachDataAppBridge, type DataAppBridgeOptions } from '../bridge.ts';
import {
  type DataAppConnection,
  type DataAppHost,
  type DataAppHostOptions,
} from '../host.ts';
import { type DataAppSource } from '../source.ts';

export type DataAppBridgeProps = Pick<
  DataAppBridgeOptions,
  | 'onMessage'
  | 'onStatusChange'
  | 'onDiagnostic'
  | 'onActionsChange'
  | 'onWidgetCaptureChange'
  | 'presentation'
  | 'logger'
  | 'repair'
> & {
  /** Runs page actions the app offers through `onActionsChange`. */
  ref?: Ref<DataAppBridgeHandle>;
} & (
    | {
        source: DataAppSource;
        title: string;
        startupTimeoutMs?: number;
        iframeProps?: Omit<
          ComponentProps<'iframe'>,
          | 'ref'
          | 'src'
          | 'srcDoc'
          | 'sandbox'
          | 'referrerPolicy'
          | 'loading'
          | 'children'
          | 'title'
        >;
        iframe?: never;
        connection?: never;
      }
    | {
        iframe: ComponentRef<'iframe'> | null;
        connection: DataAppConnection;
        source?: never;
        title?: never;
        startupTimeoutMs?: never;
        iframeProps?: never;
      }
  );

export type DataAppBridgeHandle = Pick<DataAppHost, 'runAction'>;

/** Owns iframe setup and delivery. The consuming shell owns loading, error UI, and retries. */
export function DataAppBridge(props: DataAppBridgeProps) {
  if (props.source) {
    const source = props.source;
    const identity = JSON.stringify(
      source.type === 'url'
        ? [source.type, source.url]
        : [source.type, source.bootstrapUrl, source.javascript]
    );

    return <SourceBridge key={identity} {...props} />;
  }

  return <ConnectionBridge {...props} />;
}

type SourceBridgeProps = Extract<DataAppBridgeProps, { source: DataAppSource }>;
type ConnectionBridgeProps = Extract<
  DataAppBridgeProps,
  { connection: DataAppConnection }
>;

function useBridgeState(props: DataAppBridgeProps) {
  const hostRef = useRef<DataAppHost | undefined>(undefined);
  const handlers = useRef(props);

  useLayoutEffect(() => {
    handlers.current = props;
  });

  useImperativeHandle(
    props.ref,
    () => ({ runAction: action => hostRef.current?.runAction(action) }),
    []
  );

  useEffect(() => {
    hostRef.current?.setPresentation(props.presentation);
    hostRef.current?.setLogger(props.logger);
    hostRef.current?.setWidgetCaptureListener(props.onWidgetCaptureChange);
  });

  return { hostRef, handlers };
}

/** Host options from the latest props. Callbacks read the latest handlers when they run;
 * the bridge effect updates presentation, logger, and capture listener after each render. */
function getHostOptions(
  handlers: RefObject<DataAppBridgeProps>
): Omit<DataAppHostOptions, 'iframe'> {
  return {
    repair: handlers.current.repair,
    presentation: handlers.current.presentation,
    logger: handlers.current.logger,
    onMessage(request, context) {
      return handlers.current.onMessage(request, context);
    },
    onStatusChange(status) {
      return handlers.current.onStatusChange?.(status);
    },
    onDiagnostic(event) {
      return handlers.current.onDiagnostic?.(event);
    },
    onActionsChange(actions) {
      return handlers.current.onActionsChange?.(actions);
    },
    onWidgetCaptureChange: handlers.current.onWidgetCaptureChange,
  };
}

function SourceBridge(props: SourceBridgeProps) {
  const { source, title, iframeProps, startupTimeoutMs } = props;
  const [iframe, setIframe] = useState<ComponentRef<'iframe'> | null>(null);
  const { hostRef, handlers } = useBridgeState(props);
  const type = source.type;
  const url = source.type === 'url' ? source.url : source.bootstrapUrl;
  const javascript = source.type === 'bundle' ? source.javascript : undefined;

  useEffect(() => {
    if (!iframe) return;

    let bridgeSource: DataAppSource;
    if (type === 'url') {
      assertAuthoring(url !== undefined, 'A URL source needs a URL.');
      bridgeSource = { type, url };
    } else {
      assertAuthoring(
        javascript !== undefined,
        'A bundle source needs JavaScript.'
      );
      bridgeSource = { type, bootstrapUrl: url, javascript };
    }
    const bridge = attachDataAppBridge({
      iframe,
      source: bridgeSource,
      startupTimeoutMs,
      ...getHostOptions(handlers),
    });
    hostRef.current = bridge;

    return () => {
      hostRef.current = undefined;
      bridge.dispose();
    };
  }, [
    iframe,
    type,
    url,
    javascript,
    startupTimeoutMs,
    hostRef,
    handlers,
    props.repair?.session,
    props.repair?.revision,
  ]);

  const allow = iframeProps?.allow
    ? `${iframeProps.allow}; clipboard-write`
    : 'clipboard-write';

  return (
    <iframe
      {...iframeProps}
      loading="eager"
      ref={setIframe}
      title={title}
      allow={allow}
    />
  );
}

function ConnectionBridge(props: ConnectionBridgeProps) {
  const { iframe, connection } = props;
  const { hostRef, handlers } = useBridgeState(props);
  const identity =
    connection.type === 'origin' ? connection.origin : connection.token;
  const type = connection.type;

  useEffect(() => {
    const host = iframe?.ownerDocument.defaultView;
    if (!iframe || !host) return;

    const bridge = attachDataAppBridge({
      iframe,
      connection:
        type === 'origin'
          ? { type, origin: identity }
          : { type, token: identity },
      window: host,
      ...getHostOptions(handlers),
    });
    hostRef.current = bridge;

    return () => {
      hostRef.current = undefined;
      bridge.dispose();
    };
  }, [
    iframe,
    type,
    identity,
    hostRef,
    handlers,
    props.repair?.session,
    props.repair?.revision,
  ]);

  return null;
}
