import {
  createNavigationHandler,
  type DataAppDiagnostic,
  type DataAppActions,
  type DataAppLogger,
} from '@altertable/data-app-embed';
import { DataAppBridge } from '@altertable/data-app-embed/react';
import { createMessageRouter } from '@altertable/data-app/contract';
import {
  StrictMode,
  useRef,
  useReducer,
  useState,
  type ComponentRef,
} from 'react';
import { createRoot } from 'react-dom/client';

import { bridgeRoutes } from '@/tests/public-api/fixtures/bridge-routes';

function Host() {
  const [actions, setActions] = useState<DataAppActions>({});
  const [echoRequests, setEchoRequests] = useState(0);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [cancelledRequests, setCancelledRequests] = useState(0);

  const [iframe, setIframe] = useState<ComponentRef<'iframe'> | null>(null);
  const [generation, bumpGeneration] = useReducer(value => value + 1, 0);
  const [version, bumpVersion] = useReducer(value => value + 1, 1);
  const brokenLogger = useRef(false);
  const [logging, setLogging] = useState(true);
  const [loggerCalls, setLoggerCalls] = useState(0);
  const [logs, setLogs] = useState<unknown[][]>([]);
  const [diagnostics, setDiagnostics] = useState<DataAppDiagnostic[]>([]);
  function record(level: string, args: unknown[]) {
    setLoggerCalls(previous => previous + 1);
    if (brokenLogger.current) throw new Error('Consumer logger failed');
    if (String(args[0]).startsWith('Data app request failed')) {
      const [message, cause] = args as [string, Error];
      setLogs(previous => [
        ...previous,
        [version, level, message, cause.message],
      ]);
      return;
    }
    if (!['plain', 'completed', 'slow', 'failed'].includes(String(args[0])))
      return;
    setLogs(previous => [...previous, [version, level, ...args]]);
  }
  const logger: DataAppLogger = {
    log: (...args) => record('log', args),
    info: (...args) => record('info', args),
    warn: (...args) => record('warn', args),
    error: (...args) => record('error', args),
  };
  const router = createMessageRouter(bridgeRoutes, {
    'data:query'() {
      return { columns: [], rows: [] };
    },
    'navigation:update': createNavigationHandler(),
    'test:wait'(_input, { signal }) {
      setPendingRequests(value => value + 1);
      return new Promise<number>((_resolve, reject) => {
        signal.addEventListener(
          'abort',
          () => {
            setPendingRequests(value => value - 1);
            setCancelledRequests(value => value + 1);
            reject(signal.reason);
          },
          { once: true }
        );
      });
    },
    'test:echo'({ period }) {
      setEchoRequests(value => value + 1);
      if (period === 'broken') throw new Error('The database is locked.');
      return { period, version };
    },
  });

  return (
    <>
      <output aria-label="Page actions">{JSON.stringify(actions)}</output>
      <output aria-label="Echo requests">{echoRequests}</output>
      <output aria-label="Pending requests">{pendingRequests}</output>
      <output aria-label="Cancelled requests">{cancelledRequests}</output>
      <button onClick={bumpGeneration}>Replace iframe</button>
      <button onClick={bumpVersion}>Change handler</button>
      <button onClick={() => setLogging(!logging)}>Toggle logging</button>
      <button
        onClick={() => {
          brokenLogger.current = !brokenLogger.current;
        }}
      >
        Break logger
      </button>
      <output aria-label="Logger invocations">{loggerCalls}</output>
      <output aria-label="Host logs" id="logs">
        {JSON.stringify(logs)}
      </output>
      <output aria-label="Host diagnostics">
        {JSON.stringify(diagnostics)}
      </output>
      <DataAppBridge
        iframe={iframe}
        connection={{ type: 'origin', origin: window.location.origin }}
        onMessage={router.dispatch}
        onActionsChange={setActions}
        logger={logging ? logger : undefined}
        onDiagnostic={event => {
          if (event.type !== 'runtime:log')
            setDiagnostics(previous => [...previous, event]);
        }}
      />
      <iframe
        key={generation}
        ref={setIframe}
        title="Embedded test app"
        src={`/bridge-frame${location.search}`}
      />
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Host />
  </StrictMode>
);
