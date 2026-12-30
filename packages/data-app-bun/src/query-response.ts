import {
  DataSourceError,
  registeredQueryRoute,
  type QueryMaxAge,
  type QueryResult,
  type SqlLakehouse,
} from '@altertable/data-app/contract';
import {
  maxAgeMilliseconds,
  REQUEST_TIMEOUT_MS,
} from '@altertable/data-app/internal';

const errorStatus = {
  unauthorized: 401,
  forbidden: 403,
  rate_limited: 429,
  query_rejected: 400,
  unavailable: 502,
} as const;

export type LocalQueryDefinition = {
  statement: string;
  params: Readonly<Record<string, unknown>>;
  maxAge?: QueryMaxAge;
};

const MAX_CACHED_RESULTS = 100;

/** Keep a connection open until its query reaches the time limit and gets a response. */
export const IDLE_TIMEOUT_SECONDS = REQUEST_TIMEOUT_MS / 1000 + 10;

/** Results of queries that declare `maxAge`, kept as a host would keep them, so local
 * development shows the same cached data and its age. Least recently stored first. */
export type QueryCache = Map<string, { result: QueryResult; cachedAt: number }>;

export async function queryResponse(
  lakehouse: SqlLakehouse,
  definition: LocalQueryDefinition,
  input: ReturnType<typeof registeredQueryRoute.input>,
  signal: AbortSignal,
  cache: QueryCache
): Promise<Response> {
  if (
    Object.keys(input.params ?? {}).some(
      key => !Object.hasOwn(definition.params, key)
    )
  )
    return Response.json({ reason: 'query_rejected' }, { status: 400 });
  const maxAge = definition.maxAge && maxAgeMilliseconds(definition.maxAge);
  const key = JSON.stringify([
    definition.statement,
    input.params ?? {},
    input.limit,
  ]);
  const cached = maxAge ? cache.get(key) : undefined;
  if (
    maxAge &&
    cached &&
    !input.forceRefresh &&
    Date.now() - cached.cachedAt < maxAge
  )
    return Response.json({
      ...cached.result,
      cachedAt: new Date(cached.cachedAt).toISOString(),
    });
  try {
    const result = registeredQueryRoute.output(
      await lakehouse.queryAll(definition.statement, {
        limit: input.limit,
        params: input.params,
        signal: AbortSignal.any([
          signal,
          AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        ]),
      }),
      input
    );
    if (maxAge) {
      cache.delete(key);
      cache.set(key, { result, cachedAt: Date.now() });
      const oldest = cache.keys().next();
      if (cache.size > MAX_CACHED_RESULTS && !oldest.done)
        cache.delete(oldest.value);
    }
    return Response.json(result);
  } catch (error) {
    // Nobody reads this response: the app cancelled the query, as filter changes do.
    if (signal.aborted) return new Response(null, { status: 499 });
    if (error instanceof DataSourceError) {
      // The app shows a general message; the reason belongs in the terminal.
      console.error(
        `Query failed (${error.reason}): ${definition.statement}`,
        error.cause ?? error
      );
      return Response.json(
        { reason: error.reason },
        { status: errorStatus[error.reason] }
      );
    }
    console.error(error);
    return Response.json({ reason: 'unavailable' }, { status: 502 });
  }
}
