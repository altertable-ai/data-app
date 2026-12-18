/**
 * Marks values as used in compile-only type tests, so TypeScript checks each
 * expression (including under `@ts-expect-error`) without unused-local errors.
 */
export function compileOnly(..._values: unknown[]): void {}
