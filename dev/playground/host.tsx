import {
  type DataAppActions,
  type DataAppLogger,
  type DataAppStatus,
  createNavigationHandler,
  createExternalLinkHandler,
} from '@altertable/data-app-embed';
import {
  DataAppBridge,
  type DataAppBridgeHandle,
} from '@altertable/data-app-embed/react';
import {
  AnnotationBar,
  type AnnotationBarHandle,
  Tooltip,
  TooltipProvider,
} from '@altertable/data-app-react';
import { AppIcon } from '@altertable/data-app-react/ui';
import type { Theme } from '@altertable/data-app/appearance';
import {
  MessageRoutingError,
  annotationDraftRoute,
  dataAppRoutes,
  annotationModeRoute,
  annotationEditorStateRoute,
  annotationSendRoute,
  annotationUpdateRoute,
  createMessageRouter,
  openExternalLinkRoute,
  openQueryRoute,
  defineMessageRoute,
  DataSourceError,
} from '@altertable/data-app/contract';
import { KEY_SEPARATOR } from '@altertable/data-app/internal';

import '@/packages/data-app-visualization/src/Tooltip.css';
import '@/packages/data-app-react/src/ui/Kbd.css';

import {
  Moon,
  Sun,
  PanelsTopLeft,
  AppWindow,
  RefreshCw,
  Square,
  Download,
  Info,
} from 'lucide-react';
import {
  StrictMode,
  useEffectEvent,
  useReducer,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from 'react';
import { createRoot } from 'react-dom/client';

import { useAnnotationHost } from '@/dev/playground/use-annotation-host';
import { Kbd } from '@/packages/data-app-react/src/ui/Kbd.tsx';
import {
  shortcuts,
  useShortcut,
  ariaKeyShortcuts,
} from '@/packages/data-app-react/src/ui/shortcuts.ts';
import '@/dev/playground/dev-reload';

import '@/dev/playground/host.css';
const iframeLogger: DataAppLogger = {
  log: (...args) => console.debug('[DataApps:Iframe]', ...args),
  info: (...args) => console.info('[DataApps:Iframe]', ...args),
  warn: (...args) => console.warn('[DataApps:Iframe]', ...args),
  error: (...args) => console.error('[DataApps:Iframe]', ...args),
};
const isContentSizing = location.pathname === '/content-sizing';
document.title = `${isContentSizing ? 'Content sizing' : 'Playground'} · Altertable`;
const response = await fetch('/app.js');
const javascript = await response.text();
const sourceHash = Array.from(
  new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(javascript))
  ),
  byte => byte.toString(16).padStart(2, '0')
).join('');

const connectionLabels: Record<DataAppStatus, string> = {
  connecting: 'Connecting',
  connected: 'Connecting',
  ready: 'Connected',
  failed: 'Disconnected',
  disconnected: 'Connecting',
};
const themeControls = {
  dark: { nextTheme: 'light', label: 'Switch to light theme' },
  light: { nextTheme: 'dark', label: 'Switch to dark theme' },
} satisfies Record<Theme, { nextTheme: Theme; label: string }>;
const previewLabels = {
  embedded: 'Preview standalone app',
  standalone: 'Preview embedded app',
};

type HostPageActionsProps = {
  actions: DataAppActions;
  run: DataAppBridgeHandle['runAction'];
  portalRoot: RefObject<HTMLElement | null>;
};

/** Page actions the embedded app offers, rendered by the host instead of an in-app toolbar. */
function HostPageActions({ actions, run, portalRoot }: HostPageActionsProps) {
  const { refresh, exportCsv, aboutData } = actions;
  const items = [
    refresh && {
      label: refresh.refreshing
        ? refresh.cancellable
          ? 'Cancel refresh'
          : 'Refreshing data'
        : 'Refresh data',
      icon: refresh.refreshing && refresh.cancellable ? Square : RefreshCw,
      disabled: refresh.refreshing && !refresh.cancellable,
      busy: refresh.refreshing,
      run: () =>
        run({ type: refresh.refreshing ? 'cancelRefresh' : 'refresh' }),
    },
    exportCsv && {
      label:
        exportCsv.tables.length > 1 ? 'Export all data (ZIP)' : 'Export CSV',
      icon: Download,
      disabled: !exportCsv.enabled,
      run: () => run({ type: 'exportCsv' }),
    },
    aboutData && {
      label: 'Explore data',
      icon: Info,
      disabled: !aboutData.enabled,
      run: () => run({ type: 'aboutData' }),
    },
  ].filter(item => !!item);
  return items.map(item => (
    <Tooltip
      key={item.label}
      content={item.label}
      placement="bottom"
      portalRoot={portalRoot}
    >
      <button
        aria-label={item.label}
        aria-busy={item.busy}
        disabled={item.disabled}
        onClick={item.run}
      >
        <item.icon size={16} aria-hidden="true" />
      </button>
    </Tooltip>
  ));
}

type OpenedQuery = { statement: string; rowCount: number };
type QueryEditorProps = OpenedQuery & { onClose: () => void };

/** Stands in for the host's query editor. */
function QueryEditor({ statement, rowCount, onClose }: QueryEditorProps) {
  return (
    <dialog
      ref={dialog => {
        if (dialog && !dialog.open) dialog.showModal();
      }}
      className="playground-query"
      aria-label="Query"
      onClose={onClose}
    >
      <pre>{statement}</pre>
      <p>
        Ran without parameters: {rowCount} {rowCount === 1 ? 'row' : 'rows'}
      </p>
      <form method="dialog">
        <button>Close</button>
      </form>
    </dialog>
  );
}

function Host() {
  const bridge = useRef<DataAppBridgeHandle>(null);
  const [actions, setActions] = useState<DataAppActions>({});
  const [sentCount, setSentCount] = useState(0);
  const [openedQuery, setOpenedQuery] = useState<OpenedQuery>();
  const hostRef = useRef<ComponentRef<'div'>>(null);
  const [theme, setTheme] = useState<Theme>('dark');
  const [embedded, setEmbedded] = useState(true);
  const [contentSizing, setContentSizing] = useState(isContentSizing);
  const [compactPanel, setCompactPanel] = useState(false);
  const sizesToContent = contentSizing && embedded;
  const [status, setStatus] = useState<DataAppStatus>('connecting');
  const [attempt, bumpAttempt] = useReducer(value => value + 1, 0);
  const annotationsHost = useAnnotationHost({
    sourceVersion: sourceHash,
    storageKey: ['playground', location.origin].join(KEY_SEPARATOR),
  });
  const annotationBarRef = useRef<AnnotationBarHandle>(null);
  const sendAnnotations = useEffectEvent(async () => {
    await annotationBarRef.current?.send();
    return null;
  });
  const {
    drafts: annotations,
    active: annotating,
    setActive: setAnnotating,
    pinsVisible,
    setPinsVisible,
    hasUnsavedChanges,
    setHasUnsavedChanges,
    pending: sending,
  } = annotationsHost;
  useShortcut(
    shortcuts.annotate,
    () => setAnnotating(value => !value),
    embedded && status === 'ready',
    true
  );
  const surface = embedded ? 'embedded' : 'standalone';
  const connectionLabel = connectionLabels[status];
  const themeControl = themeControls[theme];
  const themeLabel = embedded
    ? themeControl.label
    : 'In standalone mode, change the app theme in its footer';
  const ThemeIcon = theme === 'dark' ? Sun : Moon;
  const SurfaceIcon = embedded ? AppWindow : PanelsTopLeft;
  const presentation = embedded
    ? ({
        surface,
        theme,
        sizing: sizesToContent ? 'content' : 'frame',
        openQuery: true,
        // Without an in-frame toolbar, the host always owns annotation mode.
        annotations: annotationsHost.presentation,
      } as const)
    : undefined;
  const iframeProps = {
    hidden: status !== 'ready',
    className: 'app-frame',
  };
  const [openExternalLink] = useState(() => createExternalLinkHandler());

  const fileExportRoute = defineMessageRoute({
    input(value: unknown): { filename: string; blob: Blob } {
      if (!value || typeof value !== 'object')
        throw new Error('Invalid data export.');
      const file = value as { filename: string; blob: Blob };
      if (typeof file.filename !== 'string' || !(file.blob instanceof Blob))
        throw new Error('Invalid data export.');
      return file;
    },
    output(value: unknown): null {
      if (value !== null) throw new Error('Invalid data export response.');
      return null;
    },
  });
  function downloadExport({
    filename,
    blob,
  }: {
    filename: string;
    blob: Blob;
  }) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return null;
  }
  const router = createMessageRouter(
    {
      ...dataAppRoutes,
      'annotation:draft': annotationDraftRoute,
      'annotation:mode': annotationModeRoute,
      'annotation:editor': annotationEditorStateRoute,
      'annotation:send': annotationSendRoute,
      'annotation:update': annotationUpdateRoute,
      'navigation:openExternal': openExternalLinkRoute,
      'query:open': openQueryRoute,
      'export:csv': fileExportRoute,
      'export:zip': fileExportRoute,
    },
    {
      ...annotationsHost.handlers,
      'annotation:send': sendAnnotations,
      'navigation:openExternal': openExternalLink,
      async 'query:open'(query, { signal }) {
        const response = await fetch('/api/open-query', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(query),
          signal,
        });
        if (!response.ok) throw new Error('The query could not run.');
        setOpenedQuery((await response.json()) as OpenedQuery);
        return null;
      },
      'export:csv': downloadExport,
      'export:zip': downloadExport,
      async 'data:query'({ queryId, limit, params }, { signal }) {
        const response = await fetch('/api/query', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ queryId, limit, params }),
          signal,
        });
        if (response.status === 404)
          throw new MessageRoutingError('forbidden', 'Query not registered.');
        if (!response.ok) throw new DataSourceError('unavailable');
        return response.json();
      },
      'navigation:update': createNavigationHandler(),
    }
  );

  return (
    <div ref={hostRef} className="playground-host" data-theme={theme}>
      <header className="playground-navbar">
        <strong className="playground-title">
          {isContentSizing ? 'Content sizing' : 'Playground'}
        </strong>
        <output
          className="playground-connection"
          data-status={status}
          aria-label={connectionLabel}
          title={connectionLabel}
        />
        <TooltipProvider>
          <nav aria-label="Playground controls" className="playground-controls">
            <HostPageActions
              actions={actions}
              run={action => bridge.current?.runAction(action)}
              portalRoot={hostRef}
            />
            {isContentSizing && (
              <>
                <button
                  className="playground-sizing-control"
                  aria-pressed={contentSizing}
                  disabled={!embedded}
                  onClick={() => setContentSizing(value => !value)}
                >
                  Content height
                </button>
                <button
                  className="playground-sizing-control"
                  aria-pressed={compactPanel}
                  disabled={!sizesToContent}
                  onClick={() => setCompactPanel(value => !value)}
                >
                  Compact panel
                </button>
              </>
            )}
            <Tooltip
              content={
                <>
                  Point at items to change the data app{' '}
                  <Kbd shortcut={shortcuts.annotate} />
                </>
              }
              placement="bottom"
              portalRoot={hostRef}
            >
              <button
                aria-keyshortcuts={ariaKeyShortcuts(shortcuts.annotate)}
                className="playground-annotate altertable-annotation-trigger"
                aria-pressed={annotating}
                disabled={
                  !embedded || status !== 'ready' || !annotationsHost.ready
                }
                onClick={() => setAnnotating(value => !value)}
              >
                <AppIcon name="annotate" size={16} />
                <span className="altertable-sr-only">Annotate</span>
                {annotations.length > 0 && (
                  <span
                    className="playground-annotation-count"
                    aria-label={`${annotations.length} annotations`}
                  >
                    {annotations.length}
                  </span>
                )}
              </button>
            </Tooltip>
            <Tooltip
              content={themeLabel}
              placement="bottom"
              portalRoot={hostRef}
            >
              <button
                disabled={!embedded}
                aria-label={themeLabel}
                onClick={() =>
                  setTheme(value => themeControls[value].nextTheme)
                }
              >
                <ThemeIcon size={16} aria-hidden="true" />
              </button>
            </Tooltip>
            <Tooltip
              content={previewLabels[surface]}
              placement="bottom"
              portalRoot={hostRef}
            >
              <button
                aria-label="Standalone preview"
                aria-pressed={!embedded}
                onClick={() => {
                  setAnnotating(false);
                  setEmbedded(value => !value);
                }}
              >
                <SurfaceIcon size={16} aria-hidden="true" />
              </button>
            </Tooltip>
          </nav>
        </TooltipProvider>
      </header>
      {(annotating || annotationsHost.deletedAnnotationId) && (
        <AnnotationBar
          ref={annotationBarRef}
          active={annotating}
          annotations={annotations}
          theme={theme}
          pinsVisible={pinsVisible}
          onPinsVisibleChange={setPinsVisible}
          hasUnsavedChanges={hasUnsavedChanges}
          disabled={sending || !annotationsHost.ready}
          deletedAnnotationId={annotationsHost.deletedAnnotationId}
          onUndoDelete={id => annotationsHost.undoDelete(id)}
          onDismissUndo={() => annotationsHost.dismissUndo()}
          onSelect={annotationsHost.selectAnnotation}
          onDelete={annotationsHost.deleteAnnotation}
          onClear={annotationsHost.clearAnnotations}
          onClose={() => setAnnotating(false)}
          onSend={async batch => {
            await annotationsHost.submit(batch, async snapshot => {
              const response = await fetch('/api/annotations', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ annotations: snapshot }),
              });
              if (!response.ok)
                throw new Error('Annotation submission failed.');
            });
            setSentCount(batch.length);
          }}
        />
      )}
      {!annotating && sentCount > 0 && (
        <output
          className="playground-submission-status"
          aria-label="Annotation submission"
        >
          Sent {sentCount} annotations to the preview host.
        </output>
      )}
      {annotationsHost.persisting && (
        <output
          aria-label="Annotation storage status"
          className="playground-persistence-status"
        >
          Saving annotations locally…
        </output>
      )}
      {annotationsHost.storageError && (
        <output role="alert">
          Local annotation recovery is unavailable. Keep this page open until
          you send your annotations.
        </output>
      )}
      <main
        className="playground-stage"
        data-sizing={sizesToContent ? 'content' : 'frame'}
      >
        {isContentSizing && (
          <section
            className="playground-context"
            aria-label="Embedding example"
          >
            <h1>An app inside a page</h1>
            <p>
              Scroll the report, open its data inspector from the page actions
              above, and resize the compact panel.
            </p>
            <output aria-label="Scroll owner">
              {sizesToContent
                ? 'The parent page scrolls.'
                : 'The app scrolls inside its frame.'}
            </output>
          </section>
        )}
        <section
          className="playground-embed-panel"
          aria-label="Embedded report"
          data-compact={sizesToContent && compactPanel ? '' : undefined}
        >
          {status === 'failed' && (
            <div role="alert" className="playground-error">
              Could not load the data app.{' '}
              <button onClick={bumpAttempt}>Retry</button>
            </div>
          )}
          <DataAppBridge
            key={attempt}
            ref={bridge}
            onActionsChange={setActions}
            onStatusChange={nextStatus => {
              setStatus(nextStatus);
              if (nextStatus === 'failed' || nextStatus === 'disconnected')
                setHasUnsavedChanges(false);
            }}
            iframeProps={iframeProps}
            title="Orders preview"
            presentation={presentation}
            source={{
              type: 'bundle',
              bootstrapUrl: '/runtime',
              javascript,
            }}
            logger={iframeLogger}
            onMessage={async (message, context) => {
              try {
                return await router.dispatch(message, context);
              } catch (error) {
                if (!context.signal.aborted)
                  console.error(
                    '[DataApps:Host] Request failed',
                    message,
                    error
                  );
                throw error;
              }
            }}
            onDiagnostic={event => {
              if (event.type !== 'runtime:log')
                console.debug('[DataApps:Host]', event);
            }}
          />
        </section>
        {openedQuery && (
          <QueryEditor
            {...openedQuery}
            onClose={() => setOpenedQuery(undefined)}
          />
        )}
        {isContentSizing && sizesToContent && (
          <footer className="playground-context">
            This is parent-page content after the app.
          </footer>
        )}
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Host />
  </StrictMode>
);
