import {
  VisualizationProvider,
  type WarningReporter,
} from '@altertable/data-app-visualization';
import {
  getDataAppTransport,
  getDataAppNavigation,
} from '@altertable/data-app/client';
import { appDiagnostics } from '@altertable/data-app/client';
import {
  dataAppTitle,
  type DataAppDefinition,
  type QueryDefinitions,
} from '@altertable/data-app/config';
import {
  assertAuthoring,
  hostHasLogger,
  getDataAppLogger,
} from '@altertable/data-app/internal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ComponentType, type ReactNode } from 'react';
import { I18nProvider } from 'react-aria-components';
import { createRoot } from 'react-dom/client';

import { DataAppContext } from './app-context.ts';
import { PageRefreshProvider } from './page-refresh.tsx';
import { injectDataAppStyles } from './styles.ts';
import { InspectionProvider } from './ui/InspectionProvider.tsx';

/** Mount once per browser document; server imports do not mount. */
export function mountDataApp<const Queries extends QueryDefinitions>({
  app,
  component: Component,
  root,
}: {
  app: DataAppDefinition<Queries>;
  component: ComponentType;
  root?: HTMLElement | null;
}): void {
  if (typeof document === 'undefined') return;
  const target = root === undefined ? document.getElementById('root') : root;
  assertAuthoring(target, 'Data app root element is missing.');
  injectDataAppStyles();
  document.documentElement.lang = navigator.language;
  document.title = dataAppTitle(app);
  getDataAppNavigation();
  createRoot(target, {
    onUncaughtError(error) {
      const transport = getDataAppTransport();
      // fail() sends the cause to the host's logger when it has one.
      if (!hostHasLogger()) getDataAppLogger().error(error);
      transport?.fail(error);
    },
  }).render(
    <DataAppProvider app={app}>
      <Component />
    </DataAppProvider>
  );
}

/** Provide one app identity and shared requests to a custom React root. */
export function DataAppProvider<const Queries extends QueryDefinitions>({
  app,
  children,
}: {
  app: DataAppDefinition<Queries>;
  children: ReactNode;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            refetchOnWindowFocus: false,
            staleTime: 30_000,
          },
        },
      })
  );

  return (
    <DataAppContext value={app}>
      <VisualizationProvider reportWarning={diagnosticsReporter}>
        <I18nProvider locale={app.dateFormatting?.locale ?? 'en-US'}>
          <QueryClientProvider client={client}>
            <PageRefreshProvider>
              <InspectionProvider>{children}</InspectionProvider>
            </PageRefreshProvider>
          </QueryClientProvider>
        </I18nProvider>
      </VisualizationProvider>
    </DataAppContext>
  );
}

/** Visualizations report skipped data and broken props as app diagnostics. */
const diagnosticsReporter: WarningReporter = {
  warn: (kind, name, message, identity) =>
    appDiagnostics.warn(kind, name, message, identity),
  clear: (kind, name, identity) => appDiagnostics.clear(kind, name, identity),
};
