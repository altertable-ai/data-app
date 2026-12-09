import {
  appFailure,
  appWarning,
  type AppFailure,
  type AppWarning,
  type AppDiagnosticReport,
} from '../core/diagnostics.ts';
import { getDataAppTransport } from './iframe.ts';

const REPORT_LIMIT = 30;
const listeners = new Set<() => void>();
const failures = new Map<string, AppFailure>();
const warnings = new Map<string, AppWarning>();
let pending = 0;
function publish() {
  for (const listener of listeners) listener();
}
function bounded<Item>(items: Map<string, Item>) {
  return [...items.values()].slice(0, REPORT_LIMIT);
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
  clear: (kind: AppFailure['kind'], name: string, identity?: string) => void;
  /** Report content that rendered without some of its data. Absent in older SDK copies. */
  warn?: (name: string, message: string, identity?: string) => void;
  clearWarning?: (name: string, identity?: string) => void;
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
    return {
      failures: bounded(failures),
      warnings: bounded(warnings),
      pending,
      truncated:
        Math.max(0, failures.size - REPORT_LIMIT) +
        Math.max(0, warnings.size - REPORT_LIMIT),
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
    const failure = appFailure(kind, name, error);
    if (identity) failure.id = identity;
    const key = `${kind}:${identity ?? name}`;
    // Retain active failures until cleared; bound messages and outgoing reports.
    failures.set(key, failure);
    publish();
  },
  clear(kind: AppFailure['kind'], name: string, identity?: string) {
    const host = installed();
    if (host) return host.clear(kind, name, identity);
    if (failures.delete(`${kind}:${identity ?? name}`)) publish();
  },
  warn(name: string, message: string, identity?: string) {
    const host = installed();
    if (host) return host.warn?.(name, message, identity);
    const warning = appWarning(name, message);
    if (identity) warning.id = identity;
    warnings.set(identity ?? name, warning);
    publish();
  },
  clearWarning(name: string, identity?: string) {
    const host = installed();
    if (host) return host.clearWarning?.(name, identity);
    if (warnings.delete(identity ?? name)) publish();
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
