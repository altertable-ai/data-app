import { watch } from 'node:fs';

import { localLakehouse } from '@altertable/data-app-bun';
import { createReloadChannel } from '@altertable/data-app-bun/reload';
import {
  DataSourceError,
  inlineQueryParameters,
  openQueryRoute,
  parseDataAppAnnotationDraft,
  type QueryDefinitions,
  type QueryParameters,
} from '@altertable/data-app/contract';

import { dataApp } from '@/dev/playground/app';
import host from '@/dev/playground/host.html';
import { serveSite } from '@/dev/serve-site';

const queries: QueryDefinitions = dataApp.queries;
const lakehouse = localLakehouse();
const connectReload = watchApp();
// Exercise the published single-file deployment without rebundling it.
const { default: worker } = (await import(
  import.meta.resolve('@altertable/data-app-worker')
)) as typeof import('@/packages/data-app-worker/src/index.ts');

serveSite({
  name: 'Playground',
  port: 27438,
  pages: { '/': host, '/content-sizing': host },
  async fetch(request, server) {
    const { pathname, search, origin } = new URL(request.url);
    switch (`${request.method} ${pathname}`) {
      case 'GET /app.js':
        return new Response(await bundleApp());
      case 'GET /runtime':
        // Adapt the local URL to a deployment preview hostname.
        return worker.fetch(
          new Request(
            `https://test-report-app-1.example.test/${search}`,
            request
          ),
          { DOMAIN_NAME: 'example.test', PARENT_ORIGINS: origin }
        );
      case 'GET /reload':
        server.timeout(request, 0);
        return connectReload(request);
      case 'POST /api/query':
        server.timeout(request, 0);
        return runQuery(request);
      case 'POST /api/open-query':
        return openQuery(request);
      case 'POST /api/annotations':
        return receiveAnnotations(request);
      default:
        return new Response('Not found', { status: 404 });
    }
  },
});

/** The framed app is outside the host's module graph, so its edits reload the page. */
function watchApp() {
  const reload = createReloadChannel();
  let pending: ReturnType<typeof setTimeout> | undefined;
  watch(import.meta.dir, () => {
    clearTimeout(pending);
    pending = setTimeout(() => reload.notify(), 100);
  });
  return reload.connect;
}

/** Rebundle on each request so edits apply on reload. */
async function bundleApp() {
  const result = await Bun.build({
    entrypoints: [new URL('./index.tsx', import.meta.url).pathname],
    target: 'browser',
    development: true,
    format: 'iife',
    define: { 'import.meta.env': '{}' },
    minify: true,
  });

  return result.outputs[0]!.text();
}

async function runQuery(request: Request) {
  const page = new URL(request.headers.get('referer') ?? request.url);
  const delay = Number(page.searchParams.get('delay'));
  if (delay > 0) await Bun.sleep(Math.min(delay, 30_000));
  const { queryId, limit, params } = (await request.json()) as {
    queryId: string;
    limit: number;
    params?: QueryParameters;
  };
  const statement = Object.hasOwn(queries, queryId)
    ? queries[queryId]?.statement
    : undefined;
  if (!statement)
    return Response.json(
      { error: 'Unknown registered query' },
      { status: 404 }
    );
  try {
    return Response.json(
      await lakehouse.queryAll(statement, {
        limit,
        signal: request.signal,
        params,
      })
    );
  } catch (error) {
    const source = error instanceof DataSourceError ? error : undefined;
    const cause = source?.cause ?? error;
    const message = cause instanceof Error ? cause.message : String(cause);
    console.error(
      `SQL mock query failed (${source?.reason ?? 'error'}): ${message}`
    );
    return Response.json(
      { error: { reason: source?.reason, message } },
      { status: source?.reason === 'rate_limited' ? 429 : 502 }
    );
  }
}

/** Stands in for a query editor: runs a widget's query as the SQL it would open with. */
async function openQuery(request: Request) {
  const { queryId, params } = openQueryRoute.input(await request.json());
  const registered = Object.hasOwn(queries, queryId)
    ? queries[queryId]
    : undefined;
  if (!registered)
    return Response.json(
      { error: 'Unknown registered query' },
      { status: 404 }
    );
  const statement = inlineQueryParameters(registered.statement.trim(), params);
  const { rows } = await lakehouse.queryAll(statement, {
    limit: 100,
    signal: request.signal,
  });
  return Response.json({ statement, rowCount: rows.length });
}

async function receiveAnnotations(request: Request) {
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
