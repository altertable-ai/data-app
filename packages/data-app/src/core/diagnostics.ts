import { DataSourceError } from './contract.ts';
import { isRecord } from './record.ts';

/** Failures observed during the checks and interactions actually exercised.
 * `render` failures are broken code contracts; `query` and `operation` failures are runtime errors. */
export type AppFailure = {
  /** Mounted widget identity when multiple widgets share a label. */
  id?: string;
  kind: 'query' | 'operation' | 'render';
  name: string;
  /** Machine-readable error code, such as `timeout`, when the failure has one. */
  code?: string;
  message: string;
  /** Sanitized filename and one-based line/column. Source contents are never included. */
  source?: { file: string; line: number; column: number };
};
/** Content that rendered with a fallback. `data`: some query data was skipped, such as
 * non-finite chart values. `authoring`: a prop broke a contract its type cannot express,
 * such as a zero page size, and a safe default replaced it. Warnings never request repair. */
export type AppWarning = {
  /** Mounted widget identity when multiple widgets share a label. */
  id?: string;
  kind: 'data' | 'authoring';
  name: string;
  message: string;
};
export type AppDiagnosticReport = {
  /** Current observed failures, limited to 30 entries. */
  failures: AppFailure[];
  /** Current observed warnings, limited to 30 entries. */
  warnings: AppWarning[];
  /** Observed checks that have not finished. */
  pending: number;
  /** Failures and warnings omitted from this report's bounded lists. */
  truncated: number;
};

/** Omit query values, URL parameters and common credential forms from error text. */
function diagnosticText(value: string, limit = 800) {
  const text = value
    .replace(/https?:\/\/[^\s)]+/g, url => {
      try {
        const parsed = new URL(url);
        return `${parsed.origin}${parsed.pathname}`;
      } catch {
        return '[url]';
      }
    })
    .replace(
      /\b((?:set-cookie|cookie|(?:x-)?api[-_]?key)\s*[:=]\s*)[^\r\n]*/gi,
      '$1[redacted]'
    )
    .replace(
      /\b((?:proxy-)?authorization\s*[:=]\s*)(?:(?:bearer|basic)\s+)?(?:"[^"\n]*"|'[^'\n]*'|[^\s,;]+)/gi,
      '$1[redacted]'
    )
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]')
    .replace(
      /\b(bearer\s+|(?:password|token|secret)\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;]+)/gi,
      '$1[redacted]'
    )
    .replace(/\b[\w.-]+\s*=\s*[^\s,;]+/g, '[parameter]')
    .replace(/(['"`])[^\n]*?\1/g, '[value]');
  return text.length > limit ? `${text.slice(0, limit)}… [truncated]` : text;
}

const warningKinds = new Set<unknown>([
  'data',
  'authoring',
] satisfies AppWarning['kind'][]);

export function isAppWarning(
  entry: AppFailure | AppWarning
): entry is AppWarning {
  return warningKinds.has(entry.kind);
}

export function appWarning(
  kind: AppWarning['kind'],
  name: string,
  message: string
): AppWarning {
  return {
    kind,
    name: diagnosticText(name, 120),
    message: diagnosticText(message),
  };
}

/** The SDK's public errors carry a code and wrap the failure they report: they show
 * that cause's detail and location under their code. No other cause is unwrapped, so a
 * `DataSourceError`'s cause stays on the host. */
export function appFailure(
  kind: AppFailure['kind'],
  name: string,
  error: unknown
): AppFailure {
  if (!(error instanceof Error))
    return {
      kind,
      name: diagnosticText(name, 120),
      message: 'Unknown failure',
    };
  const ownCode = codeProperty(error);
  const code =
    error instanceof DataSourceError ? `source_${error.reason}` : ownCode;
  const cause =
    ownCode && error.cause instanceof Error ? error.cause : undefined;
  const source = sourceLocation(cause?.stack) ?? sourceLocation(error.stack);

  return {
    kind,
    name: diagnosticText(name, 120),
    ...(code ? { code } : {}),
    message: diagnosticText(
      cause?.message || error.message || 'Unknown failure'
    ),
    ...(source ? { source } : {}),
  };
}

function codeProperty(error: Error) {
  const code: unknown = (error as { code?: unknown }).code;
  return typeof code === 'string' && code
    ? diagnosticText(code, 60)
    : undefined;
}

/** What settles a failure. `repair`: an edit to the app's code. `retry`: running the
 * check again, after a transient timeout, rate limit, outage, or host bridge interruption.
 * `ask-owner`: the app owner, who controls the app's data connections and access. */
export type FailureAction = 'repair' | 'retry' | 'ask-owner';

const actions: Readonly<Record<string, FailureAction>> = {
  timeout: 'retry',
  source_rate_limited: 'retry',
  source_unavailable: 'retry',
  bridge_busy: 'retry',
  bridge_closed: 'retry',
  bridge_reset: 'retry',
  bridge_unavailable: 'retry',
  // Connections and data access belong to the app owner, not the app's code.
  source_unauthorized: 'ask-owner',
  source_forbidden: 'ask-owner',
};

/** The action that settles a reported failure, from its `code`. Retry `timeout`,
 * `source_rate_limited`, `source_unavailable`, and `bridge_*` failures; ask the app owner
 * about `source_unauthorized` and `source_forbidden`; repair the app for any other
 * failure, including render failures and failures without a code. Hosts can use it to
 * choose the action they offer for each failure, and to limit a repair request to the
 * failures an app edit can fix. Automatic repair requests start only for `repair` failures. */
export function failureAction(failure: AppFailure): FailureAction {
  return (failure.code && actions[failure.code]) || 'repair';
}

const MAX_STACK_LENGTH = 16_384;

/** Extract one location, excluding stack text, URL parameters and local directory paths. */
function sourceLocation(stack?: string): AppFailure['source'] {
  // Inspect a bounded stack prefix; malformed frame tokens must not cause backtracking.
  const frames = stack?.slice(0, MAX_STACK_LENGTH).split('\n').slice(1) ?? [];
  if (stack && stack.length > MAX_STACK_LENGTH) frames.pop();
  for (const frame of frames) {
    for (const token of frame.split(/[\s()]+/)) {
      const columnSeparator = token.lastIndexOf(':');
      const lineSeparator = token.lastIndexOf(':', columnSeparator - 1);
      if (lineSeparator < 1 || columnSeparator <= lineSeparator) continue;
      const lineText = token.slice(lineSeparator + 1, columnSeparator);
      const columnText = token.slice(columnSeparator + 1);
      if (!/^\d+$/.test(lineText) || !/^\d+$/.test(columnText)) continue;
      const line = Number(lineText);
      const column = Number(columnText);
      if (
        !Number.isSafeInteger(line) ||
        line < 1 ||
        !Number.isSafeInteger(column) ||
        column < 1
      )
        continue;
      const file = baseName(token.slice(0, lineSeparator));

      return { file: diagnosticText(file, 200), line, column };
    }
  }

  return undefined;
}
function withoutQuery(path: string): string {
  const end = path.search(/[?#]/);
  return end === -1 ? path : path.slice(0, end);
}

function baseName(path: string): string {
  return path.slice(
    Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1
  );
}

function parseSource(value: unknown): AppFailure['source'] {
  if (!value || typeof value !== 'object')
    throw new Error('Invalid source location');
  const source = value as NonNullable<AppFailure['source']>;
  if (
    typeof source.file !== 'string' ||
    !Number.isSafeInteger(source.line) ||
    source.line < 1 ||
    !Number.isSafeInteger(source.column) ||
    source.column < 1
  )
    throw new Error('Invalid source location');
  return {
    file: diagnosticText(baseName(withoutQuery(source.file)), 200),
    line: source.line,
    column: source.column,
  };
}

/** Validate and project iframe reports. Unknown fields (including query inputs) never cross this boundary. */
export function parseAppDiagnosticReport(value: unknown): AppDiagnosticReport {
  if (!isRecord(value)) throw new Error('Invalid diagnostic report');
  // Reports from SDK versions without warnings omit the list.
  const { failures, warnings = [], pending, truncated } = value;
  if (
    !Array.isArray(failures) ||
    failures.length > 30 ||
    !Array.isArray(warnings) ||
    warnings.length > 30 ||
    typeof pending !== 'number' ||
    !Number.isSafeInteger(pending) ||
    pending < 0 ||
    typeof truncated !== 'number' ||
    !Number.isSafeInteger(truncated) ||
    truncated < 0
  )
    throw new Error('Invalid diagnostic report');
  return {
    failures: failures.map(failure => {
      if (
        !failure ||
        !['query', 'operation', 'render'].includes(failure.kind) ||
        typeof failure.name !== 'string' ||
        typeof failure.message !== 'string'
      )
        throw new Error('Invalid diagnostic failure');
      return {
        kind: failure.kind,
        ...(typeof failure.id === 'string'
          ? { id: diagnosticText(failure.id, 120) }
          : {}),
        name: diagnosticText(failure.name, 120),
        ...(typeof failure.code === 'string' && failure.code
          ? { code: diagnosticText(failure.code, 60) }
          : {}),
        message: diagnosticText(failure.message),
        ...(failure.source ? { source: parseSource(failure.source) } : {}),
      };
    }),
    warnings: warnings.map(warning => {
      if (
        !isRecord(warning) ||
        (warning.kind !== 'data' && warning.kind !== 'authoring') ||
        typeof warning.name !== 'string' ||
        typeof warning.message !== 'string'
      )
        throw new Error('Invalid diagnostic warning');
      return {
        kind: warning.kind,
        ...(typeof warning.id === 'string'
          ? { id: diagnosticText(warning.id, 120) }
          : {}),
        name: diagnosticText(warning.name, 120),
        message: diagnosticText(warning.message),
      };
    }),
    pending,
    truncated,
  };
}
