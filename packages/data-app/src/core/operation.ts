import { DataSourceError } from './contract.ts';
import { DimensionMembershipError } from './dimension-source.ts';
import type {
  DataOperations,
  DisclosedQuery,
  HostedLakehouse,
  OperationContext,
  DataQueryBody,
} from './operation-types.ts';

type Operation = DataOperations[string];
type OperationExecutionOptions = {
  operationName: string;
  lakehouse: HostedLakehouse;
  signal: AbortSignal;
  requestId: string;
  queryParams?: OperationContext['queryParams'];
  onQuery?: (name: string, error?: unknown) => void;
};

/** Shared operation execution. Adapters own authorization, delivery, and public errors. */
export async function executeDataOperation(
  operation: Operation,
  value: unknown,
  {
    operationName,
    lakehouse,
    signal: requestSignal,
    requestId,
    queryParams,
    onQuery,
  }: OperationExecutionOptions
) {
  requestSignal.throwIfAborted();
  let input: unknown;
  try {
    input = operation.input(value);
  } catch {
    throw new OperationInputError();
  }

  const timeout = AbortSignal.timeout(operation.policy.maxDurationMs);
  const signal = AbortSignal.any([requestSignal, timeout]);
  const execution = createOperationLakehouse(
    operation,
    lakehouse,
    signal,
    operationName,
    onQuery
  );
  try {
    const output = await runOperation(operation, input, {
      lakehouse: execution.lakehouse,
      signal,
      queryParams,
    });
    const body: DataQueryBody<unknown> = {
      data: output,
      requestId,
      queriedAt: new Date(
        Math.min(
          Date.now(),
          execution.oldestCachedAt ?? Infinity,
          dateReference(operation, input) ?? Infinity
        )
      ).toISOString(),
      queryIds: execution.queryIds,
      queries: execution.queries,
    };
    const serializedBody = JSON.stringify(body);
    const responseBytes = new TextEncoder().encode(serializedBody).byteLength;
    if (responseBytes > (operation.policy.maxResponseBytes ?? 1_000_000))
      throw new Error('Response exceeds byte limit.');

    return { body, serializedBody };
  } catch (error) {
    if (signal.aborted && !(error instanceof DataSourceError))
      throw new OperationTimeoutError(
        timeout.aborted
          ? `The operation exceeded its ${operation.policy.maxDurationMs} ms time limit.`
          : 'The operation was cancelled.'
      );
    throw error;
  }
}

const inputCheckLakehouses = new WeakMap<HostedLakehouse, HostedLakehouse>();

/** The lakehouse for queries that check an operation's input, such as filter
 * members. They run and are disclosed like any query, but their results are not
 * shown, so their cache age does not date the response. */
export function inputCheckLakehouse(lakehouse: HostedLakehouse) {
  return inputCheckLakehouses.get(lakehouse) ?? lakehouse;
}

/** Query evidence follows statement invocation order; query IDs retain completion order. */
function createOperationLakehouse(
  operation: Operation,
  source: HostedLakehouse,
  signal: AbortSignal,
  operationName: string,
  onQuery?: (name: string, error?: unknown) => void
) {
  const queryIds: string[] = [];
  const queries: DisclosedQuery[] = [];
  let oldestCachedAt: number | undefined;
  async function queryAllById(
    name: string,
    options: Parameters<HostedLakehouse['queryAllById']>[1],
    datesResponse: boolean
  ) {
    signal.throwIfAborted();
    if (!Number.isInteger(options.limit) || options.limit < 1)
      throw new Error('Query needs a positive row limit.');
    const registered = operation.queries ?? {};
    const definition = Object.hasOwn(registered, name)
      ? registered[name]
      : undefined;
    if (!definition)
      throw new Error(
        `Query name is not registered for operation ${operationName}.`
      );
    const query: DisclosedQuery = {
      name,
      statement: definition.statement,
      ...(options.params === undefined ? {} : { params: options.params }),
    };
    queries.push(query);
    const limit = Math.min(options.limit, operation.policy.maxQueryRows);
    const querySignal = AbortSignal.any([signal, options.signal]);
    let result;
    try {
      result = await source.queryAllById(name, {
        ...options,
        limit,
        signal: querySignal,
      });
    } catch (error) {
      if (!querySignal.aborted) onQuery?.(query.name, error);
      if (error instanceof DataSourceError) error.queryName = query.name;
      throw error;
    }
    onQuery?.(query.name);
    if (result.rows.length > limit)
      throw new Error('Result exceeds row limit.');
    if (result.queryId) {
      query.queryId = result.queryId;
      queryIds.push(result.queryId);
    }
    if (datesResponse && result.cachedAt !== undefined) {
      const cachedAt = Date.parse(result.cachedAt);
      if (Number.isFinite(cachedAt))
        oldestCachedAt = Math.min(oldestCachedAt ?? cachedAt, cachedAt);
    }

    return result;
  }
  const lakehouse: HostedLakehouse = {
    queryAllById: (name, options) => queryAllById(name, options, true),
  };
  inputCheckLakehouses.set(lakehouse, {
    queryAllById: (name, options) => queryAllById(name, options, false),
  });

  return {
    lakehouse,
    queries,
    queryIds,
    get oldestCachedAt() {
      return oldestCachedAt;
    },
  };
}

/** When a relative date window ends, in milliseconds: the reference its bounds resolved from. */
function dateReference(operation: Operation, input: unknown) {
  for (const [name, filter] of Object.entries(operation.filters ?? {})) {
    if (filter.kind !== 'dateTimeRange') continue;
    const reference = (input as Record<string, { reference?: string }>)[name]
      ?.reference;
    if (reference !== undefined) return Date.parse(reference);
  }
  return undefined;
}

/** Settle cancellation even when operation code or its lakehouse ignores the signal. */
async function runOperation(
  operation: Operation,
  input: unknown,
  { lakehouse, signal, queryParams }: OperationContext
) {
  let abort: (() => void) | undefined;
  try {
    signal.throwIfAborted();
    const cancelled = new Promise<never>((_, reject) => {
      function rejectAborted() {
        reject(new Error('Request aborted.'));
      }
      abort = rejectAborted;
      signal.addEventListener('abort', rejectAborted, { once: true });
      if (signal.aborted) rejectAborted();
    });

    return await Promise.race([
      cancelled,
      Promise.resolve().then(() => {
        signal.throwIfAborted();

        return operation.run(
          { lakehouse, signal, queryParams },
          input as never
        );
      }),
    ]);
  } finally {
    if (abort) signal.removeEventListener('abort', abort);
  }
}

class OperationTimeoutError extends Error {}

class OperationInputError extends Error {}

const sourceErrorMessages = {
  unauthorized:
    'This app could not authenticate its data connection. Contact the app owner.',
  forbidden:
    'This app cannot access the requested data. Contact the app owner.',
  rate_limited: 'The lakehouse is busy. Wait a moment and retry.',
  query_rejected:
    "A lakehouse query was rejected. Check the app's data operation.",
  unavailable: 'The lakehouse is unavailable. Check the connection and retry.',
};

export function toDataOperationFailure(error: unknown, aborted = false) {
  if (
    error instanceof OperationInputError ||
    error instanceof DimensionMembershipError
  )
    return {
      status: 400,
      code: 'invalid_input',
      message: "Check this operation's inputs.",
    };
  if (error instanceof DataSourceError)
    return {
      status: error.reason === 'rate_limited' ? 429 : 502,
      code: `source_${error.reason}`,
      message: sourceErrorMessages[error.reason],
    };
  const timedOut = aborted || error instanceof OperationTimeoutError;
  return {
    status: timedOut ? 504 : 502,
    code: timedOut ? 'timeout' : 'query_failed',
    message: timedOut
      ? 'The data request timed out.'
      : 'The data request failed.',
  };
}
