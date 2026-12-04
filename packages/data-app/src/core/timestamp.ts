/** An ISO or other `Date.parse`-able timestamp, as received in JSON. */
export function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}
