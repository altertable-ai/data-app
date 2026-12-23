import { isRecord } from './record.ts';

/** Host-owned log sink; compatible with console and frontend createLogger(). */
export type DataAppLogger = {
  log: (...args: unknown[]) => void;
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
};

export type LogEntry = {
  method: keyof DataAppLogger;
  args: unknown[];
};

export function isLogEntry(value: unknown): value is LogEntry {
  return (
    isRecord(value) &&
    (value.method === 'log' ||
      value.method === 'info' ||
      value.method === 'warn' ||
      value.method === 'error') &&
    Array.isArray(value.args) &&
    value.args.length <= 128
  );
}
