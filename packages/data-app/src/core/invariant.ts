/** Failures by who broke the contract. Each names the item and the fix in its message. */
function failure(name: string) {
  return class extends Error {
    override name = name;
  };
}

/** The SDK broke a guarantee it owns. Widget boundaries rethrow it, so the app fails. */
const InvariantError = failure('InvariantError');
/** App code broke an SDK contract its types cannot express. */
const AuthoringError = failure('AuthoringError');
/** Untrusted input, such as a URL value or bridge message, does not match its contract.
 * Parsers turn it into a rejection or a fallback; it never reaches render. */
const InputError = failure('InputError');

/** Whether a thrown value marks an SDK bug. Checks the name, not the class, so errors
 * from another copy of the SDK in the same app count too. */
export function isInvariantError(error: unknown): boolean {
  return error instanceof Error && error.name === 'InvariantError';
}

/** Whether a thrown value tells the app's author what to fix. Checks the name, as above. */
export function isAuthoringError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AuthoringError';
}

/** Assert a guarantee the SDK owns; a failure is an SDK bug. */
export function invariant(
  condition: unknown,
  message: string
): asserts condition {
  if (!condition) throw new InvariantError(message);
}

/** Check app code against a contract types cannot express, at declaration when possible. */
export function assertAuthoring(
  condition: unknown,
  message: string
): asserts condition {
  if (!condition) throw new AuthoringError(message);
}

/** Check untrusted input inside a parser that rejects it or falls back. */
export function assertInput(
  condition: unknown,
  message: string
): asserts condition {
  if (!condition) throw new InputError(message);
}
