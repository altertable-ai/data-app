import { Database } from 'bun:sqlite';
import { join } from 'node:path';

import { serveLocalApp } from '@altertable/data-app-bun';
import { dataAppRuntimeVersion } from '@altertable/data-app-runtime/bundler';

import { dataApp as hostedStarterApp } from '@/packages/data-app-examples/templates/starter-data-app/index';
import { dataApp as localStarterApp } from '@/packages/data-app-examples/templates/starter-local-data-app/app';
import starterPage from '@/packages/data-app-examples/templates/starter-local-data-app/src/index.html';
import localFinding from '@/packages/data-app-examples/templates/starter-local-finding-data-app/src/index.html';
import localMetric from '@/packages/data-app-examples/templates/starter-local-metric-data-app/src/index.html';
import annotationsHost from '@/tests/public-api/fixtures/annotations-host.html';
import appearance from '@/tests/public-api/fixtures/appearance.html';
import { dataApp as authoringFeaturesApp } from '@/tests/public-api/fixtures/authoring-features-app';
import bridgeFrame from '@/tests/public-api/fixtures/bridge-frame.html';
import bridgeHost from '@/tests/public-api/fixtures/bridge-host.html';
import bundleHost from '@/tests/public-api/fixtures/bundle-host.html';
import businessEvidence from '@/tests/public-api/fixtures/business-evidence.html';
import chartCursors from '@/tests/public-api/fixtures/chart-cursors.html';
import chartGrids from '@/tests/public-api/fixtures/chart-grids.html';
import chartLegends from '@/tests/public-api/fixtures/chart-legends.html';
import charts from '@/tests/public-api/fixtures/charts.html';
import clients from '@/tests/public-api/fixtures/clients.html';
import controls from '@/tests/public-api/fixtures/controls.html';
import { dataApp as costDashboardApp } from '@/tests/public-api/fixtures/cost-dashboard';
import { dataApp as localCostDashboardApp } from '@/tests/public-api/fixtures/cost-dashboard-local/app';
import localCostDashboard from '@/tests/public-api/fixtures/cost-dashboard-local/src/index.html';
import customCharts from '@/tests/public-api/fixtures/custom-charts.html';
import dataTable from '@/tests/public-api/fixtures/data-table.html';
import dateAxes from '@/tests/public-api/fixtures/date-axes.html';
import datePresentation from '@/tests/public-api/fixtures/date-presentation.html';
import datetimeComparison from '@/tests/public-api/fixtures/datetime-comparison.html';
import datetime from '@/tests/public-api/fixtures/datetime.html';
import declaredApp from '@/tests/public-api/fixtures/declared-app.html';
import detailDates from '@/tests/public-api/fixtures/detail-dates.html';
import diagnosticsHost from '@/tests/public-api/fixtures/diagnostics-host.html';
import exploration from '@/tests/public-api/fixtures/exploration.html';
import explorePanel from '@/tests/public-api/fixtures/explore-panel.html';
import filterPresentation from '@/tests/public-api/fixtures/filter-presentation.html';
import filters from '@/tests/public-api/fixtures/filters.html';
import focusRings from '@/tests/public-api/fixtures/focus-rings.html';
import focusedWidget from '@/tests/public-api/fixtures/focused-widget.html';
import freshnessApp from '@/tests/public-api/fixtures/freshness-app.html';
import inspectionApp from '@/tests/public-api/fixtures/inspection-app.html';
import layout from '@/tests/public-api/fixtures/layout.html';
import lazySections from '@/tests/public-api/fixtures/lazy-sections.html';
import loading from '@/tests/public-api/fixtures/loading.html';
import ownership from '@/tests/public-api/fixtures/ownership.html';
import refreshApp from '@/tests/public-api/fixtures/refresh-app.html';
import refreshSections from '@/tests/public-api/fixtures/refresh-sections.html';
import searchCatalog from '@/tests/public-api/fixtures/search-catalog.html';
import staticApp from '@/tests/public-api/fixtures/static.html';
import styles from '@/tests/public-api/fixtures/styles.html';
import timeApp from '@/tests/public-api/fixtures/time-app.html';
import timeZones from '@/tests/public-api/fixtures/time-zones.html';
import tooltips from '@/tests/public-api/fixtures/tooltips.html';
import worldMap from '@/tests/public-api/fixtures/world-map.html';

const localSmokeQueries = {
  connection: {
    projections: { connection_check: { type: 'number' } },
    statement: 'SELECT 1 AS connection_check',
    params: {},
  },
} as const;
const registeredQueries: Readonly<Record<string, { statement: string }>> = {
  ...costDashboardApp.queries,
  ...localCostDashboardApp.queries,
  ...hostedStarterApp.queries,
  ...localStarterApp.queries,
  ...authoringFeaturesApp.queries,
  ...localSmokeQueries,
};

const port = Number(process.env.DATA_APP_TEST_PORT ?? 0);
const directory = process.argv[2]!;
const frame = await Bun.file(join(directory, 'frame.js')).text();
const { default: worker } = await import(
  import.meta.resolve('@altertable/data-app-worker')
);
const database = new Database(':memory:');

process.env.ALTERTABLE_DATA_PROXY_TOKEN = 'fixture-token';
process.env.NODE_ENV = 'production';
// The frame script enables its buttons once it handles their clicks.
const frameServer = Bun.serve({
  hostname: '127.0.0.1',
  port: 0,
  fetch(): Response {
    return new Response(
      `<!doctype html><html data-parent-origin="${server.url.origin}"><body><output aria-label="App location" id="location"></output><output aria-label="Query result" id="result"></output><button id="query" disabled>Query</button><button id="filter" disabled>Last 7 days</button><script>${frame.replaceAll('</script', '<\\/script')}</script></body></html>`,
      { headers: { 'content-type': 'text/html' } }
    );
  },
});
const server = Bun.serve({
  hostname: '127.0.0.1',
  port,
  routes: {
    '/business-evidence': businessEvidence,
    '/exploration': exploration,
    '/detail-dates': detailDates,
    '/explore-panel': explorePanel,
    '/date-axes': dateAxes,
    '/bundle-host': bundleHost,
    '/starter-data-app': bundleHost,
    '/cost-dashboard': bundleHost,
    '/starter-authoring-features': bundleHost,
    '/starter-finding-data-app': bundleHost,
    '/starter-metric-data-app': bundleHost,
    '/local-finding': localFinding,
    '/local-metric': localMetric,
    '/local-data-app': starterPage,
    '/local-cost-dashboard': localCostDashboard,
    '/bridge-host': bridgeHost,
    '/bridge-frame': bridgeFrame,
    '/inspection-app': inspectionApp,
    '/declared-app': declaredApp,
    '/controls': controls,
    '/focus-rings': focusRings,
    '/tooltips': tooltips,
    '/filters': filters,
    '/datetime': datetime,
    '/datetime-comparison': datetimeComparison,
    '/filter-presentation': filterPresentation,
    '/search-catalog': searchCatalog,
    '/static': staticApp,
    '/data-table': dataTable,
    '/layout': layout,
    '/lazy-sections': lazySections,
    '/focused-widget': focusedWidget,
    '/ownership': ownership,
    '/annotations-host': annotationsHost,
    '/appearance': appearance,
    '/date-presentation': datePresentation,
    '/styles': styles,
    '/chart-legends': chartLegends,
    '/chart-cursors': chartCursors,
    '/charts': charts,
    '/chart-grids': chartGrids,
    '/custom-charts': customCharts,
    '/time-zones': timeZones,
    '/world-map': worldMap,
    '/time-app': timeApp,
    '/clients': clients,
    '/diagnostics': diagnosticsHost,
    '/loading': loading,
    '/freshness-app': freshnessApp,
    '/freshness-app-host': bundleHost,
    '/refresh-app': refreshApp,
    '/refresh-app-host': bundleHost,
    '/refresh-sections': refreshSections,
    '/refresh-sections-host': bundleHost,
  },
  async fetch(request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/') return new Response('Ready');
    if (url.pathname === '/__test/config')
      return Response.json({
        frameURL: frameServer.url.href,
        localURL: local.url.href,
      });
    const bundleName = url.pathname.slice('/__test/'.length);
    if (url.pathname.startsWith('/__test/') && /^[a-z-]+$/.test(bundleName)) {
      const file = Bun.file(join(directory, `${bundleName}.js`));
      if (await file.exists()) return new Response(file);
    }
    if (url.pathname === `/runtime/${dataAppRuntimeVersion}/index.js`)
      return new Response(Bun.file('packages/data-app-runtime/dist/index.js'), {
        headers: {
          'content-type': 'text/javascript',
          'cache-control': 'public, max-age=31536000, immutable',
        },
      });
    if (url.pathname === '/__test/silent')
      return new Response('<!doctype html><body>Silent frame</body>', {
        headers: { 'content-type': 'text/html' },
      });
    if (url.pathname === '/__test/runtime')
      return worker.fetch(
        new Request(
          `https://test-report-03gyrydq17xftovxkqhaybeyi.example.test/${url.search}`,
          request
        ),
        {
          DOMAIN_NAME: 'example.test',
          PARENT_ORIGINS: server.url.origin,
        }
      );
    if (url.pathname === '/proxy/query') {
      if (request.headers.get('authorization') !== 'Bearer fixture-token')
        return new Response('Denied', { status: 403 });
      return new Response(
        '{"query_id":"starter-query"}\n[{"name":"connection_check","type":"INTEGER"}]\n[1]\n'
      );
    }
    if (
      url.pathname === '/api/query' ||
      url.pathname.startsWith('/api/query/')
    ) {
      const payload = (await request.json()) as {
        queryId?: string;
        limit: number;
        params?: Record<string, string | number>;
      };
      const queryId =
        payload.queryId ??
        decodeURIComponent(url.pathname.slice('/api/query/'.length));
      const { limit, params } = payload;
      const statement = Object.hasOwn(registeredQueries, queryId)
        ? registeredQueries[queryId]?.statement
        : undefined;
      if (!statement) return new Response('Unknown query', { status: 404 });
      if (
        statement.trim().startsWith('WITH sample_counts(') ||
        statement.trim().startsWith('WITH infrastructure_costs(')
      ) {
        const query = database.query(statement);
        return Response.json({
          columns: query.columnNames.map(name => ({ name })),
          rows: query.values(
            Object.fromEntries(
              Object.entries(params ?? {}).map(([key, value]) => [
                `$${key}`,
                value,
              ])
            )
          ),
          queryId: 'sample-query',
        });
      }
      if (statement === 'SELECT 1 AS connection_check' && limit === 1)
        return Response.json({
          columns: [{ name: 'connection_check' }],
          rows: [[1]],
          queryId: 'sql-query',
        });
      return new Response('Unexpected query', { status: 400 });
    }

    return new Response('Not found', { status: 404 });
  },
});

process.env.ALTERTABLE_DATA_PROXY_URL = new URL('/proxy', server.url).href;
const local = serveLocalApp({
  page: appearance,
  app: { title: 'Local production app', queries: localSmokeQueries },
  port: 0,
});
console.log(
  'DATA_APP_TEST_SERVER ' +
    JSON.stringify({ baseURL: server.url.href, localURL: local.url.href })
);
