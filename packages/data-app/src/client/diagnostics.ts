import {
  appFailure,
  appWarning,
  isAppWarning,
  type AppFailure,
  type AppWarning,
  type AppDiagnosticReport,
} from '../core/diagnostics.ts';
import { getDataAppTransport } from './iframe.ts';

const REPORT_LIMIT = 30;
const listeners = new Set<() => void>();
/** Active failures and warnings by kind and identity, retained until cleared. */
const observed = new Map<string, AppFailure | AppWarning>();
let pending = 0;
function publish() {
  for (const listener of listeners) listener();
}
function observe(entry: AppFailure | AppWarning, identity?: string) {
  if (identity) entry.id = identity;
  observed.set(`${entry.kind}:${identity ?? entry.name}`, entry);
  publish();
}

/** Lightweight live observations only. No query values or result rows are retained. */
type Diagnostics = {
  snapshot: () => AppDiagnosticReport;
  subscribe: (listener: () => void) => () => void;
  /** Report a broken code contract or a failed runtime request. */
  record: (
    kind: AppFailure['kind'],
    name: string,
    error: unknown,
    identity?: string
  ) => void;
  /** Report content that rendered with a fallback. Absent in older SDK copies. */
  warn?: (
    kind: AppWarning['kind'],
    name: string,
    message: string,
    identity?: string
  ) => void;
  clear: (
    kind: AppFailure['kind'] | AppWarning['kind'],
    name: string,
    identity?: string
  ) => void;
  begin: () => () => void;
};
function installed(): Diagnostics | undefined {
  const diagnostics =
    typeof window === 'undefined'
      ? undefined
      : getDataAppTransport()?.diagnostics;
  return diagnostics !== appDiagnostics ? diagnostics : undefined;
}
export const appDiagnostics: Required<Diagnostics> = {
  snapshot(): AppDiagnosticReport {
    const host = installed();
    if (host) {
      // Older SDK copies report no warnings.
      const report: Omit<AppDiagnosticReport, 'warnings'> & {
        warnings?: AppWarning[];
      } = host.snapshot();
      return { ...report, warnings: report.warnings ?? [] };
    }
    const failures: AppFailure[] = [];
    const warnings: AppWarning[] = [];
    for (const entry of observed.values())
      if (isAppWarning(entry)) warnings.push(entry);
      else failures.push(entry);
    return {
      failures: failures.slice(0, REPORT_LIMIT),
      warnings: warnings.slice(0, REPORT_LIMIT),
      pending,
      truncated:
        Math.max(0, failures.length - REPORT_LIMIT) +
        Math.max(0, warnings.length - REPORT_LIMIT),
    };
  },
  subscribe(listener: () => void) {
    const host = installed();
    if (host) return host.subscribe(listener);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  record(
    kind: AppFailure['kind'],
    name: string,
    error: unknown,
    identity?: string
  ) {
    const host = installed();
    if (host) return host.record(kind, name, error, identity);
    observe(appFailure(kind, name, error), identity);
  },
  warn(
    kind: AppWarning['kind'],
    name: string,
    message: string,
    identity?: string
  ) {
    const host = installed();
    if (host) return host.warn?.(kind, name, message, identity);
    observe(appWarning(kind, name, message), identity);
  },
  clear(
    kind: AppFailure['kind'] | AppWarning['kind'],
    name: string,
    identity?: string
  ) {
    const host = installed();
    if (host) return host.clear(kind, name, identity);
    if (observed.delete(`${kind}:${identity ?? name}`)) publish();
  },
  begin() {
    const host = installed();
    if (host) return host.begin();
    pending++;
    publish();
    return () => {
      pending--;
      publish();
    };
  },
};
