import { Database } from 'bun:sqlite';
import { watch } from 'node:fs';

import { localLakehouse, serveLocalApp } from '@altertable/data-app-bun';
import { createReloadChannel } from '@altertable/data-app-bun/reload';
import {
  DataSourceError,
  parseDataAppAnnotationDraft,
  type QueryDefinitions,
  type QueryParameters,
} from '@altertable/data-app/contract';

import { dataApp as playgroundApp } from '@/dev/app';
import appearance from '@/dev/fixtures/appearance.html';
import bridgeFrame from '@/dev/fixtures/bridge-frame.html';
import bridgeHost from '@/dev/fixtures/bridge-host.html';
import bundleHost from '@/dev/fixtures/bundle-host.html';
import chartLegends from '@/dev/fixtures/chart-legends.html';
import charts from '@/dev/fixtures/charts.html';
import gallery from '@/dev/fixtures/gallery.html';
import heavyCharts from '@/dev/fixtures/heavy-charts.html';
import hooksApp from '@/dev/fixtures/hooks-app.html';
import inspectionApp from '@/dev/fixtures/inspection-app.html';
import layoutHost from '@/dev/fixtures/layout-host.html';
import layout from '@/dev/fixtures/layout.html';
import styleStress from '@/dev/fixtures/style-stress.html';
import styles from '@/dev/fixtures/styles.html';
import { dataApp as hostedStarterApp } from '@/packages/data-app-examples/templates/starter-data-app/index';
import { dataApp as hostedFindingStarterApp } from '@/packages/data-app-examples/templates/starter-finding-data-app/index';
import { dataApp as starterApp } from '@/packages/data-app-examples/templates/starter-local-data-app/app';
import starterPage from '@/packages/data-app-examples/templates/starter-local-data-app/src/index.html';
import { dataApp as findingStarterApp } from '@/packages/data-app-examples/templates/starter-local-finding-data-app/app';
import findingStarterPage from '@/packages/data-app-examples/templates/starter-local-finding-data-app/src/index.html';
import { dataApp as metricStarterApp } from '@/packages/data-app-examples/templates/starter-local-metric-data-app/app';
import metricStarterPage from '@/packages/data-app-examples/templates/starter-local-metric-data-app/src/index.html';
import { dataApp as hostedMetricStarterApp } from '@/packages/data-app-examples/templates/starter-metric-data-app/index';
import { dataApp as costDashboardApp } from '@/tests/public-api/fixtures/cost-dashboard';
import customerExplorer from '@/tests/public-api/fixtures/filter-presentation.html';

const defaultRegisteredQueries: QueryDefinitions = {
  connection: {
    projections: { connection_check: { type: 'number' } },
    statement: 'SELECT 1 AS connection_check',
    params: {},
  },
  ...costDashboardApp.queries,
  ...hostedStarterApp.queries,
  ...starterApp.queries,
};
const previewQueries: Readonly<Record<string, QueryDefinitions>> = {
  '/starter-data-app': hostedStarterApp.queries,
  '/cost-dashboard': costDashboardApp.queries,
  '/starter-metric-data-app': hostedMetricStarterApp.queries,
  '/starter-finding-data-app': hostedFindingStarterApp.queries,
  '/playground': playgroundApp.queries,
  '/content-sizing': playgroundApp.queries,
};

async function bundle(entry: string) {
  const result = await Bun.build({
    entrypoints: [new URL(entry, import.meta.url).pathname],
    target: 'browser',
    format: 'iife',
    define: { 'import.meta.env': '{}' },
    minify: true,
  });

  const javascript = await result.outputs
    .find(output => output.path.endsWith('.js'))!
    .text();
  const stylesheet = result.outputs.find(output =>
    output.path.endsWith('.css')
  );
  if (!stylesheet) return javascript;
  const css = await stylesheet.text();

  return `const style = document.createElement('style'); style.textContent = ${JSON.stringify(css)}; document.head.append(style);\n${javascript}`;
}

const isDevelopment = process.env.DATA_APP_DEV === '1';

/** Bundle once for tests; in development, rebundle on each request so edits apply on reload. */
async function createBundleLoader(entry: string) {
  if (isDevelopment) return () => bundle(entry);
  const javascript = await bundle(entry);
  return () => Promise.resolve(javascript);
}

/** Pages reload when sources outside their own module graph change. */
function createReloadHandler(paths: string[]) {
  const reload = createReloadChannel();
  let pending: ReturnType<typeof setTimeout> | undefined;
  const watchers = paths.map(path =>
    watch(new URL(path, import.meta.url).pathname, { recursive: true }, () => {
      clearTimeout(pending);
      pending = setTimeout(() => reload.notify(), 100);
    })
  );
  process.once('exit', () => {
    clearTimeout(pending);
    for (const watcher of watchers) watcher.close();
    reload.close();
  });
  return reload.connect;
}

// Exercise the published single-file deployment without rebundling it.
const { default: worker } = (await import(
  import.meta.resolve('@altertable/data-app-worker')
)) as typeof import('@/packages/data-app-worker/src/index.ts');
const loadFixtureBundle = await createBundleLoader('./fixtures/bundle-app.tsx');
const loadAnnotationStateBundle = await createBundleLoader(
  './fixtures/annotation-state-app.tsx'
);
// Without the mocked API the cost dashboard runs on fixture rows; `bun run dev:gallery`
// serves the playground, which queries the demo tables it seeds into the mocked API.
const hostedApps = {
  development: { path: '/playground', entry: '../dev/playground.tsx' },
  test: {
    path: '/cost-dashboard',
    entry: '../tests/public-api/fixtures/cost-dashboard.tsx',
  },
};
const hostedApp = hostedApps[isDevelopment ? 'development' : 'test'];
const loadStarterBundle = await createBundleLoader(
  '../packages/data-app-examples/templates/starter-data-app/index.tsx'
);
const loadMetricStarterBundle = await createBundleLoader(
  '../packages/data-app-examples/templates/starter-metric-data-app/index.tsx'
);
const loadFindingStarterBundle = await createBundleLoader(
  '../packages/data-app-examples/templates/starter-finding-data-app/index.tsx'
);
const loadHostedAppBundle = await createBundleLoader(hostedApp.entry);
const loadCostDashboardBundle = isDevelopment
  ? await createBundleLoader(hostedApps.test.entry)
  : loadHostedAppBundle;
const loadPlaygroundBundle = isDevelopment
  ? loadHostedAppBundle
  : await createBundleLoader('../dev/playground.tsx');
const serveReloadEvents =
  isDevelopment &&
  createReloadHandler([
    '../dev',
    '../packages/data-app-examples/templates',
    './fixtures/bundle-app.tsx',
    './fixtures/bridge-frame.ts',
  ]);
const fixtureDatabase = new Database(':memory:');
function starterQueryResult(
  statement: string,
  limit: number,
  params: QueryParameters = {}
) {
  const definition = Object.values(defaultRegisteredQueries).find(
    query => query.statement === statement
  );
  if (!definition) return undefined;
  return {
    columns: Object.entries(definition.projections).map(
      ([name, projection]) => ({
        name,
        type: projection.type === 'number' ? 'INTEGER' : 'VARCHAR',
      })
    ),
    rows: fixtureDatabase
      .query(statement)
      .values(
        Object.fromEntries(
          Object.entries(params).map(([key, value]) => [`$${key}`, value])
        )
      )
      .slice(0, limit),
    queryId: 'starter-query',
  };
}

const port = Number(process.env.DATA_APP_GALLERY_PORT ?? 27418);
// `bun run dev:gallery` provides a mocked Altertable API; tests keep deterministic fixtures.
const lakehouse =
  isDevelopment && process.env.ALTERTABLE_API_BASE ? localLakehouse() : null;
if (!lakehouse) {
  process.env.ALTERTABLE_DATA_PROXY_URL = `http://127.0.0.1:${port}/__test/proxy`;
  process.env.ALTERTABLE_DATA_PROXY_TOKEN = 'local-test-fixture';
}
if (!isDevelopment) process.env.NODE_ENV = 'production';
serveLocalApp({
  page: starterPage,
  app: starterApp,
  port: port + 2,
});
if (isDevelopment)
  serveLocalApp({
    page: metricStarterPage,
    app: metricStarterApp,
    port: port + 3,
  });
if (isDevelopment)
  serveLocalApp({
    page: findingStarterPage,
    app: findingStarterApp,
    port: port + 4,
  });
const loadFrameBundle = await createBundleLoader('./fixtures/bridge-frame.ts');
Bun.serve({
  hostname: '127.0.0.1',
  port: port + 1,
  async fetch() {
    return new Response(
      `<!doctype html><html data-parent-origin="http://127.0.0.1:${port}"><body><p id="location"></p><p id="result"></p><button id="query">Query</button><button id="filter">Last 7 days</button><script>${(await loadFrameBundle()).replaceAll('</script', '<\\/script')}</script></body></html>`,
      { headers: { 'content-type': 'text/html' } }
    );
  },
});
Bun.serve({
  hostname: '127.0.0.1',
  port,
  development: isDevelopment && { hmr: true },
  routes: {
    '/inspection-app': inspectionApp,
    '/filter-presentation': customerExplorer,
    '/customer-explorer': request =>
      Response.redirect(
        new URL('/filter-presentation?overview&spend=all', request.url),
        302
      ),
    '/gallery': gallery,
    '/chart-legends': chartLegends,
    '/heavy-charts': heavyCharts,
    '/charts': charts,
    '/gallery/components': request =>
      Response.redirect(new URL('/gallery?_view=widgets', request.url), 302),
    '/styles': styles,
    '/appearance': appearance,
    '/style-stress': styleStress,
    '/layout': layoutHost,
    '/layout-frame': layout,
    '/hooks-app': hooksApp,
    '/bridge-host': bridgeHost,
    '/bridge-frame': bridgeFrame,
    '/bundle-host': bundleHost,
    '/playground': bundleHost,
    '/content-sizing': bundleHost,
    [hostedApp.path]: bundleHost,
    [hostedApps.test.path]: bundleHost,
    '/starter-data-app': bundleHost,
    '/starter-finding-data-app': bundleHost,
    '/starter-metric-data-app': bundleHost,
  },
  async fetch(request, server) {
    const path = new URL(request.url).pathname;
    if (path === '/') return new Response('Embedding test server');
    if (path === '/api/annotations' && request.method === 'POST') {
      try {
        const input = (await request.json()) as { annotations?: unknown[] };
        if (
          !Array.isArray(input.annotations) ||
          input.annotations.length === 0 ||
          input.annotations.length > 50
        )
          throw new Error('Invalid annotation batch.');
        const annotations = input.annotations.map(parseDataAppAnnotationDraft);
        if (
          new TextEncoder().encode(
            JSON.stringify(
              annotations.map(annotation => ({
                ...annotation,
                context: { ...annotation.context, screenshot: undefined },
              }))
            )
          ).byteLength > 120_000
        )
          throw new Error('Annotation batch is too large.');
        const imageBytes = annotations.reduce((total, annotation) => {
          const encoded = annotation.context.screenshot?.dataUrl.split(',')[1];
          return (
            total +
            (encoded
              ? (encoded.length / 4) * 3 -
                (encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0)
              : 0)
          );
        }, 0);
        if (imageBytes > 4 * 1024 * 1024)
          throw new Error('Annotation images are too large.');
        return Response.json({ acceptedCount: annotations.length });
      } catch {
        return Response.json(
          { error: 'Invalid annotation batch.' },
          { status: 400 }
        );
      }
    }
    if (serveReloadEvents && path === '/__dev/reload') {
      server.timeout(request, 0);
      return serveReloadEvents(request);
    }
    if (path === '/__test/content-sizing')
      return new Response(await loadHostedAppBundle());
    if (path === '/__test/starter-data-app')
      return new Response(await loadStarterBundle());
    if (path === '/__test/starter-metric-data-app')
      return new Response(await loadMetricStarterBundle());
    if (path === '/__test/starter-finding-data-app')
      return new Response(await loadFindingStarterBundle());
    if (path === '/__test/playground')
      return new Response(await loadPlaygroundBundle());
    if (path === `/__test${hostedApp.path}`)
      return new Response(await loadHostedAppBundle());
    if (path === `/__test${hostedApps.test.path}`)
      return new Response(await loadCostDashboardBundle());
    if (path === '/__test/annotation-state')
      return new Response(await loadAnnotationStateBundle());
    if (path === '/__test/bundle')
      return new Response(await loadFixtureBundle());
    if (path === '/__test/silent')
      return new Response('<!doctype html><body>Silent frame</body>', {
        headers: { 'content-type': 'text/html' },
      });
    if (path === '/__test/runtime')
      // Adapt the local fixture URL to a deployment preview hostname.
      return worker.fetch(
        new Request(
          `https://test-report-app-1.example.test/${new URL(request.url).search}`,
          request
        ),
        {
          DOMAIN_NAME: 'example.test',
          PARENT_ORIGINS: `http://127.0.0.1:${port}`,
        }
      );
    if (path === '/__test/proxy/query') {
      const query = (await request.json()) as {
        statement: string;
        limit: number;
        params?: QueryParameters;
      };
      if (
        request.headers.get('authorization') !== 'Bearer local-test-fixture' ||
        !Number.isSafeInteger(query.limit) ||
        query.limit < 1 ||
        query.limit > 10
      )
        return new Response('Rejected fixture query', { status: 403 });
      const result = starterQueryResult(
        query.statement,
        query.limit,
        query.params
      );
      if (!result)
        return new Response('Rejected fixture query', { status: 403 });
      return new Response(
        [
          JSON.stringify({ query_id: result.queryId }),
          JSON.stringify(result.columns),
          ...result.rows.map(row => JSON.stringify(row)),
          '',
        ].join('\n')
      );
    }
    if (path === '/api/query') {
      const sourcePath = new URL(request.headers.get('referer') ?? request.url)
        .pathname;
      const registeredQueries =
        previewQueries[sourcePath] ?? defaultRegisteredQueries;
      const delay = isDevelopment
        ? Number(
            new URL(
              request.headers.get('referer') ?? request.url
            ).searchParams.get('delay')
          )
        : 0;
      if (delay > 0) await Bun.sleep(Math.min(delay, 30_000));
      const query = (await request.json()) as {
        queryId: string;
        limit: number;
        params?: QueryParameters;
      };
      const statement = Object.hasOwn(registeredQueries, query.queryId)
        ? registeredQueries[query.queryId]?.statement
        : undefined;
      if (!statement)
        return Response.json(
          { error: 'Unknown registered query' },
          { status: 404 }
        );
      if (lakehouse) {
        try {
          const { columns, rows, queryId } = await lakehouse.queryAll(
            statement,
            { limit: query.limit, signal: request.signal, params: query.params }
          );
          return Response.json({ columns, rows, queryId });
        } catch (error) {
          const source = error instanceof DataSourceError ? error : undefined;
          const cause = source?.cause ?? error;
          const message =
            cause instanceof Error ? cause.message : String(cause);
          console.error(
            `Mocked Altertable API query failed (${source?.reason ?? 'error'}): ${message}`
          );
          return Response.json(
            { error: { reason: source?.reason, message } },
            { status: source?.reason === 'rate_limited' ? 429 : 502 }
          );
        }
      }
      const result = starterQueryResult(statement, query.limit, query.params);
      return result
        ? Response.json(result)
        : Response.json({ error: 'Unexpected SQL request' }, { status: 400 });
    }

    return new Response('Not found', { status: 404 });
  },
});
