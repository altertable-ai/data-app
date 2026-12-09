import { type DisclosedQuery } from '@altertable/data-app/contract';
import {
  displayedSnapshot,
  type DataReading,
  getDataAppLogger,
} from '@altertable/data-app/internal';
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';

import { AnnotationControls } from '../annotations/AnnotationControls.tsx';
import { useDataApp } from '../app-context.ts';
import { AboutData } from './AboutData.tsx';
import { AppHeader } from './AppHeader.tsx';
import { AppLayout } from './AppLayout.tsx';
import { AppScope } from './AppScope.tsx';
import { AppToolbar } from './AppToolbar.tsx';
import { ControlBar } from './ControlBar.tsx';
import { type CsvExport, type CsvExportSource } from './csv-export.ts';
import { type DataContext } from './data-context.ts';
import { type SectionResult } from './DataSectionBoundary.tsx';
import { DataViewToast } from './DataViewToast.tsx';
import { HostActions } from './HostActions.tsx';
import { InspectionContext } from './InspectionContext.tsx';
import { InspectionProvider } from './InspectionProvider.tsx';
import { Stack } from './Stack.tsx';
import { type StoryFinding } from './story.ts';
import { TextContent } from './TextContent.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import { DataAsOf, UpdatedAt } from './UpdatedAt.tsx';
import { useAppAppearance } from './useAppAppearance.ts';
import { useDataAppPresentation } from './useDataAppPresentation.ts';
import { useDataAppTransport } from './useDataAppTransport.ts';

export type DataAppBaseProps = {
  children: ReactNode;
  dataContext: DataContext;
  /** Override the declared subtitle; null hides it. */
  description?: ReactNode;
  /** Show page actions. Defaults to true; does not hide filters or data states.
   * Embedded surfaces have no toolbar: the host runs page actions through its bridge. */
  showToolbar?: boolean;
  /** Standalone toolbar controls; embedded surfaces omit them. */
  toolbarActions?: ReactNode;
  /** Standalone footer controls; embedded surfaces omit them. */
  footerActions?: ReactNode;
  /** Optional source, coverage, or methodology note below the app content.
   * Compose prose and inline components; typography and spacing are provided.
   * Put data widgets in children and app controls in footerActions. */
  footer?: ReactNode;
};

type DataAppRequest<Data, Input> = SectionResult<Data, Input> & {
  /** Activity of the displayed view; toolbar activity can include summary views. */
  viewRefreshing: boolean;
  /** Refresh the page past the host's query cache. */
  refresh: () => unknown;
  queries?: DisclosedQuery[];
  /** When the oldest shown result was read, in milliseconds since the epoch. */
  updatedAt?: number;
  /** `updatedAt` is when the shown date range ends, not when its data was read. */
  updatedAtIsReference?: boolean;
  cancel?: () => unknown;
  searchControls?: ReactNode;
  filterControls?: ReactNode;
};

export type DataAppControlProps = {
  /** Show declared search controls. Defaults to true; hiding preserves their values. */
  showSearch?: boolean;
  /** Show declared filter controls, including display options. Defaults to true; hiding preserves their values. */
  showFilters?: boolean;
};

export type StaticDataAppProps = DataAppBaseProps & {
  csvExport?: CsvExport;
  queries?: DisclosedQuery[];
};

type DataAppFrameProps<Data, Input> = DataAppBaseProps &
  DataAppControlProps &
  (
    | { request: DataAppRequest<Data, Input>; queries?: never }
    | { request?: never; queries?: DisclosedQuery[] }
  ) & {
    /** Omit to leave presentation out; findings come from the displayed results.
     * No findings keep the action disabled. */
    story?: DataReading<readonly StoryFinding[]>;
    /** Omit to leave CSV export out of the toolbar. */
    csvExport?: DataReading<CsvExportSource>;
  };

/** Owns the page title, header, gutter, and width; body content uses section headings.
 * The primary request binds the toolbar, controls, refresh, and inspection.
 * Children always render; compose DataSection boundaries around independently loading content. */
export function DataAppFrame<Data, Input>(
  props: DataAppFrameProps<Data, Input>
) {
  const {
    dataContext,
    description,
    request,
    queries,
    footerActions,
    toolbarActions,
  } = props;
  const app = useDataApp();
  const transport = useDataAppTransport();
  const presentation = useDataAppPresentation(transport);
  const isEmbedded = presentation?.surface === 'embedded';
  // Page actions live in the in-frame toolbar when standalone and in the host when embedded.
  const showActions = props.showToolbar !== false;
  const hasToolbar = showActions && !isEmbedded;
  const themeController = useAppAppearance(app.appearance, presentation?.theme);
  const bodyRef = useRef<ComponentRef<'div'>>(null);
  useEffect(() => {
    // Only Vite-style bundlers define `import.meta.env`.
    const env = (import.meta as { env?: { DEV?: boolean } }).env;
    if (env?.DEV && bodyRef.current?.querySelector('h1'))
      getDataAppLogger().warn(
        'DataApp owns the page title. Use section headings (h2) in its body.'
      );
  });

  const snapshot = request && displayedSnapshot(request.view);
  const findings = props.story?.loading === false ? props.story.value : [];
  const scope = (
    <AppScope
      organization={app.scope.organization}
      environment={app.scope.environment}
    />
  );
  const csvExport =
    props.csvExport && (props.csvExport.loading ? null : props.csvExport.value);
  const refresh = request
    ? {
        refreshing:
          request.refreshing ??
          (request.view.kind === 'loading' || request.view.kind === 'updating'),
        onRefresh: () => void request.refresh(),
        onCancel: request.cancel ? () => void request.cancel?.() : undefined,
        updatedAt: request.updatedAt,
        updatedAtIsReference: request.updatedAtIsReference,
      }
    : undefined;
  const storyProps =
    props.story &&
    (findings.length
      ? {
          findings,
          title: app.title,
          scope,
          dataContext,
          theme: themeController,
        }
      : null);
  const annotations = presentation?.annotations?.enabled ? (
    <AnnotationControls
      rootRef={bodyRef}
      presentation={presentation.annotations}
      displayedInput={snapshot?.input}
      view={snapshot?.state}
      trigger={hasToolbar}
    />
  ) : null;
  const toolbar = hasToolbar ? (
    <AppToolbar
      updatedAt={
        request?.updatedAt !== undefined && (
          <UpdatedAt timestamp={request.updatedAt}>
            {request.updatedAtIsReference ? (
              <DataAsOf timestamp={request.updatedAt} />
            ) : undefined}
          </UpdatedAt>
        )
      }
      csvExport={csvExport}
      requestState={request?.view.kind}
      refresh={refresh}
      story={storyProps}
      aboutData={
        <AboutData
          id="data"
          shortcut
          dataContext={dataContext}
          queries={request?.queries ?? queries}
          iconOnly
          variant="elevated"
        />
      }
    >
      {annotations}
      {toolbarActions}
    </AppToolbar>
  ) : null;

  const searchRegion =
    request?.searchControls && props.showSearch !== false ? (
      <ControlBar
        className="altertable-control-searches"
        aria-label="Search filters"
      >
        {request.searchControls}
      </ControlBar>
    ) : null;
  const filterRegion =
    request?.filterControls && props.showFilters !== false
      ? request.filterControls
      : null;

  return (
    <InspectionProvider>
      <InspectionContext
        value={{
          dataContext,
          queries: request?.queries ?? queries,
        }}
      >
        <AppLayout
          footer={isEmbedded ? null : undefined}
          footerActions={
            <>
              {footerActions}
              {themeController && <ThemeToggle theme={themeController} />}
            </>
          }
        >
          {!hasToolbar && annotations}
          {/* Embedded hosts show the title; the frame keeps it as its page heading. */}
          {isEmbedded && <h1 className="altertable-sr-only">{app.title}</h1>}
          {isEmbedded ? (
            transport &&
            showActions && (
              <HostActions
                transport={transport}
                refresh={refresh}
                csvExport={csvExport}
                story={storyProps}
                dataContext={dataContext}
                queries={request?.queries ?? queries}
              />
            )
          ) : (
            <AppHeader
              scope={scope}
              title={app.title}
              description={
                description === undefined ? app.description : description
              }
              toolbar={toolbar}
            />
          )}
          {(searchRegion != null || filterRegion != null) && (
            <Stack gap="sm">
              {searchRegion}
              {filterRegion}
            </Stack>
          )}
          <div ref={bodyRef} tabIndex={-1} className="altertable-app-body">
            {props.children}
          </div>
          {props.footer != null && (
            <footer className="altertable-app-content-footer">
              <TextContent>{props.footer}</TextContent>
            </footer>
          )}
          {request && (
            <DataViewToast
              view={request.view}
              refreshing={request.viewRefreshing}
              onRetry={() => void request.refetch()}
            />
          )}
        </AppLayout>
      </InspectionContext>
    </InspectionProvider>
  );
}
