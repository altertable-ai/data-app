import { parseExpression } from './vega-lite-expression.ts';

export type Fields = Record<string, unknown>;

export function isRecord(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Values that expressions and transforms share by name. */
export type Params = Map<string, unknown>;
export type Formula = (datum: unknown, params: Params) => unknown;

/** Collects what a spec sets that is left out, and what cannot be drawn. */
export type Report = ReturnType<typeof createReport>;

export function createReport(
  hints: Readonly<Record<string, string | undefined>> = {}
) {
  const problems = new Set<string>();
  const ignored = new Set<string>();

  function decline(path: string, reason: string): undefined {
    problems.add(`${path}: ${reason}`);
    return undefined;
  }

  /** Sort a record's keys into read, ignored, and declined ones. */
  function checkKeys(
    value: Fields,
    path: string,
    read: readonly string[],
    style: ReadonlySet<string> = new Set()
  ) {
    for (const key of Object.keys(value)) {
      if (value[key] === undefined || read.includes(key)) continue;
      const at = path ? `${path}.${key}` : key;
      if (style.has(key)) ignored.add(at);
      else decline(at, hints[key] ?? 'this is not supported.');
    }
  }

  /** Read an expression whose failures name its place in the spec. */
  function formula(source: unknown, path: string): Formula | undefined {
    if (typeof source !== 'string')
      return decline(path, 'expected an expression.');
    try {
      const read = parseExpression(source);
      return (datum, params) => {
        try {
          return read({ datum, params });
        } catch (error) {
          throw new Error(`${path}: ${messageOf(error)}`);
        }
      };
    } catch (error) {
      return decline(path, messageOf(error));
    }
  }

  return { problems, ignored, decline, checkKeys, formula };
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
