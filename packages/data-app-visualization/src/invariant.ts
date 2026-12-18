/** Failures by who broke the contract, named as `@altertable/data-app` names
 * them, so a host treats a chart's failure as it does any other SDK failure. */
function failure(name: string) {
  return class extends Error {
    override name = name;
  };
}

const InvariantError = failure('InvariantError');
const AuthoringError = failure('AuthoringError');

/** Assert a guarantee the package owns; a failure is a bug in it. */
export function invariant(
  condition: unknown,
  message: string
): asserts condition {
  if (!condition) throw new InvariantError(message);
}

/** Check app code against a contract types cannot express. */
export function assertAuthoring(
  condition: unknown,
  message: string
): asserts condition {
  if (!condition) throw new AuthoringError(message);
}
